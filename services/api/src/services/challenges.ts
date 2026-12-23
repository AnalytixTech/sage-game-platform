/**
 * Daily challenges (one game per app, game and day, the same for every player) and "beat my
 * score" challenges (a new game on the same seed, rules and level as an earlier one).
 */
import crypto from 'crypto';
import { dailyConfigFor } from '@sagegames/engine';
import { randomId } from '../auth/keys';
import { Db, json } from '../db/db';
import { SessionRow } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { HttpError } from '../http/errors';
import { appTimeZone } from './leaderboards';
import { getProfile, profilesOf, shownName } from './profiles';
import { localDate } from './periods';
import { resolveGame } from './sessions';
import { rulesFor } from '../catalog';
import { tenantChallengeUrl } from './tenants';

/** A "beat my score" challenge can be taken up for this long. */
const FRIEND_DAYS = 14;
const BOARD_LIMIT = 50;

export interface ChallengeRow {
  id: string;
  tenant_id: string;
  game_id: string;
  kind: 'daily' | 'friend';
  day: string | null;
  seed: string;
  rules_version: number;
  resolved_config: Record<string, unknown>;
  source_session_id: string | null;
  created_by: string | null;
  created_by_name: string | null;
  target_score: number | null;
  context_id: string | null;
  is_test: boolean;
  expires_at: Date | null;
  created_at: Date;
}

export interface ChallengeView {
  challengeId: string;
  kind: 'daily' | 'friend';
  gameId: string;
  /** Daily challenges: the day, in the app's time zone. */
  day: string | null;
  /** Beat my score: the score to beat and who set it. */
  targetScore: number | null;
  createdBy: { externalUserId: string; displayName: string | null; avatarUrl: string | null } | null;
  /** The settings every player gets (level, rule set…); the seed is never sent. */
  config: Record<string, unknown>;
  expiresAt: string | null;
  /**
   * Beat my score: the link to share (a short link on this platform that opens the app). Null
   * until the app sets its challenge link address in the portal.
   */
  shareUrl: string | null;
}

export interface ChallengeEntry {
  rank: number;
  externalUserId: string;
  displayName: string | null;
  avatarUrl: string | null;
  score: number;
  durationMs: number;
  completedAt: string;
}

export async function challengeView(q: Db, c: ChallengeRow, shareUrl: string | null = null): Promise<ChallengeView> {
  const maker = c.created_by ? await getProfile(q, { tenantId: c.tenant_id, isTest: c.is_test }, c.created_by, c.created_by_name) : null;
  return {
    challengeId: c.id,
    kind: c.kind,
    gameId: c.game_id,
    day: c.day,
    targetScore: c.target_score,
    createdBy: maker,
    config: c.resolved_config,
    expiresAt: c.expires_at ? new Date(c.expires_at).toISOString() : null,
    shareUrl,
  };
}

/** The short link for a "beat my score" challenge, once the app has a challenge link address. */
export async function challengeShareUrl(ctx: AppContext, c: ChallengeRow): Promise<string | null> {
  if (c.kind !== 'friend') return null;
  if (!(await tenantChallengeUrl(ctx.db, c.tenant_id))) return null;
  return `${ctx.config.publicBaseUrl.replace(/\/+$/, '')}/c/${encodeURIComponent(c.id)}`;
}

async function loadChallenge(q: Db, tenantId: string, challengeId: string): Promise<ChallengeRow> {
  const row = (await q
    .selectFrom('sagegames_challenges')
    .selectAll()
    .where('id', '=', challengeId)
    .where('tenant_id', '=', tenantId)
    .executeTakeFirst()) as ChallengeRow | undefined;
  if (!row) throw new HttpError(404, 'Challenge not found', 'challenge_not_found');
  return row;
}

