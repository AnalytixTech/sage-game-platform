/**
 * A player's data, for the host: everything held about them in one file, and deleting it.
 *
 * Deleting removes the player's own games, results, stats, progress and profile. Games they shared
 * with someone else stay in the other player's history, with this player's id replaced by a random
 * one and their name and picture removed.
 */
import crypto from 'crypto';
import { sql } from 'kysely';
import { changed, Db, dialectOf, json } from '../db/db';
import { AppContext, HostAuth } from '../http/context';
import { HttpError } from '../http/errors';
import { invalidateTenantBoards, playerStats } from './leaderboards';
import { getProfile } from './profiles';
import { playerProgress } from './progress';
import { resignTurn, TurnOptions } from './turns';

/** Ids are looked up and deleted in groups, so a very active player can't outgrow a statement. */
const CHUNK = 500;
/** Leaving a league can start its next round, with a new game to leave. */
const MAX_LEAVES = 200;

function chunks<T>(list: T[]): T[][] {
  return Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

/** The player's matches that are still going. */
async function openMatches(q: Db, host: HostAuth, user: string) {
  return q
    .selectFrom('sagegames_match_players as p')
    .innerJoin('sagegames_matches as m', 'm.id', 'p.match_id')
    .select(['m.id', 'm.kind', 'p.session_id'])
    .where('m.tenant_id', '=', host.tenantId)
    .where('m.is_test', '=', host.isTest)
    .where('p.external_user_id', '=', user)
    .where('m.status', 'in', ['lobby', 'countdown', 'in_progress'])
    .execute();
}

// ---------------------------------------------------------------- queued webhooks

/** Webhook rows whose payload has the player's id in it somewhere. */
async function webhooksAbout(q: Db, tenantId: string, user: string) {
  const needle = JSON.stringify(user);
  const text = dialectOf(q) === 'postgres' ? sql`position(${needle} in payload::text)` : sql`instr(payload, ${needle})`;
  return q
    .selectFrom('sagegames_webhook_deliveries')
    .select(['id', 'event_type', 'payload', 'status', 'created_at'])
    .where('tenant_id', '=', tenantId)
    .where(sql<boolean>`${text} > 0`)
    .orderBy('id')
    .execute();
}

/**
 * A copy of `value` with the player replaced. Only fields that hold a player id are touched, so an
 * id that happens to equal another value (a game, a status) changes nothing else.
 */
export function withoutPlayer(value: unknown, user: string, alias: string): unknown {
  if (Array.isArray(value)) return value.map((v) => withoutPlayer(v, user, alias));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if ((k === 'externalUserId' || k === 'vs' || k === 'winner' || k === 'requestedBy') && v === user) out[k] = alias;
    else if (k === 'players' && Array.isArray(v)) out[k] = v.map((p) => (p === user ? alias : withoutPlayer(p, user, alias)));
    else out[k] = withoutPlayer(v, user, alias);
  }
  if ((value as { externalUserId?: unknown }).externalUserId === user) {
    for (const k of ['displayName', 'avatarUrl']) if (k in out) out[k] = null;
  }
  return out;
}

// ---------------------------------------------------------------- delete

export interface DeletedPlayer {
  externalUserId: string;
  /** What the player's id was replaced with in games they shared; null if there were none. */
  replacedWith: string | null;
  deleted: { sessions: number; results: number; challenges: number; webhooks: number };
  /** Shared matches and tournaments kept for the other players. */
  anonymised: { matches: number; tournaments: number };
}

