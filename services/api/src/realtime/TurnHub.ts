import { REACTIONS, ServerMessage, TurnMatchView } from '@sagegames/types';
import { AppContext } from '../http/context';
import { HttpError } from '../http/errors';
import { findRematch, loadTurnGame, playTurn, readTurnGame, resignTurn, turnDeadline, TurnMatchRow, TurnOptions, turnView } from '../services/turns';
import { loadMatch } from '../services/matches';
import { MatchBus, RoomSocket } from './MatchRoom';
import { Seat } from '@sagegames/types';

/** One reaction every this many milliseconds per connection. */
export const REACTION_GAP_MS = 2000;

export interface TurnConnection {
  socket: RoomSocket;
  /** Null for a watcher. */
  seat: { sessionId: string; seat: Seat; name: string | null; userId: string } | null;
  lastReactionAt: number;
}

/**
 * Live updates for Play a friend games. The game itself lives in the database (every move is
 * stored), so any instance can take a move; the bus tells every instance that a game changed and
 * each one sends its own sockets the game as their seat sees it.
 */
export class TurnHub {
  private readonly conns = new Map<string, Set<TurnConnection>>();
  private readonly unsubscribe = new Map<string, () => void>();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly ctx: AppContext,
    private readonly bus: MatchBus,
    private readonly options: TurnOptions = {}
  ) {}

  async attach(matchId: string, conn: TurnConnection): Promise<void> {
    let set = this.conns.get(matchId);
    if (!set) {
      set = new Set();
      this.conns.set(matchId, set);
      this.unsubscribe.set(
        matchId,
        this.bus.subscribe(matchId, (message) => void this.deliver(matchId, message))
      );
    }
    set.add(conn);
    const view = await readTurnGame(this.ctx, matchId, conn.seat ? { sessionId: conn.seat.sessionId } : null, this.options);
    conn.socket.send({ type: 'turn', match: view });
    this.armTimer(matchId, view);
    this.publishWatchers(matchId);
  }

  detach(matchId: string, conn: TurnConnection): void {
    const set = this.conns.get(matchId);
    if (!set) return;
    set.delete(conn);
    if (set.size === 0) {
      this.conns.delete(matchId);
      this.unsubscribe.get(matchId)?.();
      this.unsubscribe.delete(matchId);
      clearTimeout(this.timers.get(matchId));
      this.timers.delete(matchId);
    } else {
      this.publishWatchers(matchId);
    }
  }

  /** Something changed (a move over HTTP or a socket): every instance refreshes its sockets. */
  async changed(matchId: string): Promise<void> {
    const match = (await loadMatch(this.ctx.db, null, matchId)) as TurnMatchRow | null;
    if (!match) return;
    const game = await loadTurnGame(this.ctx.db, match);
    this.bus.publish(matchId, { type: 'turn', match: turnView(game, null, await findRematch(this.ctx.db, matchId)) });
  }

  async handle(matchId: string, conn: TurnConnection, msg: { type: string; [k: string]: unknown }): Promise<void> {
    try {
      if (msg.type === 'react') {
        const emoji = String(msg.emoji);
        if (!(REACTIONS as readonly string[]).includes(emoji)) throw new HttpError(400, 'That reaction is not one of the allowed emoji', 'invalid_reaction');
        const now = this.ctx.now().getTime();
        if (now - conn.lastReactionAt < REACTION_GAP_MS) throw new HttpError(429, 'One reaction every 2 seconds', 'rate_limited');
        conn.lastReactionAt = now;
        this.bus.publish(matchId, {
          type: 'reaction',
          from: conn.seat ? conn.seat.userId : 'watcher',
          name: conn.seat?.name ?? null,
          emoji,
          watching: !conn.seat,
        });
        return;
      }
      if (msg.type === 'ping') {
        conn.socket.send({ type: 'pong', t: Number(msg.t), serverNow: this.ctx.now().getTime() });
        return;
      }
      if (!conn.seat) throw new HttpError(403, 'Watchers can only send reactions', 'watching_only');
      if (msg.type === 'move') {
        const view = await playTurn(this.ctx, conn.seat.sessionId, matchId, { seq: Number(msg.seq), action: msg.a as [string, unknown?] }, this.options);
        conn.socket.send({ type: 'turn', match: view });
      } else if (msg.type === 'resign') {
        await resignTurn(this.ctx, conn.seat.sessionId, matchId, this.options);
      } else {
        throw new HttpError(400, 'Turn games take move, resign, react and ping', 'malformed');
      }
      await this.changed(matchId);
    } catch (err) {
      if (err instanceof HttpError) conn.socket.send({ type: 'error', code: err.code ?? 'error', message: err.message });
      else {
        this.ctx.logger.error('turn message failed', { component: 'ws', err, matchId });
        conn.socket.send({ type: 'error', code: 'internal_error', message: 'Something went wrong' });
      }
    }
  }

  private async deliver(matchId: string, message: ServerMessage): Promise<void> {
    const set = this.conns.get(matchId);
    if (!set) return;
    if (message.type !== 'turn') {
      for (const c of set) c.socket.send(message);
      return;
    }
    // Watchers get the shared view; each seat gets the game turned to face it.
    const seats = [...set].filter((c) => c.seat);
    for (const c of set) if (!c.seat) c.socket.send(message);
    if (seats.length) {
      try {
        const match = (await loadMatch(this.ctx.db, null, matchId)) as TurnMatchRow | null;
        if (!match) return;
        const game = await loadTurnGame(this.ctx.db, match);
        for (const c of seats) c.socket.send({ type: 'turn', match: turnView(game, c.seat!.seat, message.match.rematch) });
      } catch (err) {
        this.ctx.logger.warn('turn refresh failed', { component: 'ws', err, matchId });
      }
    }
    this.armTimer(matchId, message.match);
  }

  /** While someone is connected, end the game on time as soon as the clock runs out. */
  private armTimer(matchId: string, view: TurnMatchView) {
    clearTimeout(this.timers.get(matchId));
    this.timers.delete(matchId);
    if (!view.turnDeadline || !this.conns.has(matchId)) return;
    const wait = Math.max(0, new Date(view.turnDeadline).getTime() - this.ctx.now().getTime()) + 50;
    const timer = setTimeout(async () => {
      try {
        await readTurnGame(this.ctx, matchId, null, this.options);
        await this.changed(matchId);
      } catch (err) {
        this.ctx.logger.warn('turn timeout check failed', { component: 'ws', err, matchId });
      }
    }, Math.min(wait, 2 ** 31 - 1));
    timer.unref();
    this.timers.set(matchId, timer);
  }

  private publishWatchers(matchId: string) {
    const set = this.conns.get(matchId);
    if (!set) return;
    this.bus.publish(matchId, { type: 'watchers', count: [...set].filter((c) => !c.seat).length });
  }

  shutdown() {
    for (const [matchId, set] of this.conns) {
      for (const c of set) c.socket.close(1001, 'server_restarting');
      this.unsubscribe.get(matchId)?.();
      clearTimeout(this.timers.get(matchId));
    }
    this.conns.clear();
    this.unsubscribe.clear();
    this.timers.clear();
  }
}