/** Today's challenge for a game (made on first use; the same for every player all day). */
export async function dailyChallenge(ctx: AppContext, host: HostAuth, gameIdOrSlug: string): Promise<ChallengeRow> {
  const { gameId, rules } = await resolveGame(ctx, host, gameIdOrSlug, undefined);
  const day = localDate(await appTimeZone(ctx.db, host.tenantId), ctx.now());
  const find = () =>
    ctx.db
      .selectFrom('sagegames_challenges')
      .selectAll()
      .where('tenant_id', '=', host.tenantId)
      .where('game_id', '=', gameId)
      .where('kind', '=', 'daily')
      .where('day', '=', day)
      .where('is_test', '=', host.isTest)
      .executeTakeFirst() as Promise<ChallengeRow | undefined>;
  const existing = await find();
  if (existing) return existing;

  // The day's settings, kept within what the app allows (fall back to the app's defaults).
  let resolved: unknown;
  try {
    resolved = (await resolveGame(ctx, host, gameId, dailyConfigFor(rules, day))).resolved;
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    resolved = (await resolveGame(ctx, host, gameId, undefined)).resolved;
  }
  const seed = crypto.createHash('sha256').update(`daily|${host.tenantId}|${gameId}|${day}|${host.isTest}`).digest('hex').slice(0, 32);
  try {
    await ctx.db
      .insertInto('sagegames_challenges')
      .values({
        id: randomId('chal', 10),
        tenant_id: host.tenantId,
        game_id: gameId,
        kind: 'daily',
        day,
        seed,
        rules_version: rules.rulesVersion,
        resolved_config: json(resolved as Record<string, unknown>),
        source_session_id: null,
        created_by: null,
        created_by_name: null,
        target_score: null,
        context_id: null,
        is_test: host.isTest,
        expires_at: null,
        created_at: ctx.now(),
      })
      .execute();
  } catch (err) {
    // Another request made today's challenge first (unique per app, game and day).
    const raced = await find();
    if (raced) return raced;
    throw err;
  }
  return (await find())!;
}

/** The seed and settings a session gets from a challenge. */
export async function challengeForSession(ctx: AppContext, host: HostAuth, input: { gameId: string; challenge?: 'daily'; challengeId?: string }) {
  const c = input.challengeId ? await loadChallenge(ctx.db, host.tenantId, input.challengeId) : await dailyChallenge(ctx, host, input.gameId);
  if (c.is_test !== host.isTest) throw new HttpError(404, 'Challenge not found', 'challenge_not_found');
  if (input.challengeId && input.gameId && input.gameId !== c.game_id) {
    const { gameId } = await resolveGame(ctx, host, input.gameId, undefined);
    if (gameId !== c.game_id) throw new HttpError(400, 'This challenge is for another game', 'challenge_game_mismatch');
  }
  if (c.expires_at && new Date(c.expires_at).getTime() <= ctx.now().getTime()) throw new HttpError(410, 'This challenge has ended', 'challenge_expired');
  const rules = rulesFor(c.game_id);
  if (!rules || rules.rulesVersion !== c.rules_version) {
    throw new HttpError(409, 'The game has changed since this challenge was set, so it can no longer be played', 'challenge_outdated');
  }
  // Still allowed for the app (enabled game).
  await resolveGame(ctx, host, c.game_id, undefined);
  return c;
}

/** "Beat my score": a challenge from a finished game of the player's, for friends to take on. */
export async function createFriendChallenge(ctx: AppContext, s: SessionRow): Promise<ChallengeRow> {
  if (s.mode === 'match') throw new HttpError(409, 'Battles and Play a friend games cannot be turned into a challenge', 'match_session');
  const existing = (await ctx.db
    .selectFrom('sagegames_challenges')
    .selectAll()
    .where('source_session_id', '=', s.id)
    .where('kind', '=', 'friend')
    .executeTakeFirst()) as ChallengeRow | undefined;
  if (existing) return existing;
  const result = await ctx.db
    .selectFrom('sagegames_game_results')
    .select(['score', 'status'])
    .where('session_id', '=', s.id)
    .executeTakeFirst();
  if (!result) throw new HttpError(409, 'Finish the game first', 'game_not_finished');
  if (result.status !== 'verified') throw new HttpError(409, "This game's result was not accepted", 'result_rejected');
  const now = ctx.now();
  const id = randomId('chal', 10);
  await ctx.db
    .insertInto('sagegames_challenges')
    .values({
      id,
      tenant_id: s.tenant_id,
      game_id: s.game_id,
      kind: 'friend',
      day: null,
      seed: s.seed,
      rules_version: s.rules_version,
      resolved_config: json(s.resolved_config as Record<string, unknown>),
      source_session_id: s.id,
      created_by: s.external_user_id,
      created_by_name: s.display_name,
      target_score: result.score,
      context_id: s.context_id,
      is_test: s.is_test,
      expires_at: new Date(now.getTime() + FRIEND_DAYS * 86_400_000),
      created_at: now,
    })
    .execute();
  return loadChallenge(ctx.db, s.tenant_id, id);
}

