/**
 * Tournaments: a knockout bracket or a league (everyone plays everyone), played as Play a friend
 * games. Each round has a deadline: a game still going when it passes ends on time against the
 * player to move. Rounds move on by themselves when their last game ends.
 */
import { createRng } from '@sagegames/engine';
import { MatchPlayerToken } from '@sagegames/types';
import { randomId } from '../auth/keys';
import { Db, forUpdate, json } from '../db/db';
import { SessionRow } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { HttpError } from '../http/errors';
import { enqueueWebhook } from '../webhooks/outbox';
import { rulesFor } from '../catalog';
import { matchAborted } from './matchEvents';
import { mintPlayerToken, PlayerInput } from './matches';
import { profilesOf, saveProfiles, shownName } from './profiles';
import { resolveGame } from './sessions';
import { createTurnMatch, endTurnGameOnTime, TurnFinishedHook, TurnMatchRow } from './turns';

export const MIN_TOURNAMENT_PLAYERS = 2;
export const MAX_TOURNAMENT_PLAYERS = 64;
/** A knockout game that keeps ending in a draw is replayed this many times, then the higher seed goes through. */
const KNOCKOUT_REPLAYS = 2;
const POINTS = { win: 3, draw: 1, loss: 0 };

export type TournamentFormat = 'knockout' | 'league';
export type TournamentStatus = 'open' | 'running' | 'finished' | 'cancelled';

export interface TournamentRow {
  id: string;
  tenant_id: string;
  game_id: string;
  name: string;
  format: TournamentFormat;
  status: TournamentStatus;
  resolved_config: Record<string, unknown>;
  context_id: string | null;
  is_test: boolean;
  current_round: number;
  round_hours: number;
  max_players: number;
  winner: string | null;
  starts_at: Date | null;
  finished_at: Date | null;
  created_at: Date;
}

interface PlayerRow {
  tournament_id: string;
  external_user_id: string;
  display_name: string | null;
  seed_no: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  eliminated_round: number | null;
  joined_at: Date;
}

interface GameRow {
  id: string;
  tournament_id: string;
  round: number;
  slot: number;
  player_a: string | null;
  player_b: string | null;
  match_id: string | null;
  winner: string | null;
  status: 'pending' | 'playing' | 'finished' | 'bye' | 'forfeit';
  due_at: Date | null;
  finished_at: Date | null;
}

export interface TournamentPlayerView {
  rank: number;
  externalUserId: string;
  displayName: string | null;
  avatarUrl: string | null;
  seed: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  /** Knockout: the round this player went out in (null while still in, or for the winner). */
  eliminatedRound: number | null;
}

export interface TournamentGameView {
  round: number;
  slot: number;
  players: [string | null, string | null];
  matchId: string | null;
  winner: string | null;
  status: GameRow['status'];
  dueAt: string | null;
}

export interface TournamentView {
  tournamentId: string;
  name: string;
  gameId: string;
  format: TournamentFormat;
  status: TournamentStatus;
  config: Record<string, unknown>;
  contextId: string | null;
  maxPlayers: number;
  roundHours: number;
  currentRound: number;
  /** Rounds in all (known once the tournament starts). */
  totalRounds: number | null;
  startsAt: string | null;
  finishedAt: string | null;
  winner: string | null;
  players: TournamentPlayerView[];
  games: TournamentGameView[];
}

export interface CreateTournamentInput {
  gameId: string;
  name: string;
  format: TournamentFormat;
  config?: Record<string, unknown>;
  contextId?: string;
  maxPlayers?: number;
  /** Hours each round lasts (default 24; 168 for a weekly league). */
  roundHours?: number;
  /** Start by itself at this time (players can join until then). */
  startsAt?: string;
  players?: PlayerInput[];
}

const hostOf = (t: TournamentRow): HostAuth => ({ tenantId: t.tenant_id, isTest: t.is_test, keyId: null });

async function loadTournament(q: Db, tenantId: string, id: string, lock = false): Promise<TournamentRow> {
  const qb = q.selectFrom('sagegames_tournaments').selectAll().where('id', '=', id).where('tenant_id', '=', tenantId);
  const row = (await (lock ? forUpdate(q, qb) : qb).executeTakeFirst()) as TournamentRow | undefined;
  if (!row) throw new HttpError(404, 'Tournament not found', 'tournament_not_found');
  return row;
}