export async function deletePlayer(
  ctx: AppContext,
  host: HostAuth,
  user: string,
  opts: TurnOptions & { changed?: (matchId: string) => Promise<void> } = {}
): Promise<DeletedPlayer> {
  const busy = () => new HttpError(409, 'This player is in an online battle. Try again when it ends (a few minutes at most)', 'player_busy');
  // Play a friend games can last for days, so the player leaves them: the friend wins.
  for (let i = 0; ; i++) {
    const open = await openMatches(ctx.db, host, user);
    if (open.some((m) => m.kind === 'race')) throw busy();
    if (open.length === 0) break;
    if (i >= MAX_LEAVES) throw new HttpError(409, 'This player still has games in progress. Try again', 'player_busy');
    try {
      await resignTurn(ctx, open[0].session_id, open[0].id, opts);
    } catch (err) {
      // It ended by itself first (time ran out, or its rules changed); that is stored.
      if (!(err instanceof HttpError) || (err.code !== 'game_over' && err.code !== 'rules_changed')) throw err;
    }
    await opts.changed?.(open[0].id).catch(() => undefined);
  }

  const out = await ctx.db.transaction().execute(async (q) => {
    if ((await openMatches(q, host, user)).length) throw busy();
    const alias = `deleted_${crypto.randomBytes(12).toString('hex')}`;
    const sessions = await q
      .selectFrom('sagegames_game_sessions')
      .select(['id', 'mode', 'match_id'])
      .where('tenant_id', '=', host.tenantId)
      .where('is_test', '=', host.isTest)
      .where('external_user_id', '=', user)
      .execute();
    const seats = sessions.filter((s) => s.mode === 'match');
    const solo = sessions.filter((s) => s.mode !== 'match');

    const challenges = await deleteChallenges(q, host, user);

    let results = 0;
    for (const ids of chunks(sessions.map((s) => s.id))) {
      results += changed(await q.deleteFrom('sagegames_game_results').where('session_id', 'in', ids).executeTakeFirst());
      await q.deleteFrom('sagegames_session_logs').where('session_id', 'in', ids).execute();
    }
    for (const ids of chunks(solo.map((s) => s.id))) await q.deleteFrom('sagegames_game_sessions').where('id', 'in', ids).execute();
    // A seat's row stays (the match and its moves point at it) with nothing personal in it.
    for (const s of seats) {
      await q
        .updateTable('sagegames_game_sessions')
        .set({ external_user_id: alias, display_name: null, metadata: json({}), session_token_hash: `deleted_${crypto.randomBytes(16).toString('hex')}` })
        .where('id', '=', s.id)
        .execute();
    }

    const matches = await anonymiseMatches(q, seats.map((s) => s.match_id).filter((id): id is string => !!id), user, alias);
    const tournaments = await anonymiseTournaments(q, host, user, alias);

    let webhooks = 0;
    if (!host.isTest) {
      for (const w of await webhooksAbout(q, host.tenantId, user)) {
        const payload = w.payload as Record<string, unknown>;
        if (w.event_type === 'session.completed' && payload.externalUserId === user) {
          await q.deleteFrom('sagegames_webhook_deliveries').where('id', '=', w.id).execute();
          webhooks++;
        } else {
          await q.updateTable('sagegames_webhook_deliveries').set({ payload: json(withoutPlayer(payload, user, alias)) }).where('id', '=', w.id).execute();
        }
      }
      // Kept per app, without a test mode: only live games ever add to them.
      for (const table of ['sagegames_player_stats', 'sagegames_player_progress', 'sagegames_player_achievements'] as const) {
        await q.deleteFrom(table).where('tenant_id', '=', host.tenantId).where('external_user_id', '=', user).execute();
      }
    }
    await q
      .deleteFrom('sagegames_player_profiles')
      .where('tenant_id', '=', host.tenantId)
      .where('is_test', '=', host.isTest)
      .where('external_user_id', '=', user)
      .execute();

    return {
      externalUserId: user,
      replacedWith: matches + tournaments > 0 ? alias : null,
      deleted: { sessions: solo.length, results, challenges, webhooks },
      anonymised: { matches, tournaments },
    };
  });
  invalidateTenantBoards(host.tenantId);
  return out;
}

/** Challenges the player set: gone if nobody else took them on, otherwise kept without a name. */
async function deleteChallenges(q: Db, host: HostAuth, user: string): Promise<number> {
  const mine = await q
    .selectFrom('sagegames_challenges')
    .select('id')
    .where('tenant_id', '=', host.tenantId)
    .where('is_test', '=', host.isTest)
    .where('created_by', '=', user)
    .execute();
  let deleted = 0;
  for (const { id } of mine) {
    const taken = await q
      .selectFrom('sagegames_game_sessions')
      .select('id')
      .where('challenge_id', '=', id)
      .where('external_user_id', '<>', user)
      .limit(1)
      .executeTakeFirst();
    if (taken) {
      await q.updateTable('sagegames_challenges').set({ created_by: null, created_by_name: null, source_session_id: null }).where('id', '=', id).execute();
    } else {
      await q.updateTable('sagegames_game_sessions').set({ challenge_id: null }).where('challenge_id', '=', id).execute();
      await q.deleteFrom('sagegames_challenges').where('id', '=', id).execute();
      deleted++;
    }
  }
  return deleted;
}