/**
 * The challenge's board. Daily: each player's first finished attempt (replays don't count, since
 * the puzzle is the same). Beat my score: each player's best, the challenger's own game included.
 */
export async function challengeBoard(q: Db, c: ChallengeRow, limit = BOARD_LIMIT): Promise<ChallengeEntry[]> {
  let query = q
    .selectFrom('sagegames_game_results as r')
    .innerJoin('sagegames_game_sessions as s', 's.id', 'r.session_id')
    .select(['r.external_user_id', 'r.display_name', 'r.score', 'r.duration_ms', 'r.completed_at', 'r.status', 'r.flags'])
    .where('r.is_test', '=', c.is_test)
    .where('r.tenant_id', '=', c.tenant_id);
  query =
    c.kind === 'friend' && c.source_session_id
      ? query.where((eb) => eb.or([eb('s.challenge_id', '=', c.id), eb('s.id', '=', c.source_session_id!)]))
      : query.where('s.challenge_id', '=', c.id);
  const rows = await query.orderBy('r.completed_at').limit(5000).execute();
  const byPlayer = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const clean = r.status === 'verified' && (!Array.isArray(r.flags) || (r.flags as unknown[]).length === 0);
    if (!clean) continue;
    const prev = byPlayer.get(r.external_user_id);
    if (!prev) byPlayer.set(r.external_user_id, r);
    else if (c.kind === 'friend' && (r.score > prev.score || (r.score === prev.score && r.duration_ms < prev.duration_ms))) byPlayer.set(r.external_user_id, r);
  }
  const sorted = [...byPlayer.values()].sort((a, b) => b.score - a.score || a.duration_ms - b.duration_ms);
  const shown = sorted.slice(0, limit);
  const profiles = await profilesOf(q, { tenantId: c.tenant_id, isTest: c.is_test }, shown.map((r) => r.external_user_id));
  let rank = 0;
  return shown.map((r, i) => {
    if (i === 0 || r.score !== sorted[i - 1].score || r.duration_ms !== sorted[i - 1].duration_ms) rank = i + 1;
    return {
      rank,
      externalUserId: r.external_user_id,
      displayName: shownName(profiles.get(r.external_user_id)?.displayName, r.display_name),
      avatarUrl: profiles.get(r.external_user_id)?.avatarUrl ?? null,
      score: r.score,
      durationMs: r.duration_ms,
      completedAt: new Date(r.completed_at).toISOString(),
    };
  });
}

export async function hostChallengeBoard(ctx: AppContext, host: HostAuth, challengeId: string) {
  const c = await loadChallenge(ctx.db, host.tenantId, challengeId);
  if (c.is_test !== host.isTest) throw new HttpError(404, 'Challenge not found', 'challenge_not_found');
  return { challenge: await challengeView(ctx.db, c), entries: await challengeBoard(ctx.db, c) };
}

/** For a player in a challenge game: the challenge, its board and where they stand. */
export async function sessionChallenge(ctx: AppContext, s: SessionRow) {
  if (!s.challenge_id) throw new HttpError(404, 'This game is not part of a challenge', 'no_challenge');
  const c = await loadChallenge(ctx.db, s.tenant_id, s.challenge_id);
  const entries = await challengeBoard(ctx.db, c, 500);
  const you = entries.find((e) => e.externalUserId === s.external_user_id) ?? null;
  const mine = await ctx.db.selectFrom('sagegames_game_results').select(['score']).where('session_id', '=', s.id).executeTakeFirst();
  return {
    challenge: await challengeView(ctx.db, c),
    entries: entries.slice(0, 20),
    you,
    /** Beat my score: whether this game beat the target. */
    beat: c.target_score === null || !mine ? null : mine.score > c.target_score,
  };
}
