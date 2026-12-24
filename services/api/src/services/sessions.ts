import crypto from 'crypto';
import { ConfigError } from '@sagegames/engine';
import { generateSessionToken, randomId, sha256Hex } from '../auth/keys';
import { rulesFor } from '../catalog';
import { sql } from 'kysely';
import { Db, forUpdate, greatest, json, onConflictUpdate } from '../db/db';
import { SessionRow } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { HttpError } from '../http/errors';
import { enqueueWebhook } from '../webhooks/outbox';
import { invalidateBoards, rankFor } from './leaderboards';
import { inlineJudge, judgeJob, Verdict } from './judge';
import { checkOptions, splitGameSettings, variantOf } from './options';
import { challengeForSession } from './challenges';
import { tenantChallengeUrl } from './tenants';
import { applyProgress, countsForProgress, isPractice, ProgressGain } from './progress';
import { saveProfile } from './profiles';
import { arrivedLate, casualBoards, isLate, LATE_FLAG, Ranking, rankingOf, storedReason } from './ranking';

export const SESSION_TTL_MS = 60 * 60 * 1000;
/** A game that ends right at expiry can still submit its log for this long. */
export const COMPLETE_GRACE_MS = 10 * 60 * 1000;
/**
 * A game finished offline can still send its log for this long after the session expires, with
 * /complete only. After COMPLETE_GRACE_MS it is always late: accepted, but not ranked.
 */
export const LATE_WINDOW_MS = 7 * 24 * 3600 * 1000;

export interface CreateSessionInput {
  gameId: string;
  externalUserId: string;
  displayName?: string;
  /** The player's picture (https), shown beside their name. */
  avatarUrl?: string | null;
  contextId?: string;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  /** 'daily': today's daily challenge for the game. */
  challenge?: 'daily';
  /** A "beat my score" (or daily) challenge to play. */
  challengeId?: string;
  /** False for practice: played and verified as usual, but kept off leaderboards and streaks. */
  ranked?: boolean;
}

export interface CreatedSession {
  sessionId: string;
  sessionToken: string;
  gameId: string;
  expiresAt: string;
  rulesVersion: number;
  challengeId?: string;
}

const QUIZ_GAME_ID = 'game_quiz_001';

/** Check the app may use the game and validate its config (tenant defaults + request config). */
export async function resolveGame(ctx: AppContext, host: HostAuth, gameIdOrSlug: string, config: Record<string, unknown> | undefined) {
  const game = await ctx.db
    .selectFrom('sagegames_games as g')
    .leftJoin('sagegames_tenant_game_access as a', (join) => join.onRef('a.game_id', '=', 'g.id').on('a.tenant_id', '=', host.tenantId))
    .select(['g.id', 'g.status', 'g.rules_version', 'a.allowed_configurations', 'a.is_enabled'])
    .where((eb) => eb.or([eb('g.id', '=', gameIdOrSlug), eb('g.slug', '=', gameIdOrSlug)]))
    .executeTakeFirst();
  const rules = game ? rulesFor(game.id) : null;
  if (!game || !rules || game.status !== 'published') {
    throw new HttpError(404, `Game '${gameIdOrSlug}' not found`, 'game_not_found');
  }
  if (!game.is_enabled) {
    throw new HttpError(403, `This app is not permitted to use game ${game.id}`, 'game_not_enabled');
  }

  const { defaults, limits } = splitGameSettings(game.allowed_configurations);
  checkOptions(rules, config, limits);
  const merged: Record<string, unknown> = { ...defaults, ...(config ?? {}) };
  if (game.id === QUIZ_GAME_ID && typeof merged.bankId === 'string') {
    const bank = await ctx.db
      .selectFrom('sagegames_quiz_banks')
      .select('questions')
      .where('tenant_id', '=', host.tenantId)
      .where('bank_id', '=', merged.bankId)
      .executeTakeFirst();
    if (!bank) throw new HttpError(400, `Quiz bank '${merged.bankId}' not found`, 'quiz_bank_not_found');
    merged.questions = bank.questions;
    delete merged.bankId;
  }

  let resolved: unknown;
  try {
    resolved = rules.parseConfig(merged);
  } catch (err) {
    if (err instanceof ConfigError) throw new HttpError(400, err.message, 'invalid_config');
    throw err;
  }
  return { gameId: game.id, rules, resolved, variant: variantOf(rules, resolved) };
}

