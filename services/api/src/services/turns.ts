/**
 * Play a friend: two people on one shared game, live or one move at a time over hours or days.
 *
 * Every move is stored (sagegames_match_moves), so the game is rebuilt from the seed and the moves
 * whenever it is needed and survives restarts and multiple instances. The seat whose turn it is
 * holds the lock on the match row while its move is checked and stored.
 */
import crypto from 'crypto';
import {
  versusForfeit,
  versusInit,
  versusMove,
  versusReplay,
  versusResult,
  versusScore,
  versusView,
  versusWatchView,
  VersusMatch,
  VersusMove,
} from '@sagegames/engine';
import { AnyGameRules, MatchStanding, MatchPlayerToken, Seat, TurnMatchView } from '@sagegames/types';
import { generateSessionToken, randomId } from '../auth/keys';
import { rulesFor } from '../catalog';
import { Db, forUpdate, json } from '../db/db';
import { SessionRow } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { HttpError } from '../http/errors';
import { enqueueWebhook } from '../webhooks/outbox';
import { matchAborted, matchCreated, matchTurn } from './matchEvents';
import { addSeat, loadMatch, loadPlayers, MatchPlayerRow, MatchRow, PlayerInput } from './matches';
import { saveProfiles } from './profiles';
import { recordResult, resolveGame } from './sessions';

/** Seats of a turn game stay valid this long: long enough for a game played a move a day. */
const SEAT_DAYS = 30;
export const MIN_TURN_TIMEOUT_SEC = 60;
export const MAX_TURN_TIMEOUT_SEC = 7 * 24 * 3600;

export interface TurnMatchRow extends MatchRow {
  kind: 'race' | 'turns';
  turn_timeout_sec: number | null;
  rematch_of: string | null;
  tournament_id: string | null;
  winner_session_id: string | null;
  allow_spectators: boolean;
  turn_due_at: Date | null;
  turn_reminded: boolean;
}

export interface CreateTurnMatchInput {
  gameId: string;
  players: PlayerInput[];
  contextId?: string;
  config?: Record<string, unknown>;
  turnTimeoutSec?: number;
  allowSpectators?: boolean;
}

interface StoredMove {
  seq: number;
  seat: number;
  session_id: string;
  action: unknown;
  played_at: Date;
}

/** A loaded turn game: its rows, the rebuilt position and the time of the last move. */
export interface TurnGame {
  match: TurnMatchRow;
  rules: AnyGameRules;
  /** In seat order. */
  players: MatchPlayerRow[];
  game: VersusMatch;
  seq: number;
  lastMoveAt: Date | null;
}

/** Resignations and timeouts are stored as moves too, so the history is complete. */
const FORFEITS = ['$resign', '$timeout'] as const;

function rulesWithVersus(gameId: string): AnyGameRules {
  const rules = rulesFor(gameId);
  if (!rules?.versus) throw new HttpError(400, 'This game is not a two-person game, so it can only be played solo or as a race', 'not_a_turn_game');
  return rules;
}

/** When a turn that starts now runs out, if turns are timed. */
const dueAfter = (timeoutSec: number | null, now: Date) => (timeoutSec ? new Date(now.getTime() + timeoutSec * 1000) : null);

