import { sql } from 'kysely';
import { GamePlayerStats, Leaderboard, LeaderboardEntry, LeaderboardPeriod, PlayerStats } from '@sagegames/types';
import { Db } from '../db/db';
import { periodStart } from './periods';
import { soloRanking } from './ranking';

export { periodStart } from './periods';

export interface BoardFilter {
  tenantId: string;
  gameId: string;
  period?: LeaderboardPeriod;
  /** Restrict to one chat, group or other host-defined context. */
  contextId?: string | null;
  /** For today, this_week and this_month (IANA name; the app's zone, else UTC). */
  timeZone?: string;
  /** Only these sessions' results (a challenge board); otherwise every result for the game. */
  challengeId?: string;
  /** The app shows casual scores: include solo results of games with hidden information. */
  casualBoards?: boolean;
}

const CALENDAR = new Set<LeaderboardPeriod>(['today', 'this_week', 'this_month']);

// ---- A short cache. Boards are recomputed from results, so a popular board asked for many times a
// second (every player's result screen) is served from memory for a few seconds. A stored result
// bumps its game's generation, which retires the cached boards for that game at once.

const CACHE_TTL_MS = 5_000;
const CACHE_MAX = 2_000;
const generations = new Map<string, number>();
type CacheEntry = { at: number; gen: number; value: unknown };
// One cache per database handle, so two databases (tests, or two apps in one process) never share.
const caches = new WeakMap<object, Map<string, CacheEntry>>();

const genKey = (tenantId: string, gameId: string) => `${tenantId}|${gameId}`;

/** Called whenever a result is stored: the game's cached boards are stale. */
export function invalidateBoards(tenantId: string, gameId: string): void {
  const k = genKey(tenantId, gameId);
  generations.set(k, (generations.get(k) ?? 0) + 1);
}

async function cached<T>(db: object, tenantId: string, gameId: string, key: string, now: number, load: () => Promise<T>): Promise<T> {
  let cache = caches.get(db);
  if (!cache) caches.set(db, (cache = new Map()));
  const gen = generations.get(genKey(tenantId, gameId)) ?? 0;
  const hit = cache.get(key);
  if (hit && hit.gen === gen && now - hit.at < CACHE_TTL_MS && now >= hit.at) return hit.value as T;
  const value = await load();
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: now, gen, value });
  return value;
}

/**
 * Best valid score per player (earliest achievement wins a tie with yourself). Window functions,
 * so it runs the same on Postgres, MySQL 8+ and SQLite 3.25+.
 */
function bestPerPlayer(f: { tenantId: string; gameId: string; since: Date; contextId: string | null; challengeId?: string; casualBoards?: boolean }) {
  return sql`
    select external_user_id, score, completed_at
      from (
        select external_user_id, score, completed_at,
               row_number() over (partition by external_user_id order by score desc, completed_at asc) as best_rank
          from ${sql.table('sagegames_game_results')}
         where tenant_id = ${f.tenantId}
           and game_id = ${f.gameId}
           and is_valid = ${true}
           and ${f.casualBoards ? sql`(ranked = ${true} or unranked_reason = 'hidden_information')` : sql`ranked = ${true}`}
           and status = 'verified'
           and completed_at >= ${f.since}
           ${f.contextId !== null ? sql`and context_id = ${f.contextId}` : sql``}
           ${
             f.challengeId !== undefined
               ? sql`and session_id in (select id from ${sql.table('sagegames_game_sessions')} where tenant_id = ${f.tenantId} and challenge_id = ${f.challengeId})`
               : sql``
           }
      ) per_player
     where best_rank = 1`;
}

interface BoardRow {
  external_user_id: string;
  score: number;
  completed_at: Date;
  rank: number;
  total: number;
}