export async function createSession(ctx: AppContext, host: HostAuth, input: CreateSessionInput): Promise<CreatedSession> {
  let challenge: Awaited<ReturnType<typeof challengeForSession>> | null = null;
  let picked: { gameId: string; rules: ReturnType<typeof rulesFor> & object; resolved: unknown; variant: string | null };
  if (input.challenge || input.challengeId) {
    if (input.config) throw new HttpError(400, 'A challenge sets its own config; leave config out', 'invalid_request');
    challenge = await challengeForSession(ctx, host, input);
    const rules = rulesFor(challenge.game_id)!;
    picked = { gameId: challenge.game_id, rules, resolved: challenge.resolved_config, variant: variantOf(rules, challenge.resolved_config) };
  } else {
    picked = await resolveGame(ctx, host, input.gameId, input.config);
  }
  const { gameId, rules, resolved, variant } = picked;
  const game = { id: gameId };
  const sessionId = randomId('sess');
  const { token, hash } = generateSessionToken();
  const expiresAt = new Date(ctx.now().getTime() + SESSION_TTL_MS);

  await ctx.db
    .insertInto('sagegames_game_sessions')
    .values({
      id: sessionId,
      tenant_id: host.tenantId,
      is_test: host.isTest,
      external_user_id: input.externalUserId,
      display_name: input.displayName ?? null,
      context_id: input.contextId ?? null,
      game_id: game.id,
      session_token_hash: hash,
      seed: challenge ? challenge.seed : crypto.randomBytes(16).toString('hex'),
      rules_version: rules.rulesVersion,
      resolved_config: json(resolved),
      metadata: json(input.metadata ?? {}),
      expires_at: expiresAt,
      created_at: ctx.now(),
      variant,
      challenge_id: challenge?.id ?? null,
      // Games whose solo play leaves hidden information on the device stay off public boards, and
      // so do practice games. Challenge games are ranked on their own board, not the game's
      // (players there all had the same puzzle).
      ranked: rules.soloRanked !== false && input.ranked !== false && !challenge,
      practice: input.ranked === false && !challenge,
    })
    .execute();
  await saveProfile(ctx.db, host, input.externalUserId, input, ctx.now());

  return {
    sessionId,
    sessionToken: token,
    gameId: game.id,
    expiresAt: expiresAt.toISOString(),
    rulesVersion: rules.rulesVersion,
    ...(challenge ? { challengeId: challenge.id } : {}),
  };
}

/** What the SDK needs to build the game locally. Never includes metadata. */
export async function playPayload(ctx: AppContext, s: SessionRow) {
  return {
    sessionId: s.id,
    gameId: s.game_id,
    rulesVersion: s.rules_version,
    seed: s.seed,
    config: s.resolved_config,
    status: s.status,
    displayName: s.display_name,
    contextId: s.context_id,
    expiresAt: new Date(s.expires_at).toISOString(),
    startedAt: s.started_at ? new Date(s.started_at).toISOString() : null,
    serverNow: ctx.now().toISOString(),
    ...rankingOf({ reason: storedReason(s), isTest: s.is_test, casualBoards: await casualBoards(ctx.db, s.tenant_id) }),
    practice: isPractice(s),
    challengeId: s.challenge_id,
    /** The app has a challenge link address, so the SDK can show "Challenge a friend" by itself. */
    challengeLinks: (await tenantChallengeUrl(ctx.db, s.tenant_id)) !== null,
  };
}

export async function startSession(ctx: AppContext, s: SessionRow, clientRulesVersion?: number) {
  if (s.mode === 'match') throw new HttpError(409, 'This is a match seat; play it over the match connection', 'match_session');
  if (clientRulesVersion !== undefined && clientRulesVersion !== s.rules_version) {
    throw new HttpError(
      426,
      `This game needs rules v${s.rules_version}, but the app has v${clientRulesVersion}. Update the SageGames SDK.`,
      'sdk_update_required'
    );
  }
  if (s.status === 'active') return playPayload(ctx, s); // retries are harmless
  if (s.status !== 'created') {
    throw new HttpError(409, `Session cannot be started from status '${s.status}'`, 'invalid_status');
  }
  const started = await ctx.db
    .updateTable('sagegames_game_sessions')
    .set({ status: 'active', started_at: ctx.now() })
    .where('id', '=', s.id)
    .where('status', '=', 'created')
    .executeTakeFirst();
  if (Number(started.numUpdatedRows) === 0) throw new HttpError(409, 'Session was started concurrently', 'invalid_status');
  return playPayload(ctx, await loadSession(ctx.db, s.id));
}