/** A tournament as an API key sees it: a test key can't reach a live tournament, nor a live key a test one. */
async function loadHostTournament(q: Db, host: HostAuth, id: string, lock = false): Promise<TournamentRow> {
  const row = await loadTournament(q, host.tenantId, id, lock);
  if (row.is_test !== host.isTest) throw new HttpError(404, 'Tournament not found', 'tournament_not_found');
  return row;
}

/**
 * A cancelled tournament closes its unfinished games and ends their matches, so nothing is left
 * marked as playing (the clock would otherwise keep picking those rows up).
 */
async function closeOpenGames(q: Db, tournamentId: string, now: Date): Promise<void> {
  const open = await q
    .selectFrom('sagegames_tournament_games')
    .select(['id', 'match_id'])
    .where('tournament_id', '=', tournamentId)
    .where('status', 'in', ['pending', 'playing'])
    .execute();
  for (const g of open) {
    await q.updateTable('sagegames_tournament_games').set({ status: 'forfeit', finished_at: now }).where('id', '=', g.id).execute();
    if (g.match_id) {
      const match = await forUpdate(q, q.selectFrom('sagegames_matches').selectAll().where('id', '=', g.match_id)).executeTakeFirst();
      if (match?.status !== 'in_progress') continue;
      await q.updateTable('sagegames_matches').set({ status: 'aborted', finished_at: now, turn_due_at: null }).where('id', '=', g.match_id).execute();
      await matchAborted(q, match, 'tournament_cancelled', now);
    }
  }
}

async function cancelLocked(q: Db, id: string, now: Date): Promise<void> {
  await q.updateTable('sagegames_tournaments').set({ status: 'cancelled', finished_at: now }).where('id', '=', id).execute();
  await closeOpenGames(q, id, now);
}

async function playersOf(q: Db, id: string): Promise<PlayerRow[]> {
  return (await q
    .selectFrom('sagegames_tournament_players')
    .selectAll()
    .where('tournament_id', '=', id)
    .orderBy('seed_no')
    .orderBy('joined_at')
    .execute()) as PlayerRow[];
}

async function gamesOf(q: Db, id: string): Promise<GameRow[]> {
  return (await q.selectFrom('sagegames_tournament_games').selectAll().where('tournament_id', '=', id).orderBy('round').orderBy('slot').execute()) as GameRow[];
}

function totalRounds(t: TournamentRow, players: number): number | null {
  if (t.status === 'open' || players < MIN_TOURNAMENT_PLAYERS) return null;
  if (t.format === 'knockout') return Math.ceil(Math.log2(players));
  return players % 2 === 0 ? players - 1 : players;
}

function standings(t: TournamentRow, players: PlayerRow[]): PlayerRow[] {
  return [...players].sort((a, b) => {
    if (t.format === 'knockout') {
      if (t.winner) {
        if (a.external_user_id === t.winner) return -1;
        if (b.external_user_id === t.winner) return 1;
      }
      const ea = a.eliminated_round ?? Number.MAX_SAFE_INTEGER;
      const eb = b.eliminated_round ?? Number.MAX_SAFE_INTEGER;
      if (ea !== eb) return eb - ea;
      return a.seed_no - b.seed_no;
    }
    return b.points - a.points || b.wins - a.wins || a.losses - b.losses || a.seed_no - b.seed_no;
  });
}