/** Create a Play a friend game. Players are seated in the order given: the first moves first. */
export async function createTurnMatch(
  ctx: AppContext,
  host: HostAuth,
  input: CreateTurnMatchInput,
  extra: { rematchOf?: string; requestedBy?: string; tournamentId?: string } = {},
  q: Db = ctx.db
): Promise<TurnMatchRow> {
  if (input.players.length !== 2) throw new HttpError(400, 'Play a friend needs exactly two players', 'two_players_needed');
  if (input.players[0].externalUserId === input.players[1].externalUserId) {
    throw new HttpError(400, 'Each player can only be listed once', 'duplicate_player');
  }
  // Inside a caller's transaction, look the game up on the same connection.
  const scoped: AppContext = q === ctx.db ? ctx : { ...ctx, db: q };
  const { gameId, rules: plain } = await resolveGame(scoped, host, input.gameId, input.config);
  const rules = rulesWithVersus(plain.gameId);
  const merged = { ...(input.config ?? {}), ...(rules.versus!.config ?? {}) };
  const { resolved } = await resolveGame(scoped, host, gameId, merged);

  const now = ctx.now();
  const match = {
    id: randomId('match', 10),
    tenant_id: host.tenantId,
    is_test: host.isTest,
    context_id: input.contextId ?? null,
    game_id: gameId,
    seed: crypto.randomBytes(16).toString('hex'),
    rules_version: rules.rulesVersion,
    resolved_config: resolved as Record<string, unknown>,
  };
  const expiresAt = new Date(now.getTime() + SEAT_DAYS * 86_400_000);
  const turnTimeoutSec = input.turnTimeoutSec ?? null;
  const deadline = dueAfter(turnTimeoutSec, now);
  const write = async (t: Db) => {
    await t
      .insertInto('sagegames_matches')
      .values({
        ...match,
        resolved_config: json(match.resolved_config),
        min_players: 2,
        max_players: 2,
        allow_join: false,
        lobby_expires_at: now,
        status: 'in_progress',
        started_at: now,
        created_at: now,
        kind: 'turns',
        turn_timeout_sec: turnTimeoutSec,
        turn_due_at: deadline,
        rematch_of: extra.rematchOf ?? null,
        tournament_id: extra.tournamentId ?? null,
        allow_spectators: !!input.allowSpectators,
      })
      .execute();
    // joined_at keeps the seat order (seat 1 a millisecond after seat 0).
    for (const [i, player] of input.players.entries()) await addSeat(t, match, player, expiresAt, now, new Date(now.getTime() + i));
    const event = { ...match, kind: 'turns' as const, rematch_of: extra.rematchOf ?? null, tournament_id: extra.tournamentId ?? null };
    if (extra.rematchOf) await matchCreated(t, event, { requestedBy: extra.requestedBy ?? null, turnTimeoutSec }, now);
    await matchTurn(t, event, { seat: versusInit(rules, match.seed, match.resolved_config).turn, seq: 0, deadline }, now);
  };
  // Rematches and tournament games repeat names stored earlier, which may be out of date by now.
  if (!extra.rematchOf && !extra.tournamentId) await saveProfiles(q, host, input.players, now);
  if (q === ctx.db) await ctx.db.transaction().execute(write);
  else await write(q);
  return (await loadMatch(q, host.tenantId, match.id)) as TurnMatchRow;
}

/** The stored moves no longer replay under the game's current rules (the rules changed since it began). */
export function rulesChangedError(): HttpError {
  return new HttpError(409, 'This game was started on an older version of its rules and has been ended', 'rules_changed');
}

/** Rebuild a turn game from its stored moves. Throws rules_changed if they no longer replay. */
export async function loadTurnGame(q: Db, match: TurnMatchRow): Promise<TurnGame> {
  if (match.kind !== 'turns') throw new HttpError(409, 'This is a race match, not a turn game', 'not_a_turn_game');
  const rules = rulesWithVersus(match.game_id);
  const players = await loadPlayers(q, match.id);
  const rows = (await q
    .selectFrom('sagegames_match_moves')
    .select(['seq', 'seat', 'session_id', 'action', 'played_at'])
    .where('match_id', '=', match.id)
    .orderBy('seq')
    .execute()) as StoredMove[];
  const moves: VersusMove[] = [];
  let forfeit: { seat: Seat; ending: 'resigned' | 'timeout' } | null = null;
  for (const row of rows) {
    const action = row.action as [string, unknown?];
    if ((FORFEITS as readonly string[]).includes(action[0])) forfeit = { seat: row.seat as Seat, ending: action[0] === '$resign' ? 'resigned' : 'timeout' };
    else moves.push({ seat: row.seat as Seat, action: action as [string, unknown] });
  }
  let game: VersusMatch;
  try {
    game = versusReplay(rules, match.seed, match.resolved_config, moves);
  } catch {
    throw rulesChangedError();
  }
  if (forfeit) game = versusForfeit(game, forfeit.seat, forfeit.ending);
  return { match, rules, players, game, seq: rows.length, lastMoveAt: rows.length ? rows[rows.length - 1].played_at : null };
}