/** The name each player gave most recently, in any game (a name set with an old best score goes stale). */
async function latestNames(q: Db, tenantId: string, players: string[]): Promise<Map<string, string>> {
  if (players.length === 0) return new Map();
  const { rows } = await sql<{ external_user_id: string; display_name: string }>`
    select external_user_id, display_name
      from (
        select external_user_id, display_name,
               row_number() over (partition by external_user_id order by created_at desc, id desc) as recency
          from ${sql.table('sagegames_game_sessions')}
         where tenant_id = ${tenantId}
           and is_test = ${false}
           and external_user_id in (${sql.join(players)})
           and display_name is not null
           and display_name <> ''
      ) named
     where recency = 1`.execute(q);
  return new Map(rows.map((r) => [r.external_user_id, r.display_name]));
}

const boardEntry = (gameId: string, names: Map<string, string>, r: Omit<BoardRow, 'total'>): LeaderboardEntry => ({
  rank: Number(r.rank),
  externalUserId: r.external_user_id,
  username: names.get(r.external_user_id),
  score: Number(r.score),
  achievedAt: r.completed_at.toISOString(),
  gameId,
});

/** A board for one player's session: with their own row, wherever they stand. */
export async function leaderboardFor(q: Db, filter: BoardFilter, externalUserId: string, page: { limit: number; offset: number }, now: Date) {
  const board = await leaderboard(q, filter, page, now);
  const you = board.entries.find((e) => e.externalUserId === externalUserId) ?? (board.totalPlayers > board.entries.length ? await playerEntry(q, filter, externalUserId, now) : null);
  return { ...board, you };
}

/** One player's row on a board, or null if they have none. */
async function playerEntry(q: Db, filter: BoardFilter, externalUserId: string, now: Date): Promise<LeaderboardEntry | null> {
  const since = periodStart(filter.period, now, filter.timeZone ?? 'UTC');
  const best = bestPerPlayer({ tenantId: filter.tenantId, gameId: filter.gameId, since, contextId: filter.contextId ?? null, challengeId: filter.challengeId, casualBoards: filter.casualBoards });
  const { rows } = await sql<Omit<BoardRow, 'total'>>`
    with best as (${best}),
         ranked as (select external_user_id, score, completed_at, rank() over (order by score desc) as ${sql.id('rank')} from best)
    select external_user_id, score, completed_at, ${sql.id('rank')} from ranked where external_user_id = ${externalUserId}`.execute(q);
  return rows[0] ? boardEntry(filter.gameId, await latestNames(q, filter.tenantId, [externalUserId]), rows[0]) : null;
}

export async function leaderboard(
  q: Db,
  filter: BoardFilter,
  page: { limit: number; offset: number },
  now: Date
): Promise<Leaderboard & { contextId?: string }> {
  const timeZone = filter.timeZone ?? 'UTC';
  const key = JSON.stringify([filter.tenantId, filter.gameId, filter.period ?? 'all_time', filter.contextId ?? null, timeZone, filter.challengeId ?? null, filter.casualBoards ?? false, page.limit, page.offset]);
  return cached(q, filter.tenantId, filter.gameId, key, now.getTime(), () => computeBoard(q, { ...filter, timeZone }, page, now));
}

async function computeBoard(
  q: Db,
  filter: BoardFilter & { timeZone: string },
  page: { limit: number; offset: number },
  now: Date
): Promise<Leaderboard & { contextId?: string }> {
  const since = periodStart(filter.period, now, filter.timeZone);
  const best = bestPerPlayer({ tenantId: filter.tenantId, gameId: filter.gameId, since, contextId: filter.contextId ?? null, challengeId: filter.challengeId, casualBoards: filter.casualBoards });
  const solo = soloRanking(filter.gameId, filter.casualBoards ?? false);
  // Ties share a rank; earlier achievers list first.
  const { rows } = await sql<BoardRow>`
    with best as (${best})
    select external_user_id, score, completed_at,
           rank() over (order by score desc) as ${sql.id('rank')},
           count(*) over () as total
      from best
     order by score desc, completed_at asc, external_user_id asc
     limit ${page.limit} offset ${page.offset}`.execute(q);

  let total = Number(rows[0]?.total ?? 0);
  if (rows.length === 0 && page.offset > 0) {
    const count = await sql<{ total: number }>`with best as (${best}) select count(*) as total from best`.execute(q);
    total = Number(count.rows[0]?.total ?? 0);
  }

  const names = await latestNames(q, filter.tenantId, rows.map((r) => r.external_user_id));

  return {
    gameId: filter.gameId,
    contextId: filter.contextId ?? undefined,
    period: filter.period ?? 'all_time',
    ...(filter.period && CALENDAR.has(filter.period) ? { timeZone: filter.timeZone, periodStart: since.toISOString() } : {}),
    totalPlayers: total,
    soloRanking: solo,
    casual: solo === 'casual',
    entries: rows.map((r) => boardEntry(filter.gameId, names, r)),
  };
}