export interface CompletionResult extends Ranking {
  sessionId: string;
  gameId: string;
  status: 'verified' | 'rejected';
  valid: boolean;
  score: number;
  durationMs: number;
  result: unknown;
  flags: string[];
  rejectCode: string | null;
  rank: number | null;
  completedAt: string;
  /** Streak, XP and new badges from this game; null for practice, test, flagged and rejected games. */
  progress: ProgressGain | null;
}

/** A session by id (it must exist). */
export async function loadSession(q: Db, sessionId: string): Promise<SessionRow> {
  return q.selectFrom('sagegames_game_sessions').selectAll().where('id', '=', sessionId).executeTakeFirstOrThrow();
}

/**
 * Replay the client's action log and store the authoritative result. Idempotent: resubmitting
 * the same log returns the stored result; a different log after completion is refused.
 *
 * The replay runs before the session row is locked (and in a worker thread when the API has a
 * replay pool), so a long board game check never holds a database connection or the main thread.
 */
export async function completeSession(ctx: AppContext, sessionId: string, log: unknown): Promise<CompletionResult> {
  const logHash = sha256Hex(JSON.stringify(log ?? null));
  const before = await ctx.db.selectFrom('sagegames_game_sessions').selectAll().where('id', '=', sessionId).executeTakeFirst();
  if (!before) throw new HttpError(404, 'Session not found', 'session_not_found');

  let verdict: Verdict | null = null;
  if (before.status === 'active' || before.status === 'paused') {
    if (before.mode === 'match') throw new HttpError(409, 'This is a match seat; play it over the match connection', 'match_session');
    const serverElapsedMs = ctx.now().getTime() - new Date(before.started_at ?? before.created_at).getTime();
    verdict = await (ctx.judge ?? inlineJudge)({ gameId: before.game_id, seed: before.seed, config: before.resolved_config, log, serverElapsedMs });
    const afterWindow = new Date(before.expires_at).getTime() + COMPLETE_GRACE_MS <= ctx.now().getTime();
    if (verdict.status === 'verified' && arrivedLate(verdict.flags, afterWindow)) verdict = { ...verdict, flags: [...verdict.flags, LATE_FLAG] };
  }

  await ctx.db.transaction().execute(async (q) => {
    const s = await forUpdate(q, q.selectFrom('sagegames_game_sessions').selectAll().where('id', '=', sessionId)).executeTakeFirst();
    if (!s) throw new HttpError(404, 'Session not found', 'session_not_found');

    if (s.status === 'completed') {
      const stored = await q.selectFrom('sagegames_session_logs').select('log_sha256').where('session_id', '=', s.id).executeTakeFirst();
      if (stored?.log_sha256 === logHash) return;
      throw new HttpError(409, 'This session has already been completed', 'already_completed');
    }
    if (s.mode === 'match') throw new HttpError(409, 'This is a match seat; play it over the match connection', 'match_session');
    if ((s.status !== 'active' && s.status !== 'paused') || verdict === null) {
      throw new HttpError(409, `Session cannot be completed from status '${s.status}'`, 'invalid_status');
    }
    await recordResult(q, s, log, verdict, ctx.now());
  });

  return loadCompletion(ctx.db, sessionId);
}

export type { Verdict } from './judge';

/** Replay a session's action log and decide its authoritative outcome (on this thread). */
export function judge(s: SessionRow, log: unknown, serverElapsedMs?: number): Verdict {
  if (!rulesFor(s.game_id)) throw new HttpError(500, `No rules for ${s.game_id}`, 'internal');
  return judgeJob({ gameId: s.game_id, seed: s.seed, config: s.resolved_config, log, serverElapsedMs });
}

/**
 * Store a session's result (solo or match) inside the caller's transaction: completes the
 * session, keeps the log, writes the result, stats and progress, and queues the
 * session.completed webhook.
 */