export function turnDeadline(t: TurnGame): Date | null {
  if (!t.match.turn_timeout_sec || t.game.winner !== null || t.match.status !== 'in_progress') return null;
  const since = t.lastMoveAt ?? t.match.started_at ?? t.match.created_at;
  return new Date(since.getTime() + t.match.turn_timeout_sec * 1000);
}

/** The game as `seat` sees it, or as a watcher or the host sees it when `seat` is null. */
export function turnView(t: TurnGame, seat: Seat | null, rematch: string | null = null): TurnMatchView {
  const over = t.game.winner !== null;
  const deadline = turnDeadline(t);
  return {
    matchId: t.match.id,
    gameId: t.match.game_id,
    kind: 'turns',
    status: t.match.status,
    contextId: t.match.context_id,
    rulesVersion: t.match.rules_version,
    config: t.match.resolved_config,
    players: t.players.map((p, i) => ({ seat: i as Seat, playerId: p.session_id, externalUserId: p.external_user_id, displayName: p.display_name, avatarUrl: p.avatar_url ?? null })),
    seat,
    turn: over ? null : t.game.turn,
    yourTurn: !over && seat !== null && t.game.turn === seat,
    seq: t.seq,
    state: seat === null ? versusWatchView(t.rules, t.game) : versusView(t.rules, t.game, seat),
    winner: t.game.winner,
    ending: over ? t.game.ending ?? 'played' : null,
    turnTimeoutSec: t.match.turn_timeout_sec,
    turnDeadline: deadline ? deadline.toISOString() : null,
    lastMoveAt: t.lastMoveAt ? t.lastMoveAt.toISOString() : null,
    allowSpectators: !!t.match.allow_spectators,
    rematchOf: t.match.rematch_of,
    rematch,
    tournamentId: t.match.tournament_id,
  };
}

export async function findRematch(q: Db, matchId: string): Promise<string | null> {
  const row = await q.selectFrom('sagegames_matches').select('id').where('rematch_of', '=', matchId).executeTakeFirst();
  return row?.id ?? null;
}

function seatOf(t: TurnGame, sessionId: string): Seat {
  const i = t.players.findIndex((p) => p.session_id === sessionId);
  if (i < 0) throw new HttpError(403, 'You are not a player in this game', 'not_a_player');
  return i as Seat;
}

/**
 * An answer to give once the transaction has committed. Throwing inside the transaction would roll
 * back what was settled on the way (a timeout, an outdated game ended), so it is returned instead.
 */
class AfterCommit {
  constructor(
    readonly error: HttpError,
    /** The game was ended by this call. */
    readonly ended = false
  ) {}
}

async function turnTransaction<T>(ctx: AppContext, fn: (q: Db) => Promise<T | AfterCommit>): Promise<T> {
  const out = await ctx.db.transaction().execute(fn);
  if (out instanceof AfterCommit) throw out.error;
  return out;
}

/**
 * Load and lock a turn game for a change. A game in progress whose moves no longer replay under
 * the current rules is ended here (aborted; a tournament scores it as a draw) and answered with
 * rules_changed, so it can't stay stuck. Pass `abort: false` to only answer.
 */
async function lockTurnGame(q: Db, matchId: string, now: Date, onFinished?: TurnFinishedHook, abort = true): Promise<TurnGame | AfterCommit> {
  const match = (await forUpdate(q, q.selectFrom('sagegames_matches').selectAll().where('id', '=', matchId)).executeTakeFirst()) as TurnMatchRow | undefined;
  if (!match) throw new HttpError(404, 'Match not found', 'match_not_found');
  try {
    return await loadTurnGame(q, match);
  } catch (err) {
    if (!(err instanceof HttpError) || err.code !== 'rules_changed') throw err;
    if (!abort || match.status !== 'in_progress') return new AfterCommit(err);
    await q.updateTable('sagegames_matches').set({ status: 'aborted', finished_at: now, turn_due_at: null }).where('id', '=', match.id).execute();
    await matchAborted(q, match, 'rules_changed', now);
    await onFinished?.(q, { ...match, status: 'aborted' }, null, now);
    return new AfterCommit(err, true);
  }
}