export async function tournamentView(q: Db, t: TournamentRow): Promise<TournamentView> {
  const players = await playersOf(q, t.id);
  const games = await gamesOf(q, t.id);
  const profiles = await profilesOf(q, hostOf(t), players.map((p) => p.external_user_id));
  const sorted = standings(t, players);
  let rank = 0;
  const ranked = sorted.map((p, i) => {
    const prev = sorted[i - 1];
    const same =
      prev &&
      (t.format === 'league'
        ? prev.points === p.points && prev.wins === p.wins && prev.losses === p.losses
        : prev.eliminated_round === p.eliminated_round && p.external_user_id !== t.winner && prev.external_user_id !== t.winner && p.eliminated_round !== null);
    if (!same) rank = i + 1;
    return {
      rank,
      externalUserId: p.external_user_id,
      displayName: shownName(profiles.get(p.external_user_id)?.displayName, p.display_name),
      avatarUrl: profiles.get(p.external_user_id)?.avatarUrl ?? null,
      seed: p.seed_no,
      points: p.points,
      wins: p.wins,
      draws: p.draws,
      losses: p.losses,
      eliminatedRound: p.eliminated_round,
    };
  });
  return {
    tournamentId: t.id,
    name: t.name,
    gameId: t.game_id,
    format: t.format,
    status: t.status,
    config: t.resolved_config,
    contextId: t.context_id,
    maxPlayers: t.max_players,
    roundHours: t.round_hours,
    currentRound: t.current_round,
    totalRounds: totalRounds(t, players.length),
    startsAt: t.starts_at ? new Date(t.starts_at).toISOString() : null,
    finishedAt: t.finished_at ? new Date(t.finished_at).toISOString() : null,
    winner: t.winner,
    players: ranked,
    games: games.map((g) => ({
      round: g.round,
      slot: g.slot,
      players: [g.player_a, g.player_b],
      matchId: g.match_id,
      winner: g.winner,
      status: g.status,
      dueAt: g.due_at ? new Date(g.due_at).toISOString() : null,
    })),
  };
}

async function addPlayer(q: Db, t: TournamentRow, player: { externalUserId: string; displayName?: string }, now: Date): Promise<void> {
  const count = Number(
    (await q.selectFrom('sagegames_tournament_players').select((eb) => eb.fn.countAll().as('n')).where('tournament_id', '=', t.id).executeTakeFirst())?.n ?? 0
  );
  const existing = await q
    .selectFrom('sagegames_tournament_players')
    .select('external_user_id')
    .where('tournament_id', '=', t.id)
    .where('external_user_id', '=', player.externalUserId)
    .executeTakeFirst();
  if (existing) return;
  if (count >= t.max_players) throw new HttpError(409, 'This tournament is full', 'tournament_full');
  await q
    .insertInto('sagegames_tournament_players')
    .values({
      tournament_id: t.id,
      external_user_id: player.externalUserId,
      display_name: player.displayName ?? null,
      seed_no: count + 1,
      joined_at: new Date(now.getTime() + count),
    })
    .execute();
}

export async function createTournament(ctx: AppContext, host: HostAuth, input: CreateTournamentInput): Promise<TournamentView> {
  const { gameId, rules } = await resolveGame(ctx, host, input.gameId, input.config);
  if (!rules.versus) throw new HttpError(400, 'Tournaments are for two-person games', 'not_a_turn_game');
  const maxPlayers = input.maxPlayers ?? 16;
  if (input.players && input.players.length > maxPlayers) throw new HttpError(400, 'More players than maxPlayers', 'tournament_full');
  const now = ctx.now();
  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  if (startsAt && Number.isNaN(startsAt.getTime())) throw new HttpError(400, 'startsAt is not a date', 'invalid_request');
  const id = randomId('tour', 10);
  await saveProfiles(ctx.db, host, input.players ?? [], now);
  await ctx.db.transaction().execute(async (q) => {
    await q
      .insertInto('sagegames_tournaments')
      .values({
        id,
        tenant_id: host.tenantId,
        game_id: gameId,
        name: input.name,
        format: input.format,
        resolved_config: json(input.config ?? {}),
        context_id: input.contextId ?? null,
        is_test: host.isTest,
        round_hours: input.roundHours ?? 24,
        max_players: maxPlayers,
        starts_at: startsAt,
        created_at: now,
      })
      .execute();
    const t = await loadTournament(q, host.tenantId, id);
    for (const p of input.players ?? []) await addPlayer(q, t, p, now);
  });
  return tournamentView(ctx.db, await loadTournament(ctx.db, host.tenantId, id));
}

export async function listTournaments(ctx: AppContext, host: HostAuth, status?: TournamentStatus) {
  let qb = ctx.db
    .selectFrom('sagegames_tournaments')
    .selectAll()
    .where('tenant_id', '=', host.tenantId)
    .where('is_test', '=', host.isTest);
  if (status) qb = qb.where('status', '=', status);
  const rows = (await qb.orderBy('created_at', 'desc').limit(100).execute()) as TournamentRow[];
  return rows.map((t) => ({
    tournamentId: t.id,
    name: t.name,
    gameId: t.game_id,
    format: t.format,
    status: t.status,
    currentRound: t.current_round,
    startsAt: t.starts_at ? new Date(t.starts_at).toISOString() : null,
    winner: t.winner,
  }));
}