/** A player's all-time rank for a game (and context, if given), or null if unranked. */
export async function rankFor(
  q: Db,
  filter: { tenantId: string; gameId: string; contextId: string | null; externalUserId: string; casualBoards?: boolean }
): Promise<number | null> {
  const best = bestPerPlayer({ tenantId: filter.tenantId, gameId: filter.gameId, since: new Date(0), contextId: filter.contextId, casualBoards: filter.casualBoards });
  const { rows } = await sql<{ player_rank: number }>`
    with best as (${best}),
         ranked as (select external_user_id, rank() over (order by score desc) as player_rank from best)
    select player_rank from ranked where external_user_id = ${filter.externalUserId}`.execute(q);
  return rows[0] ? Number(rows[0].player_rank) : null;
}

export async function playerStats(q: Db, tenantId: string, externalUserId: string): Promise<PlayerStats> {
  const rows = await q
    .selectFrom('sagegames_player_stats')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('external_user_id', '=', externalUserId)
    .execute();

  // Games started (not only finished) per game: a session counts once it has been started.
  const startedRows = await q
    .selectFrom('sagegames_game_sessions')
    .select((eb) => ['game_id', eb.fn.countAll<number>().as('n')])
    .where('tenant_id', '=', tenantId)
    .where('external_user_id', '=', externalUserId)
    .where('status', '<>', 'created')
    .groupBy('game_id')
    .execute();
  const started = new Map(startedRows.map((r) => [r.game_id, Number(r.n)]));
  const gamesPlayed = startedRows.reduce((sum, r) => sum + Number(r.n), 0);

  const perGameStats: Record<string, GamePlayerStats> = {};
  let gamesCompleted = 0;
  let totalScore = 0;
  for (const r of rows) {
    const total = Number(r.total_score);
    const completed = Number(r.games_completed);
    gamesCompleted += completed;
    totalScore += total;
    const startedHere = started.get(r.game_id) ?? 0;
    started.delete(r.game_id);
    perGameStats[r.game_id] = {
      gameId: r.game_id,
      gamesPlayed: Math.max(startedHere, completed),
      gamesCompleted: completed,
      totalScore: total,
      highestScore: Number(r.highest_score),
      averageScore: completed > 0 ? total / completed : 0,
      totalPlayTimeSeconds: Math.round(Number(r.total_play_time_ms) / 1000),
    };
  }

  // Games started but never finished (no valid result yet) still show how often they were played.
  for (const [gameId, n] of started) {
    perGameStats[gameId] = { gameId, gamesPlayed: n, gamesCompleted: 0, totalScore: 0, highestScore: 0, averageScore: 0, totalPlayTimeSeconds: 0 };
  }

  return {
    externalUserId,
    gamesPlayed,
    gamesCompleted,
    totalScore,
    averageScore: gamesCompleted > 0 ? totalScore / gamesCompleted : 0,
    perGameStats,
  };
}

/** The app's time zone for calendar boards (UTC when unset). */
export async function appTimeZone(q: Db, tenantId: string): Promise<string> {
  const row = await q.selectFrom('sagegames_tenants').select('time_zone').where('id', '=', tenantId).executeTakeFirst();
  return row?.time_zone || 'UTC';
}