export async function recordResult(q: Db, s: SessionRow, log: unknown, verdict: Verdict, now: Date): Promise<void> {
  const { status, score, durationMs, result, flags, rejectCode } = verdict;
  const isValid = status === 'verified' && flags.length === 0 && !s.is_test;
  const late = status === 'verified' && isLate(flags);
  // Before the stats upsert, so a personal best compares against earlier games only.
  const progress = (isValid || late) && countsForProgress(s) ? await applyProgress(q, s, score, result, now, late) : null;

  await q.updateTable('sagegames_game_sessions').set({ status: 'completed', completed_at: now }).where('id', '=', s.id).execute();
  await q
    .insertInto('sagegames_session_logs')
    .values({ session_id: s.id, log: json(log), log_sha256: sha256Hex(JSON.stringify(log ?? null)), received_at: now })
    .execute();
  await q
    .insertInto('sagegames_game_results')
    .values({
      id: randomId('res'),
      session_id: s.id,
      tenant_id: s.tenant_id,
      game_id: s.game_id,
      external_user_id: s.external_user_id,
      display_name: s.display_name,
      context_id: s.context_id,
      status,
      reject_code: rejectCode,
      score,
      duration_ms: durationMs,
      result: json(result),
      flags: json(flags),
      is_valid: isValid,
      is_test: s.is_test,
      rules_version: s.rules_version,
      completed_at: now,
      ranked: s.ranked,
      unranked_reason: storedReason(s),
      variant: s.variant,
      progress: progress ? json(progress) : null,
    })
    .execute();

  if (isValid) {
    invalidateBoards(s.tenant_id, s.game_id);
    const stat = (column: string) => sql.ref<number>(`sagegames_player_stats.${column}`);
    await onConflictUpdate(
      q,
      q.insertInto('sagegames_player_stats').values({
        tenant_id: s.tenant_id,
        external_user_id: s.external_user_id,
        game_id: s.game_id,
        games_completed: 1,
        total_score: score,
        highest_score: score,
        total_play_time_ms: durationMs,
        updated_at: now,
      }),
      ['tenant_id', 'external_user_id', 'game_id'],
      {
        games_completed: sql`${stat('games_completed')} + 1`,
        total_score: sql`${stat('total_score')} + ${score}`,
        highest_score: greatest(q, stat('highest_score'), sql.val(score)),
        total_play_time_ms: sql`${stat('total_play_time_ms')} + ${durationMs}`,
        updated_at: now,
      }
    ).execute();
  }

  if (!s.is_test) {
    const ranking = rankingOf({
      reason: storedReason(s),
      rejected: status !== 'verified',
      flags,
      isTest: s.is_test,
      casualBoards: await casualBoards(q, s.tenant_id),
    });
    await enqueueWebhook(q, s.tenant_id, 'session.completed', {
      sessionId: s.id,
      gameId: s.game_id,
      externalUserId: s.external_user_id,
      displayName: s.display_name,
      contextId: s.context_id,
      status,
      valid: isValid,
      score,
      durationMs,
      result,
      flags,
      rejectCode,
      completedAt: now.toISOString(),
      matchId: s.match_id,
      challengeId: s.challenge_id,
      ...ranking,
      endedBy: verdict.endedBy ?? null,
      progress,
    }, now);
  }
}

/** The stored verdict for a completed session. */
export async function loadCompletion(q: Db, sessionId: string): Promise<CompletionResult> {
  const r = await q.selectFrom('sagegames_game_results').selectAll().where('session_id', '=', sessionId).executeTakeFirst();
  if (!r) throw new HttpError(404, 'Result not found', 'result_not_found');
  const casual = await casualBoards(q, r.tenant_id);
  const rank = r.is_valid
    ? await rankFor(q, { tenantId: r.tenant_id, gameId: r.game_id, contextId: r.context_id, externalUserId: r.external_user_id, casualBoards: casual })
    : null;
  return {
    sessionId: r.session_id,
    gameId: r.game_id,
    status: r.status === 'rejected' ? 'rejected' : 'verified',
    valid: r.is_valid,
    score: r.score,
    durationMs: r.duration_ms,
    result: r.result,
    flags: r.flags,
    rejectCode: r.reject_code,
    rank,
    ...rankingOf({
      reason: r.ranked ? null : (r.unranked_reason ?? 'practice'),
      rejected: r.status !== 'verified',
      flags: r.flags,
      isTest: r.is_test,
      casualBoards: casual,
    }),
    completedAt: r.completed_at.toISOString(),
    progress: (r.progress as ProgressGain | null) ?? null,
  };
}