export async function getTournament(ctx: AppContext, host: HostAuth, id: string): Promise<TournamentView> {
  const t = await loadHostTournament(ctx.db, host, id);
  return tournamentView(ctx.db, t);
}

export async function joinTournament(ctx: AppContext, host: HostAuth, id: string, player: PlayerInput): Promise<TournamentView> {
  await ctx.db.transaction().execute(async (q) => {
    const t = await loadHostTournament(q, host, id, true);
    if (t.status !== 'open') throw new HttpError(409, 'This tournament has already started', 'tournament_started');
    await addPlayer(q, t, player, ctx.now());
  });
  await saveProfiles(ctx.db, host, [player], ctx.now());
  return getTournament(ctx, host, id);
}

export async function leaveTournament(ctx: AppContext, host: HostAuth, id: string, externalUserId: string): Promise<TournamentView> {
  await ctx.db.transaction().execute(async (q) => {
    const t = await loadHostTournament(q, host, id, true);
    if (t.status !== 'open') throw new HttpError(409, 'Players can only leave before the tournament starts', 'tournament_started');
    await q.deleteFrom('sagegames_tournament_players').where('tournament_id', '=', id).where('external_user_id', '=', externalUserId).execute();
  });
  return getTournament(ctx, host, id);
}

export async function cancelTournament(ctx: AppContext, host: HostAuth, id: string): Promise<TournamentView> {
  await ctx.db.transaction().execute(async (q) => {
    const t = await loadHostTournament(q, host, id, true);
    if (t.status === 'finished' || t.status === 'cancelled') return;
    await cancelLocked(q, id, ctx.now());
  });
  return getTournament(ctx, host, id);
}

/** Round 1 of a knockout: seed k against seed size+1-k, a missing seed being a bye. */
function knockoutFirstRound(ids: string[]): [string | null, string | null][] {
  const size = 2 ** Math.ceil(Math.log2(ids.length));
  return Array.from({ length: size / 2 }, (_, k) => [ids[k] ?? null, ids[size - 1 - k] ?? null]);
}

/** One round of a league by the circle method (null is a bye when the count is odd). */
export function leagueRound(ids: string[], round: number): [string | null, string | null][] {
  const list: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const n = list.length;
  const rest = list.slice(1);
  const shift = (round - 1) % (n - 1);
  const rotated = [list[0], ...rest.slice(rest.length - shift), ...rest.slice(0, rest.length - shift)];
  return Array.from({ length: n / 2 }, (_, i) => {
    const pair: [string | null, string | null] = [rotated[i], rotated[n - 1 - i]];
    // Swap who moves first every other round.
    return round % 2 === 0 ? [pair[1], pair[0]] : pair;
  });
}

async function createRound(ctx: AppContext, q: Db, t: TournamentRow, round: number, pairs: [string | null, string | null][], now: Date): Promise<void> {
  const players = new Map((await playersOf(q, t.id)).map((p) => [p.external_user_id, p]));
  const dueAt = new Date(now.getTime() + t.round_hours * 3_600_000);
  const started: { matchId: string; players: string[] }[] = [];
  for (const [slot, [a, b]] of pairs.entries()) {
    const id = randomId('tgame', 10);
    if (!a && !b) continue;
    if (!a || !b) {
      // A bye: a league player sits the round out; a knockout player goes through.
      await q
        .insertInto('sagegames_tournament_games')
        .values({ id, tournament_id: t.id, round, slot, player_a: a, player_b: b, winner: t.format === 'knockout' ? a ?? b : null, status: 'bye', finished_at: now })
        .execute();
      continue;
    }
    const match = await createTurnMatch(
      ctx,
      hostOf(t),
      {
        gameId: t.game_id,
        config: t.resolved_config,
        contextId: t.context_id ?? undefined,
        players: [
          { externalUserId: a, displayName: players.get(a)?.display_name ?? undefined },
          { externalUserId: b, displayName: players.get(b)?.display_name ?? undefined },
        ],
        allowSpectators: true,
      },
      { tournamentId: t.id },
      q
    );
    await q
      .insertInto('sagegames_tournament_games')
      .values({ id, tournament_id: t.id, round, slot, player_a: a, player_b: b, match_id: match.id, status: 'playing', due_at: dueAt })
      .execute();
    started.push({ matchId: match.id, players: [a, b] });
  }
  await q.updateTable('sagegames_tournaments').set({ current_round: round }).where('id', '=', t.id).execute();
  if (!t.is_test) {
    await enqueueWebhook(q, t.tenant_id, 'tournament.round_started', { tournamentId: t.id, round, dueAt: dueAt.toISOString(), games: started }, now);
  }
}