async function storeMove(q: Db, t: TurnGame, seat: Seat, action: unknown, now: Date) {
  await q
    .insertInto('sagegames_match_moves')
    .values({ match_id: t.match.id, seq: t.seq, seat, session_id: t.players[seat].session_id, action: json(action), played_at: now })
    .execute();
}

/**
 * The game ended: store both players' results (ranked: the server held the whole game), the
 * standings, the winner, and queue match.finished. Tournaments move on from here.
 */
async function finishTurnGame(q: Db, t: TurnGame, game: VersusMatch, moves: number, now: Date, onFinished?: TurnFinishedHook): Promise<void> {
  const started = t.match.started_at ?? t.match.created_at;
  const durationMs = Math.max(0, now.getTime() - started.getTime());
  const standings: MatchStanding[] = [];
  for (const [i, p] of t.players.entries()) {
    const seat = i as Seat;
    const won = game.winner === seat;
    const rank = game.winner === 'draw' ? 1 : won ? 1 : 2;
    const score = versusScore(t.rules, game, seat);
    const outcome = game.winner === 'draw' ? 'draw' : won ? 'win' : 'loss';
    const session = (await forUpdate(q, q.selectFrom('sagegames_game_sessions').selectAll().where('id', '=', p.session_id)).executeTakeFirst()) as SessionRow | undefined;
    if (session && session.status !== 'completed') {
      const base = versusResult(t.rules, game, seat) as Record<string, unknown>;
      const result = { ...base, outcome, vs: t.players[1 - seat].external_user_id, ending: game.ending ?? 'played', seat };
      const log = { v: 1, kind: 'turns', matchId: t.match.id, moves };
      await recordResult(q, session, log, { status: 'verified', score, durationMs, result, flags: [], rejectCode: null, endedBy: game.ending === 'resigned' ? 'quit' : game.ending === 'timeout' ? 'timeout' : 'completed' }, now);
    }
    await q
      .updateTable('sagegames_match_players')
      .set({ status: 'finished', rank, score })
      .where('match_id', '=', t.match.id)
      .where('session_id', '=', p.session_id)
      .execute();
    standings.push({
      rank,
      playerId: p.session_id,
      externalUserId: p.external_user_id,
      displayName: p.display_name,
      avatarUrl: p.avatar_url ?? null,
      status: 'finished',
      score,
      progress: 1,
      completed: game.ending === undefined,
      finishedMs: durationMs,
    });
  }
  standings.sort((a, b) => a.rank - b.rank);
  const winner = game.winner === 'draw' || game.winner === null ? null : t.players[game.winner].session_id;
  await q
    .updateTable('sagegames_matches')
    .set({ status: 'finished', finished_at: now, standings: json(standings), winner_session_id: winner, turn_due_at: null })
    .where('id', '=', t.match.id)
    .execute();
  if (!t.match.is_test) {
    await enqueueWebhook(
      q,
      t.match.tenant_id,
      'match.finished',
      {
        matchId: t.match.id,
        kind: 'turns',
        gameId: t.match.game_id,
        contextId: t.match.context_id,
        standings,
        winner: game.winner === 'draw' ? 'draw' : winner,
        ending: game.ending ?? 'played',
        tournamentId: t.match.tournament_id,
        finishedAt: now.toISOString(),
      },
      now
    );
  }
  await onFinished?.(q, t.match, game.winner === 'draw' ? null : game.winner === null ? null : t.players[game.winner].external_user_id, now);
}

/** Called inside the transaction when a turn game ends (tournaments use it to move on). */
export type TurnFinishedHook = (q: Db, match: TurnMatchRow, winnerUserId: string | null, now: Date) => Promise<void>;