async function anonymiseMatches(q: Db, matchIds: string[], user: string, alias: string): Promise<number> {
  for (const ids of chunks(matchIds)) {
    await q.updateTable('sagegames_match_players').set({ external_user_id: alias, display_name: null }).where('match_id', 'in', ids).where('external_user_id', '=', user).execute();
    const matches = await q.selectFrom('sagegames_matches').select(['id', 'standings']).where('id', 'in', ids).where('standings', 'is not', null).execute();
    for (const m of matches) {
      await q.updateTable('sagegames_matches').set({ standings: json(withoutPlayer(m.standings, user, alias)) }).where('id', '=', m.id).execute();
    }
    // The other player's result names who they played.
    const others = await q
      .selectFrom('sagegames_game_results as r')
      .innerJoin('sagegames_game_sessions as s', 's.id', 'r.session_id')
      .select(['r.id', 'r.result'])
      .where('s.match_id', 'in', ids)
      .execute();
    for (const r of others) {
      if ((r.result as { vs?: unknown } | null)?.vs !== user) continue;
      await q.updateTable('sagegames_game_results').set({ result: json(withoutPlayer(r.result, user, alias)) }).where('id', '=', r.id).execute();
    }
  }
  return matchIds.length;
}

async function anonymiseTournaments(q: Db, host: HostAuth, user: string, alias: string): Promise<number> {
  const entered = await q
    .selectFrom('sagegames_tournament_players as p')
    .innerJoin('sagegames_tournaments as t', 't.id', 'p.tournament_id')
    .select(['t.id', 't.status', 't.winner'])
    .where('t.tenant_id', '=', host.tenantId)
    .where('t.is_test', '=', host.isTest)
    .where('p.external_user_id', '=', user)
    .execute();
  let kept = 0;
  for (const t of entered) {
    if (t.status === 'open') {
      await q.deleteFrom('sagegames_tournament_players').where('tournament_id', '=', t.id).where('external_user_id', '=', user).execute();
      continue;
    }
    kept++;
    await q
      .updateTable('sagegames_tournament_players')
      .set({ external_user_id: alias, display_name: null })
      .where('tournament_id', '=', t.id)
      .where('external_user_id', '=', user)
      .execute();
    for (const column of ['player_a', 'player_b', 'winner'] as const) {
      await q.updateTable('sagegames_tournament_games').set({ [column]: alias }).where('tournament_id', '=', t.id).where(column, '=', user).execute();
    }
    if (t.winner === user) await q.updateTable('sagegames_tournaments').set({ winner: alias }).where('id', '=', t.id).execute();
  }
  return kept;
}

// ---------------------------------------------------------------- export