async function startLocked(ctx: AppContext, q: Db, t: TournamentRow, now: Date): Promise<void> {
  const players = await playersOf(q, t.id);
  if (players.length < MIN_TOURNAMENT_PLAYERS) throw new HttpError(409, 'A tournament needs at least two players', 'not_enough_players');
  // The draw: a fair shuffle, fixed by the tournament id so it can be checked.
  const order = createRng(`tournament|${t.id}`).shuffle(players.map((p) => p.external_user_id));
  for (const [i, id] of order.entries()) {
    await q.updateTable('sagegames_tournament_players').set({ seed_no: i + 1 }).where('tournament_id', '=', t.id).where('external_user_id', '=', id).execute();
  }
  await q.updateTable('sagegames_tournaments').set({ status: 'running', starts_at: t.starts_at ?? now }).where('id', '=', t.id).execute();
  const running = { ...t, status: 'running' as const };
  await createRound(ctx, q, running, 1, t.format === 'knockout' ? knockoutFirstRound(order) : leagueRound(order, 1), now);
  await advanceIfRoundDone(ctx, q, running.id, now);
}

export async function startTournament(ctx: AppContext, host: HostAuth, id: string): Promise<TournamentView> {
  await ctx.db.transaction().execute(async (q) => {
    const t = await loadHostTournament(q, host, id, true);
    if (t.status !== 'open') throw new HttpError(409, 'This tournament has already started', 'tournament_started');
    await startLocked(ctx, q, t, ctx.now());
  });
  return getTournament(ctx, host, id);
}

async function finishTournament(q: Db, t: TournamentRow, winner: string | null, now: Date): Promise<void> {
  await q.updateTable('sagegames_tournaments').set({ status: 'finished', winner, finished_at: now }).where('id', '=', t.id).execute();
  if (!t.is_test) {
    const view = await tournamentView(q, { ...t, status: 'finished', winner, finished_at: now });
    await enqueueWebhook(q, t.tenant_id, 'tournament.finished', { tournamentId: t.id, gameId: t.game_id, name: t.name, format: t.format, winner, standings: view.players, finishedAt: now.toISOString() }, now);
  }
}

/** When every game of the current round is over, start the next round or finish. */
async function advanceIfRoundDone(ctx: AppContext, q: Db, id: string, now: Date): Promise<void> {
  const t = (await forUpdate(q, q.selectFrom('sagegames_tournaments').selectAll().where('id', '=', id)).executeTakeFirst()) as TournamentRow | undefined;
  if (!t || t.status !== 'running') return;
  const games = (await gamesOf(q, id)).filter((g) => g.round === t.current_round);
  if (games.some((g) => g.status === 'pending' || g.status === 'playing')) return;
  if (t.format === 'knockout') {
    const winners = games.sort((a, b) => a.slot - b.slot).map((g) => g.winner);
    if (winners.length <= 1) return finishTournament(q, t, winners[0] ?? null, now);
    const pairs: [string | null, string | null][] = [];
    for (let i = 0; i < winners.length; i += 2) pairs.push([winners[i], winners[i + 1] ?? null]);
    return createRound(ctx, q, t, t.current_round + 1, pairs, now);
  }
  const players = await playersOf(q, id);
  const order = players.map((p) => p.external_user_id);
  const total = totalRounds({ ...t, status: 'running' }, players.length)!;
  if (t.current_round >= total) {
    const top = standings(t, players)[0];
    return finishTournament(q, t, top?.external_user_id ?? null, now);
  }
  return createRound(ctx, q, t, t.current_round + 1, leagueRound(order, t.current_round + 1), now);
}