/** If the player to move ran out of time, they lose. Returns the settled game. */
async function settleTimeout(q: Db, t: TurnGame, now: Date, onFinished?: TurnFinishedHook): Promise<TurnGame> {
  const deadline = turnDeadline(t);
  if (!deadline || deadline.getTime() > now.getTime()) return t;
  const seat = t.game.turn;
  await storeMove(q, t, seat, ['$timeout'], now);
  const game = versusForfeit(t.game, seat, 'timeout');
  await finishTurnGame(q, t, game, t.seq + 1, now, onFinished);
  return { ...t, game, seq: t.seq + 1, lastMoveAt: now, match: { ...t.match, status: 'finished' } };
}

/**
 * Remind players whose time to move is running out, once per turn, for apps that asked for it.
 * Turns shorter than the reminder get none: the match.turn event only just went out.
 */
export async function sendTurnReminders(ctx: AppContext, now: Date): Promise<number> {
  const apps = await ctx.db
    .selectFrom('sagegames_tenants')
    .select(['id', 'turn_reminder_min', 'webhook_events'])
    .where('turn_reminder_min', 'is not', null)
    .where('webhook_url', 'is not', null)
    .execute();
  let sent = 0;
  for (const app of apps) {
    if (!app.webhook_events?.includes('match.turn')) continue;
    const seconds = app.turn_reminder_min! * 60;
    const due = await ctx.db
      .selectFrom('sagegames_matches')
      .select('id')
      .where('tenant_id', '=', app.id)
      .where('turn_due_at', '>', now)
      .where('turn_due_at', '<=', new Date(now.getTime() + seconds * 1000))
      .where('turn_reminded', '=', false)
      .where('turn_timeout_sec', '>', seconds)
      .where('status', '=', 'in_progress')
      .where('is_test', '=', false)
      .orderBy('turn_due_at')
      .limit(200)
      .execute();
    for (const { id } of due) {
      try {
        if (await ctx.db.transaction().execute((q) => remindTurn(q, id, now))) sent++;
      } catch (err) {
        ctx.logger.error('turn reminder failed', { component: 'matches', err, matchId: id });
      }
    }
  }
  return sent;
}

async function remindTurn(q: Db, matchId: string, now: Date): Promise<boolean> {
  const t = await lockTurnGame(q, matchId, now, undefined, false);
  // Moved on, ended or reminded by another instance since the list was read.
  if (t instanceof AfterCommit || t.match.turn_reminded || t.match.status !== 'in_progress' || t.game.winner !== null) return false;
  const deadline = turnDeadline(t);
  if (!deadline || deadline <= now || deadline.getTime() !== t.match.turn_due_at?.getTime()) return false;
  await q.updateTable('sagegames_matches').set({ turn_reminded: true }).where('id', '=', matchId).execute();
  await matchTurn(q, t.match, { seat: t.game.turn, seq: t.seq, deadline, reminder: true }, now);
  return true;
}

export interface TurnOptions {
  onFinished?: TurnFinishedHook;
}

/**
 * End a game that ran past a deadline set outside the game (a tournament round): the player to
 * move loses on time. Inside the caller's transaction; does nothing to a finished game.
 */
export async function endTurnGameOnTime(q: Db, matchId: string, now: Date, onFinished?: TurnFinishedHook): Promise<boolean> {
  const t = await lockTurnGame(q, matchId, now, onFinished);
  if (t instanceof AfterCommit) return t.ended;
  if (t.match.status !== 'in_progress' || t.game.winner !== null) return false;
  const seat = t.game.turn;
  await storeMove(q, t, seat, ['$timeout'], now);
  await finishTurnGame(q, t, versusForfeit(t.game, seat, 'timeout'), t.seq + 1, now, onFinished);
  return true;
}

/** Read a turn game as a seat, settling a timeout first. */
export async function readTurnGame(ctx: AppContext, matchId: string, seat: { sessionId: string } | null, opts: TurnOptions = {}): Promise<TurnMatchView> {
  return turnTransaction(ctx, async (q) => {
    const now = ctx.now();
    const locked = await lockTurnGame(q, matchId, now, opts.onFinished);
    if (locked instanceof AfterCommit) return locked;
    // Check the seat before settling anything, so a refusal never undoes a stored timeout.
    const mySeat = seat ? seatOf(locked, seat.sessionId) : null;
    const t = locked.match.status === 'in_progress' ? await settleTimeout(q, locked, now, opts.onFinished) : locked;
    return turnView(t, mySeat, await findRematch(q, matchId));
  });
}