/** Everything held about a player, as one JSON document. Other players are never named in it. */
export async function exportPlayer(ctx: AppContext, host: HostAuth, user: string) {
  const q = ctx.db;
  const sessions = await q
    .selectFrom('sagegames_game_sessions as s')
    .leftJoin('sagegames_game_results as r', 'r.session_id', 's.id')
    .leftJoin('sagegames_session_logs as l', 'l.session_id', 's.id')
    .select([
      's.id', 's.game_id', 's.mode', 's.status', 's.display_name', 's.context_id', 's.match_id', 's.challenge_id', 's.metadata', 's.resolved_config',
      's.created_at', 's.started_at', 's.completed_at',
      'r.status as verdict', 'r.reject_code', 'r.score', 'r.duration_ms', 'r.result', 'r.flags', 'r.is_valid', 'r.ranked', 'r.unranked_reason', 'r.progress',
      'l.log',
    ])
    .where('s.tenant_id', '=', host.tenantId)
    .where('s.is_test', '=', host.isTest)
    .where('s.external_user_id', '=', user)
    .orderBy('s.created_at')
    .orderBy('s.id')
    .execute();
  const matches = await q
    .selectFrom('sagegames_match_players as p')
    .innerJoin('sagegames_matches as m', 'm.id', 'p.match_id')
    .select(['m.id', 'm.kind', 'm.game_id', 'm.status', 'm.context_id', 'm.created_at', 'm.started_at', 'm.finished_at', 'm.tournament_id', 'p.session_id', 'p.status as player_status', 'p.rank', 'p.score', 'p.finished_ms'])
    .where('m.tenant_id', '=', host.tenantId)
    .where('m.is_test', '=', host.isTest)
    .where('p.external_user_id', '=', user)
    .orderBy('m.created_at')
    .orderBy('m.id')
    .execute();
  const moves = new Map<string, { seq: number; action: unknown; playedAt: string | null }[]>();
  for (const ids of chunks(matches.filter((m) => m.kind === 'turns').map((m) => m.session_id))) {
    const rows = await q.selectFrom('sagegames_match_moves').select(['session_id', 'seq', 'action', 'played_at']).where('session_id', 'in', ids).orderBy('seq').execute();
    for (const r of rows) moves.set(r.session_id, [...(moves.get(r.session_id) ?? []), { seq: r.seq, action: r.action, playedAt: iso(r.played_at) }]);
  }
  const challenges = await q
    .selectFrom('sagegames_challenges')
    .select(['id', 'kind', 'game_id', 'target_score', 'context_id', 'created_by_name', 'created_at', 'expires_at'])
    .where('tenant_id', '=', host.tenantId)
    .where('is_test', '=', host.isTest)
    .where('created_by', '=', user)
    .orderBy('created_at')
    .execute();
  const tournaments = await q
    .selectFrom('sagegames_tournament_players as p')
    .innerJoin('sagegames_tournaments as t', 't.id', 'p.tournament_id')
    .select(['t.id', 't.name', 't.game_id', 't.format', 't.status', 't.winner', 'p.display_name', 'p.points', 'p.wins', 'p.draws', 'p.losses', 'p.eliminated_round', 'p.joined_at'])
    .where('t.tenant_id', '=', host.tenantId)
    .where('t.is_test', '=', host.isTest)
    .where('p.external_user_id', '=', user)
    .orderBy('p.joined_at')
    .execute();
  const webhooks = host.isTest ? [] : await webhooksAbout(q, host.tenantId, user);

  /** The opponent's id is theirs, not this player's. */
  const own = (result: unknown) => {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return result;
    const { vs: _vs, ...rest } = result as Record<string, unknown>;
    return rest;
  };
  return {
    externalUserId: user,
    exportedAt: ctx.now().toISOString(),
    profile: await getProfile(q, host, user),
    ...(host.isTest ? {} : { stats: await playerStats(q, host.tenantId, user), progress: await playerProgress(q, host.tenantId, user, ctx.now()) }),
    games: sessions.map((s) => ({
      sessionId: s.id,
      gameId: s.game_id,
      mode: s.mode,
      status: s.status,
      displayName: s.display_name,
      contextId: s.context_id,
      matchId: s.match_id,
      challengeId: s.challenge_id,
      metadata: s.metadata,
      // The settings can give away the answers (a quiz's questions), so not while it is being played.
      config: s.status === 'completed' ? s.resolved_config : null,
      createdAt: iso(s.created_at),
      startedAt: iso(s.started_at),
      completedAt: iso(s.completed_at),
      result:
        s.verdict === null
          ? null
          : {
              status: s.verdict,
              valid: s.is_valid,
              score: s.score,
              durationMs: s.duration_ms,
              details: own(s.result),
              flags: s.flags,
              rejectCode: s.reject_code,
              ranked: s.ranked,
              unrankedReason: s.unranked_reason,
              progress: s.progress,
            },
      log: s.log,
    })),
    matches: matches.map((m) => ({
      matchId: m.id,
      kind: m.kind,
      gameId: m.game_id,
      status: m.status,
      contextId: m.context_id,
      tournamentId: m.tournament_id,
      createdAt: iso(m.created_at),
      startedAt: iso(m.started_at),
      finishedAt: iso(m.finished_at),
      playerStatus: m.player_status,
      rank: m.rank,
      score: m.score,
      finishedMs: m.finished_ms,
      moves: moves.get(m.session_id) ?? [],
    })),
    challenges: challenges.map((c) => ({
      challengeId: c.id,
      kind: c.kind,
      gameId: c.game_id,
      targetScore: c.target_score,
      contextId: c.context_id,
      displayName: c.created_by_name,
      createdAt: iso(c.created_at),
      expiresAt: iso(c.expires_at),
    })),
    tournaments: tournaments.map((t) => ({
      tournamentId: t.id,
      name: t.name,
      gameId: t.game_id,
      format: t.format,
      status: t.status,
      won: t.winner === user,
      displayName: t.display_name,
      points: t.points,
      wins: t.wins,
      draws: t.draws,
      losses: t.losses,
      eliminatedRound: t.eliminated_round,
      joinedAt: iso(t.joined_at),
    })),
    // Payloads only for events about this player alone; the others name their opponents.
    webhooks: webhooks.map((w) => {
      const payload = w.payload as Record<string, unknown>;
      const mine = w.event_type === 'session.completed' && payload.externalUserId === user;
      return { id: `evt_${w.id}`, type: w.event_type, status: w.status, createdAt: iso(w.created_at), data: mine ? { ...payload, result: own(payload.result) } : null };
    }),
  };
}