async function replaysOf(q: Db, match: TurnMatchRow): Promise<number> {
  let n = 0;
  let parent = match.rematch_of;
  while (parent && n < 10) {
    n++;
    const row = await q.selectFrom('sagegames_matches').select('rematch_of').where('id', '=', parent).executeTakeFirst();
    parent = (row?.rematch_of as string | null | undefined) ?? null;
  }
  return n;
}

/** The hook Play a friend calls when a tournament game ends: score it and move the tournament on. */
export function tournamentHook(ctx: AppContext): TurnFinishedHook {
  return async (q, match, winnerUserId, now) => {
    if (!match.tournament_id) return;
    const game = (await q.selectFrom('sagegames_tournament_games').selectAll().where('match_id', '=', match.id).executeTakeFirst()) as GameRow | undefined;
    if (!game || game.status !== 'playing' || !game.player_a || !game.player_b) return;
    const t = (await q.selectFrom('sagegames_tournaments').selectAll().where('id', '=', match.tournament_id).executeTakeFirst()) as TournamentRow | undefined;
    if (!t || t.status !== 'running') return;

    let winner = winnerUserId;
    if (!winner && t.format === 'knockout') {
      if ((await replaysOf(q, match)) < KNOCKOUT_REPLAYS) {
        // A drawn knockout game is played again, the other player moving first.
        const players = await q.selectFrom('sagegames_match_players').select(['external_user_id', 'display_name']).where('match_id', '=', match.id).orderBy('joined_at').execute();
        const replay = await createTurnMatch(
          ctx,
          hostOf(t),
          {
            gameId: t.game_id,
            config: t.resolved_config,
            contextId: t.context_id ?? undefined,
            players: [...players].reverse().map((p) => ({ externalUserId: p.external_user_id, displayName: p.display_name ?? undefined })),
            allowSpectators: true,
          },
          { tournamentId: t.id, rematchOf: match.id },
          q
        );
        // The replay gets a full round's time of its own, or it could end on time before anyone moved.
        await q
          .updateTable('sagegames_tournament_games')
          .set({ match_id: replay.id, due_at: new Date(now.getTime() + t.round_hours * 3_600_000) })
          .where('id', '=', game.id)
          .execute();
        return;
      }
      const seeds = await q
        .selectFrom('sagegames_tournament_players')
        .select(['external_user_id', 'seed_no'])
        .where('tournament_id', '=', t.id)
        .where('external_user_id', 'in', [game.player_a, game.player_b])
        .execute();
      winner = [...seeds].sort((a, b) => a.seed_no - b.seed_no)[0]?.external_user_id ?? game.player_a;
    }

    await q.updateTable('sagegames_tournament_games').set({ status: 'finished', winner, finished_at: now }).where('id', '=', game.id).execute();
    for (const id of [game.player_a, game.player_b]) {
      const outcome = winner === null ? 'draw' : winner === id ? 'win' : 'loss';
      const p = (await q
        .selectFrom('sagegames_tournament_players')
        .selectAll()
        .where('tournament_id', '=', t.id)
        .where('external_user_id', '=', id)
        .executeTakeFirst()) as PlayerRow | undefined;
      if (!p) continue;
      await q
        .updateTable('sagegames_tournament_players')
        .set({
          points: p.points + POINTS[outcome],
          wins: p.wins + (outcome === 'win' ? 1 : 0),
          draws: p.draws + (outcome === 'draw' ? 1 : 0),
          losses: p.losses + (outcome === 'loss' ? 1 : 0),
          eliminated_round: t.format === 'knockout' && outcome === 'loss' ? game.round : p.eliminated_round,
        })
        .where('tournament_id', '=', t.id)
        .where('external_user_id', '=', id)
        .execute();
    }
    await advanceIfRoundDone(ctx, q, t.id, now);
  };
}

/**
 * The tournament clock: starts tournaments whose start time has come (or cancels them with too
 * few players) and ends games still going at their round's deadline. Safe to run on every instance.
 * Returns the matches it ended, so live screens can be told.
 */