/** Play one move for the seat holding `sessionId`. */
export async function playTurn(
  ctx: AppContext,
  sessionId: string,
  matchId: string,
  input: { seq: number; action: [string, unknown?] },
  opts: TurnOptions = {}
): Promise<TurnMatchView> {
  return turnTransaction(ctx, async (q) => {
    const now = ctx.now();
    const locked = await lockTurnGame(q, matchId, now, opts.onFinished);
    if (locked instanceof AfterCommit) return locked;
    const seat = seatOf(locked, sessionId);
    const t = locked.match.status === 'in_progress' ? await settleTimeout(q, locked, now, opts.onFinished) : locked;
    if (t.game.winner !== null || t.match.status !== 'in_progress') {
      // Answered after the commit, so a timeout settled just now is kept.
      return new AfterCommit(new HttpError(409, t.game.ending === 'timeout' ? 'The game ended: time ran out for a move' : 'The game is over', 'game_over'));
    }
    if (input.seq !== t.seq) throw new HttpError(409, 'The game has moved on; fetch it again', 'stale_seq');
    if (t.game.turn !== seat) throw new HttpError(409, "It's not your turn", 'not_your_turn');
    const next = versusMove(t.rules, t.game, { seat, action: [input.action[0], input.action[1]] });
    if (!next) throw new HttpError(422, "That move isn't allowed", 'illegal_move');
    await storeMove(q, t, seat, input.action, now);
    const after: TurnGame = { ...t, game: next, seq: t.seq + 1, lastMoveAt: now };
    if (next.winner !== null) {
      await finishTurnGame(q, after, next, after.seq, now, opts.onFinished);
      after.match = { ...after.match, status: 'finished' };
    } else {
      const deadline = turnDeadline(after);
      if (deadline) await q.updateTable('sagegames_matches').set({ turn_due_at: deadline, turn_reminded: false }).where('id', '=', matchId).execute();
      // Not when the same player goes again (a capture run, an extra turn).
      if (next.turn !== seat) await matchTurn(q, after.match, { seat: next.turn, seq: after.seq, deadline }, now);
    }
    return turnView(after, seat);
  });
}

/** The seat gives up: the other player wins. */
export async function resignTurn(ctx: AppContext, sessionId: string, matchId: string, opts: TurnOptions = {}): Promise<TurnMatchView> {
  return turnTransaction(ctx, async (q) => {
    const now = ctx.now();
    const locked = await lockTurnGame(q, matchId, now, opts.onFinished);
    if (locked instanceof AfterCommit) return locked;
    const seat = seatOf(locked, sessionId);
    // A player whose time already ran out has lost: settle that before any resignation.
    const t = locked.match.status === 'in_progress' ? await settleTimeout(q, locked, now, opts.onFinished) : locked;
    if (t.game.winner !== null || t.match.status !== 'in_progress') {
      return new AfterCommit(new HttpError(409, t.game.ending === 'timeout' ? 'The game ended: time ran out for a move' : 'The game is over', 'game_over'));
    }
    await storeMove(q, t, seat, ['$resign'], now);
    const game = versusForfeit(t.game, seat, 'resigned');
    const after: TurnGame = { ...t, game, seq: t.seq + 1, lastMoveAt: now };
    await finishTurnGame(q, after, game, after.seq, now, opts.onFinished);
    after.match = { ...after.match, status: 'finished' };
    return turnView(after, seat);
  });
}

/**
 * Play the same friend again. The first player to ask creates the rematch (same game and config,
 * the other player moves first); both get their own seat token from this call.
 */
export async function rematchTurn(ctx: AppContext, session: SessionRow, matchId: string): Promise<MatchPlayerToken & { created: boolean }> {
  const { rematchId, created } = await turnTransaction(ctx, async (q) => {
    // No tournament hook here, so leave ending an outdated game to the calls that have one.
    const t = await lockTurnGame(q, matchId, ctx.now(), undefined, false);
    if (t instanceof AfterCommit) return t;
    seatOf(t, session.id);
    if (t.match.status !== 'finished') throw new HttpError(409, 'Finish this game first', 'game_not_over');
    if (t.match.tournament_id) throw new HttpError(409, 'Tournament games have no rematch', 'tournament_game');
    const existing = await findRematch(q, matchId);
    if (existing) return { rematchId: existing, created: false };
    const host: HostAuth = { tenantId: t.match.tenant_id, isTest: t.match.is_test, keyId: null };
    const [a, b] = t.players;
    const made = await createTurnMatch(
      ctx,
      host,
      {
        gameId: t.match.game_id,
        players: [
          { externalUserId: b.external_user_id, displayName: b.display_name ?? undefined },
          { externalUserId: a.external_user_id, displayName: a.display_name ?? undefined },
        ],
        contextId: t.match.context_id ?? undefined,
        config: stripVersusConfig(t.rules, t.match.resolved_config),
        turnTimeoutSec: t.match.turn_timeout_sec ?? undefined,
        allowSpectators: !!t.match.allow_spectators,
      },
      { rematchOf: matchId, requestedBy: session.external_user_id },
      q
    );
    return { rematchId: made.id, created: true };
  });
  const player = (await ctx.db
    .selectFrom('sagegames_match_players')
    .selectAll()
    .where('match_id', '=', rematchId)
    .where('external_user_id', '=', session.external_user_id)
    .executeTakeFirst()) as MatchPlayerRow | undefined;
  if (!player) throw new HttpError(404, 'You are not in the rematch', 'not_a_player');
  const { token, hash } = generateSessionToken();
  await ctx.db.updateTable('sagegames_game_sessions').set({ session_token_hash: hash }).where('id', '=', player.session_id).execute();
  return { matchId: rematchId, playerId: player.session_id, playerToken: token, created };
}

/** The resolved config is passed back through the option checks, which only know the game's own keys. */
function stripVersusConfig(rules: AnyGameRules, config: Record<string, unknown>): Record<string, unknown> {
  const keys = new Set((rules.options ?? []).map((o) => o.key));
  return Object.fromEntries(Object.entries(config).filter(([k]) => keys.has(k)));
}

/** New turn game for both players at the start (used by tests and tournaments). */
export function freshVersus(rules: AnyGameRules, seed: string, config: unknown): VersusMatch {
  return versusInit(rules, seed, config);
}

// ---- Watching

const WATCH_HOURS = 24;

function watchSignature(secret: string, matchId: string, exp: number): string {
  return crypto.createHmac('sha256', secret).update(`watch:${matchId}:${exp}`).digest('base64url');
}

/** A token that lets anyone holding it watch one turn game (and send reactions) for a day. */
export async function issueWatchToken(ctx: AppContext, host: HostAuth, matchId: string): Promise<{ matchId: string; watchToken: string; expiresAt: string }> {
  const match = (await loadMatch(ctx.db, host.tenantId, matchId)) as TurnMatchRow | null;
  // A test key can't reach a live game, nor a live key a test game.
  if (!match || match.is_test !== host.isTest) throw new HttpError(404, 'Match not found', 'match_not_found');
  if (match.kind !== 'turns') throw new HttpError(409, 'Only Play a friend games can be watched', 'not_a_turn_game');
  if (!match.allow_spectators) throw new HttpError(409, 'This game was created without allowSpectators', 'spectators_not_allowed');
  const exp = Math.floor(ctx.now().getTime() / 1000) + WATCH_HOURS * 3600;
  return {
    matchId,
    watchToken: `w.${matchId}.${exp}.${watchSignature(ctx.config.authJwtSecret, matchId, exp)}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

/** The match a watch token is for, or null if it is not a valid, unexpired watch token. */
export function verifyWatchToken(ctx: AppContext, token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'w') return null;
  const [, matchId, expRaw, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp * 1000 <= ctx.now().getTime()) return null;
  const expected = Buffer.from(watchSignature(ctx.config.authJwtSecret, matchId, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? matchId : null;
}