export async function runTournamentClock(ctx: AppContext, now: Date, onFinished: TurnFinishedHook): Promise<{ started: number; ended: string[] }> {
  let started = 0;
  const due = await ctx.db
    .selectFrom('sagegames_tournaments')
    .select(['id', 'tenant_id'])
    .where('status', '=', 'open')
    .where('starts_at', '<=', now)
    .limit(50)
    .execute();
  // Each tournament and each game is handled on its own, so one bad row never holds up the rest.
  for (const d of due) {
    try {
      const didStart = await ctx.db.transaction().execute(async (q) => {
        const t = await loadTournament(q, d.tenant_id, d.id, true);
        if (t.status !== 'open') return false;
        const count = (await playersOf(q, t.id)).length;
        if (count < MIN_TOURNAMENT_PLAYERS) {
          await cancelLocked(q, t.id, now);
          return false;
        }
        await startLocked(ctx, q, t, now);
        return true;
      });
      if (didStart) started++;
    } catch (err) {
      ctx.logger.error('tournament could not start', { err, tournamentId: d.id });
      // A refusal (the game was turned off, or its options no longer allowed) won't fix itself:
      // cancel, so it isn't retried on every tick. Anything else is tried again next tick.
      if (err instanceof HttpError) {
        await ctx.db
          .transaction()
          .execute((q) => cancelLocked(q, d.id, now))
          .catch((e) => ctx.logger.error('tournament could not be cancelled', { err: e, tournamentId: d.id }));
      }
    }
  }

  const ended: string[] = [];
  // Only games of running tournaments whose match is still going: stale rows can't crowd out real ones.
  const overdue = await ctx.db
    .selectFrom('sagegames_tournament_games as g')
    .innerJoin('sagegames_tournaments as t', 't.id', 'g.tournament_id')
    .innerJoin('sagegames_matches as m', 'm.id', 'g.match_id')
    .select(['g.match_id'])
    .where('g.status', '=', 'playing')
    .where('g.due_at', '<=', now)
    .where('t.status', '=', 'running')
    .where('m.status', '=', 'in_progress')
    .orderBy('g.due_at')
    .limit(200)
    .execute();
  for (const g of overdue) {
    if (!g.match_id) continue;
    try {
      const done = await ctx.db.transaction().execute((q) => endTurnGameOnTime(q, g.match_id!, now, onFinished));
      if (done) ended.push(g.match_id);
    } catch (err) {
      ctx.logger.error('tournament game could not be ended on time', { err, matchId: g.match_id });
    }
  }
  return { started, ended };
}

/** A player's seat in their current tournament game. */
export async function tournamentSeat(ctx: AppContext, host: HostAuth, id: string, externalUserId: string): Promise<MatchPlayerToken> {
  await loadHostTournament(ctx.db, host, id);
  const game = await ctx.db
    .selectFrom('sagegames_tournament_games')
    .select(['match_id'])
    .where('tournament_id', '=', id)
    .where('status', '=', 'playing')
    .where((eb) => eb.or([eb('player_a', '=', externalUserId), eb('player_b', '=', externalUserId)]))
    .executeTakeFirst();
  if (!game?.match_id) throw new HttpError(404, 'This player has no game to play right now', 'no_tournament_game');
  return mintPlayerToken(ctx, host, game.match_id, externalUserId);
}

/** For a player in a tournament game: the whole tournament. */
export async function sessionTournament(ctx: AppContext, s: SessionRow): Promise<TournamentView> {
  if (!s.match_id) throw new HttpError(404, 'This game is not part of a tournament', 'no_tournament');
  const match = await ctx.db.selectFrom('sagegames_matches').select(['tournament_id']).where('id', '=', s.match_id).executeTakeFirst();
  const id = match?.tournament_id as string | null | undefined;
  if (!id) throw new HttpError(404, 'This game is not part of a tournament', 'no_tournament');
  return tournamentView(ctx.db, await loadTournament(ctx.db, s.tenant_id, id));
}

/** Two-person games that can be played as a tournament. */
export function canHostTournament(gameId: string): boolean {
  return !!rulesFor(gameId)?.versus;
}

/** Run the tournament clock every minute. `changed` tells live screens about games it ended. */
export function startTournamentClock(ctx: AppContext, onFinished: TurnFinishedHook, changed: (matchId: string) => Promise<void>, everyMs = 60_000): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { ended } = await runTournamentClock(ctx, ctx.now(), onFinished);
      for (const matchId of ended) await changed(matchId).catch(() => undefined);
    } catch (err) {
      ctx.logger.error('tournament clock failed', { err });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
