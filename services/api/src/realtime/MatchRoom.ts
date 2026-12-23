import {
  ActionTuple,
  AnyGameRules,
  ClientMessage,
  MatchPlayerStatus,
  MatchStanding,
  MatchStatus,
  MatchView,
  RaceRanking,
  ServerMessage,
} from '@sagegames/types';
import { isNonNegativeInt, isRecord, Play } from '@sagegames/engine';
import { rulesFor } from '../catalog';
import { Logger } from '../observability/logger';
import { Db } from '../db/db';
import { inlineJudge, Judge } from '../services/judge';
import { cancelLobby } from '../services/matchEvents';
import {
  FinalPlayer,
  finalizeMatch,
  loadMatch,
  loadPlayers,
  MatchPlayerRow,
  MatchRow,
  saveMatchStatus,
  savePlayerStatus,
  toView,
} from '../services/matches';

export interface RoomSocket {
  send(message: ServerMessage): void;
  close(code?: number, reason?: string): void;
}

export interface RealtimeOptions {
  /** Countdown between everyone being ready and the race starting. */
  countdownMs: number;
  /** How long a disconnected player has to come back before forfeiting. */
  graceMs: number;
  /** Server tick for timers and progress broadcasts. */
  tickMs: number;
  /** How long a finished room stays in memory (so late reconnects get the standings). */
  lingerMs: number;
}

/** How early (ms) a move may arrive before the server's countdown ends and still start the race. */
const START_TOLERANCE_MS = 250;

export const DEFAULT_REALTIME: RealtimeOptions = { countdownMs: 3000, graceMs: 30_000, tickMs: 250, lingerMs: 60_000 };

interface Slot {
  sessionId: string;
  externalUserId: string;
  displayName: string | null;
  avatarUrl: string | null;
  status: MatchPlayerStatus;
  socket: RoomSocket | null;
  play: Play<unknown, unknown, never, unknown> | null;
  actions: ActionTuple[];
  lastSeq: number;
  finishedMs: number | null;
  completed: boolean;
  graceTimer: ReturnType<typeof setTimeout> | null;
  /** Hidden-information games: the last view sent, to skip unchanged ones. */
  lastView: string;
}

/**
 * Where a room's broadcasts go. Rooms publish every message for all players to the bus and receive
 * them back to deliver to the sockets connected to this process. In memory today (one API instance
 * per deployment); a Redis pub/sub bus can implement this later to spread players across instances
 * without changing game code.
 */
export interface MatchBus {
  publish(matchId: string, message: ServerMessage): void;
  subscribe(matchId: string, deliver: (message: ServerMessage) => void): () => void;
}

export class InMemoryMatchBus implements MatchBus {
  private readonly subscribers = new Map<string, Set<(message: ServerMessage) => void>>();

  publish(matchId: string, message: ServerMessage): void {
    for (const deliver of this.subscribers.get(matchId) ?? []) deliver(message);
  }

  subscribe(matchId: string, deliver: (message: ServerMessage) => void): () => void {
    const set = this.subscribers.get(matchId) ?? new Set();
    set.add(deliver);
    this.subscribers.set(matchId, set);
    return () => {
      set.delete(deliver);
      if (set.size === 0) this.subscribers.delete(matchId);
    };
  }
}

interface RoomDeps {
  db: Db;
  bus: MatchBus;
  now: () => number;
  options: RealtimeOptions;
  logger: Logger;
  onDisposed: (matchId: string) => void;
  /** Where the end-of-race score checks run (a worker pool in production). */
  judge?: Judge;
}

/** Order players by the game's race rule. Exported for tests. */
export function computeStandings(
  ranking: RaceRanking,
  players: {
    playerId: string;
    externalUserId: string;
    displayName: string | null;
    avatarUrl?: string | null;
    status: MatchPlayerStatus;
    score: number;
    progress: number;
    completed: boolean;
    finishedMs: number | null;
  }[]
): MatchStanding[] {
  const forfeited = (p: (typeof players)[number]) => p.status === 'forfeited';
  const sorted = players
    .filter((p) => p.status !== 'absent')
    .sort((a, b) => {
      if (forfeited(a) !== forfeited(b)) return forfeited(a) ? 1 : -1;
      if (ranking === 'time_then_score') {
        if (a.completed !== b.completed) return a.completed ? -1 : 1;
        if (a.completed && b.completed && a.finishedMs !== b.finishedMs) return (a.finishedMs ?? 0) - (b.finishedMs ?? 0);
        if (a.score !== b.score) return b.score - a.score;
        return b.progress - a.progress;
      }
      if (a.score !== b.score) return b.score - a.score;
      return (a.finishedMs ?? Infinity) - (b.finishedMs ?? Infinity);
    });
  return sorted.map((p, i) => ({ rank: i + 1, ...p }));
}

export class MatchRoom {
  public status: MatchStatus;
  private startAt: number | null = null;
  private readonly slots = new Map<string, Slot>();
  private readonly rules: AnyGameRules;
  private lobbyTimer: ReturnType<typeof setTimeout> | null = null;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private lastProgress = '';
  private finalizing = false;
  private standings: MatchStanding[] | null;
  private readonly unsubscribe: () => void;

  constructor(
    private readonly match: MatchRow,
    players: MatchPlayerRow[],
    private readonly deps: RoomDeps
  ) {
    this.status = match.status;
    this.standings = match.standings;
    this.rules = rulesFor(match.game_id)!;
    players.forEach((p) => this.addSlot(p));
    this.unsubscribe = deps.bus.subscribe(match.id, (message) => {
      for (const slot of this.slots.values()) slot.socket?.send(message);
    });

    if (this.status === 'lobby') {
      const wait = Math.max(0, match.lobby_expires_at.getTime() - deps.now());
      this.lobbyTimer = setTimeout(() => this.onLobbyExpired(), wait);
    }
  }

  get matchId(): string {
    return this.match.id;
  }

  private addSlot(p: MatchPlayerRow) {
    this.slots.set(p.session_id, {
      sessionId: p.session_id,
      externalUserId: p.external_user_id,
      displayName: p.display_name,
      avatarUrl: p.avatar_url ?? null,
      status: p.status,
      socket: null,
      play: null,
      actions: [],
      lastSeq: 0,
      finishedMs: p.finished_ms,
      completed: false,
      graceTimer: null,
      lastView: '',
    });
  }

  /** A player joined the lobby through the host API. */
  addPlayer(p: MatchPlayerRow) {
    if (this.slots.has(p.session_id) || this.status !== 'lobby') return;
    this.addSlot(p);
    this.broadcastMatch();
  }

  view(): MatchView {
    const live = new Map(
      [...this.slots.values()].map((s) => [
        s.sessionId,
        { connected: !!s.socket, progress: this.progressOf(s), score: this.scoreOf(s) },
      ])
    );
    const view = toView(
      { ...this.match, status: this.status, standings: this.standings },
      [...this.slots.values()].map((s) => ({
        match_id: this.match.id,
        external_user_id: s.externalUserId,
        session_id: s.sessionId,
        display_name: s.displayName,
        avatar_url: s.avatarUrl,
        status: s.status,
        rank: null,
        score: null,
        finished_ms: s.finishedMs,
        joined_at: new Date(0),
      })),
      live
    );
    return { ...view, startAt: this.startAt };
  }

  // ---------------------------------------------------------------- connections

  attach(sessionId: string, socket: RoomSocket) {
    const slot = this.slots.get(sessionId);
    if (!slot) {
      socket.send({ type: 'error', code: 'not_a_player', message: 'You are not in this match' });
      return socket.close(4003, 'not_a_player');
    }
    if (slot.socket && slot.socket !== socket) slot.socket.close(4000, 'replaced by a newer connection');
    slot.socket = socket;
    if (slot.graceTimer) {
      clearTimeout(slot.graceTimer);
      slot.graceTimer = null;
    }

    const base = { gameId: this.match.game_id, rulesVersion: this.match.rules_version };
    // Hidden-information games never reveal the seed or config (a quiz config can hold the answers).
    const hidden = !!this.rules.view;
    const view = hidden && slot.play ? this.rules.view!(slot.play.state) : undefined;
    socket.send({
      type: 'welcome',
      you: sessionId,
      match: this.view(),
      play: hidden ? { ...base, hidden } : { ...base, hidden, seed: this.match.seed, config: this.match.resolved_config },
      actions: hidden ? [] : slot.actions,
      ...(view !== undefined ? { state: view } : {}),
      serverNow: this.deps.now(),
    });
    if (view !== undefined) slot.lastView = JSON.stringify(view);
    if (this.status === 'finished' && this.standings) socket.send({ type: 'finished', standings: this.standings });
    this.broadcastMatch();
  }

  detach(sessionId: string, socket: RoomSocket) {
    const slot = this.slots.get(sessionId);
    if (!slot || slot.socket !== socket) return;
    slot.socket = null;
    const racing = this.status === 'countdown' || this.status === 'in_progress';
    if (racing && (slot.status === 'ready' || slot.status === 'playing')) {
      slot.graceTimer = setTimeout(() => this.forfeit(slot), this.deps.options.graceMs);
    }
    this.broadcastMatch();
  }

  handle(sessionId: string, socket: RoomSocket, msg: ClientMessage) {
    const slot = this.slots.get(sessionId);
    if (!slot || slot.socket !== socket) return;
    switch (msg.type) {
      case 'ping':
        return socket.send({ type: 'pong', t: msg.t, serverNow: this.deps.now() });
      case 'ready':
        if (this.status !== 'lobby' || slot.status !== 'invited') return;
        slot.status = 'ready';
        this.persistPlayer(slot);
        this.broadcastMatch();
        return this.maybeStart();
      case 'forfeit':
        return this.forfeit(slot);
      case 'action':
        return this.onAction(slot, socket, msg);
      default:
        return;
    }
  }

  // ---------------------------------------------------------------- lifecycle

  private participants(): Slot[] {
    return [...this.slots.values()].filter((s) => s.status !== 'absent');
  }

  private maybeStart() {
    if (this.status !== 'lobby') return;
    const players = this.participants();
    if (players.length >= this.match.min_players && players.every((s) => s.status === 'ready')) this.startCountdown();
  }

  private onLobbyExpired() {
    if (this.status !== 'lobby') return;
    const ready = this.participants().filter((s) => s.status === 'ready');
    if (ready.length >= this.match.min_players) {
      // Start with whoever is ready; the rest sit this one out.
      this.participants()
        .filter((s) => s.status !== 'ready')
        .forEach((s) => {
          s.status = 'absent';
          this.persistPlayer(s);
        });
      return this.startCountdown();
    }
    this.status = 'cancelled';
    cancelLobby(this.deps.db, this.match.id, new Date(this.deps.now())).catch((err) =>
      this.deps.logger.error('match status could not be saved', { err, matchId: this.match.id })
    );
    this.broadcastMatch();
    this.scheduleDispose();
  }

  private startCountdown() {
    if (this.lobbyTimer) clearTimeout(this.lobbyTimer);
    this.status = 'countdown';
    this.startAt = this.deps.now() + this.deps.options.countdownMs;
    this.persistMatch();
    this.broadcast({ type: 'countdown', startAt: this.startAt, serverNow: this.deps.now() });
    this.broadcastMatch();
    this.countdownTimer = setTimeout(() => this.begin(), this.deps.options.countdownMs);
  }

  private begin() {
    if (this.status !== 'countdown') return;
    this.status = 'in_progress';
    for (const slot of this.participants()) {
      if (slot.status !== 'ready') continue; // forfeited during the countdown
      slot.play = new Play(this.rules, this.match.seed, this.match.resolved_config) as Slot['play'];
      slot.status = 'playing';
      this.persistPlayer(slot);
    }
    this.persistMatch(new Date(this.startAt!));
    this.broadcast({ type: 'started', startAt: this.startAt!, serverNow: this.deps.now() });
    this.broadcastMatch();
    for (const slot of this.participants()) this.sendView(slot, 0);
    this.ticker = setInterval(() => this.tick(), this.deps.options.tickMs);
    if (!this.participants().some((s) => s.status === 'playing')) void this.finalize();
  }

  private raceTime(): number {
    return Math.max(0, this.deps.now() - (this.startAt ?? this.deps.now()));
  }

  private tick() {
    if (this.status !== 'in_progress') return;
    const t = this.raceTime();
    for (const slot of this.slots.values()) {
      if (slot.status !== 'playing' || !slot.play) continue;
      slot.play.advanceTo(t);
      this.sendView(slot, t); // e.g. a quiz question timed out
      if (slot.play.over) this.finishSlot(slot, t, 'finished');
    }
    this.broadcastProgress();
    if (!this.participants().some((s) => s.status === 'playing')) void this.finalize();
  }

  private onAction(slot: Slot, socket: RoomSocket, msg: Extract<ClientMessage, { type: 'action' }>) {
    const { seq, t, a } = msg;
    if (!isNonNegativeInt(seq) || !isNonNegativeInt(t) || !Array.isArray(a) || typeof a[0] !== 'string') {
      return socket.send({ type: 'reject', seq: Number(seq) || 0, code: 'malformed' });
    }
    if (seq <= slot.lastSeq) return socket.send({ type: 'ack', seq, t: slot.play?.lastT ?? 0 }); // resent after reconnect
    // A client's synced clock can start the race a few ms before our countdown timer fires;
    // start now rather than drop the move (race time is clamped at 0, so this is harmless).
    if (this.status === 'countdown' && this.startAt !== null && this.deps.now() >= this.startAt - START_TOLERANCE_MS) {
      if (this.countdownTimer) clearTimeout(this.countdownTimer);
      this.begin();
    }
    if (this.status !== 'in_progress' || slot.status !== 'playing' || !slot.play) {
      return socket.send({ type: 'reject', seq, code: 'not_playing' });
    }
    if (a[0].startsWith('$')) return socket.send({ type: 'reject', seq, code: 'pause_not_allowed' });
    if (slot.actions.length >= this.rules.limits.maxActions) return socket.send({ type: 'reject', seq, code: 'too_many_actions' });

    // The server's clock decides when a move happened: never in the future, never before the last one.
    const serverT = this.raceTime();
    const tEff = Math.min(Math.max(t, slot.play.lastT), serverT);
    const outcome = slot.play.apply(tEff, a[0], a[1]);
    slot.lastSeq = seq;
    if (outcome === 'invalid' || outcome === 'bad_time') return socket.send({ type: 'reject', seq, code: outcome });
    if (outcome === 'applied') slot.actions.push(a.length > 1 ? [tEff, a[0], a[1]] : [tEff, a[0]]);
    socket.send({ type: 'ack', seq, t: tEff });
    this.sendView(slot, tEff);

    if (slot.play.over) this.finishSlot(slot, tEff, 'finished');
    this.broadcastProgress();
    if (!this.participants().some((s) => s.status === 'playing')) void this.finalize();
  }

  private forfeit(slot: Slot) {
    if (slot.graceTimer) {
      clearTimeout(slot.graceTimer);
      slot.graceTimer = null;
    }
    if (this.status === 'lobby') {
      slot.status = 'absent';
      this.persistPlayer(slot);
      this.broadcastMatch();
      return this.maybeStart();
    }
    if (this.status === 'countdown' && slot.status === 'ready') {
      slot.status = 'forfeited';
      this.persistPlayer(slot);
      return this.broadcastMatch();
    }
    if (this.status === 'in_progress' && slot.status === 'playing') {
      this.finishSlot(slot, this.raceTime(), 'forfeited');
      this.broadcastProgress();
      if (!this.participants().some((s) => s.status === 'playing')) void this.finalize();
    }
  }

  private finishSlot(slot: Slot, t: number, status: 'finished' | 'forfeited') {
    if (slot.play && !slot.play.ended) {
      slot.play.finish(Math.max(t, slot.play.lastT));
      slot.finishedMs = Math.round(slot.play.activeMs);
      slot.completed = status === 'finished' && this.rules.isOver(slot.play.state);
    }
    slot.status = status;
    this.persistPlayer(slot);
  }

  private async finalize() {
    if (this.finalizing) return;
    this.finalizing = true;
    if (this.ticker) clearInterval(this.ticker);
    const t = this.raceTime();
    for (const slot of this.slots.values()) if (slot.status === 'playing') this.finishSlot(slot, t, 'finished');

    const standings = computeStandings(
      this.rules.race.ranking,
      [...this.slots.values()].map((s) => ({
        playerId: s.sessionId,
        externalUserId: s.externalUserId,
        displayName: s.displayName,
        avatarUrl: s.avatarUrl,
        status: s.status,
        score: this.scoreOf(s),
        progress: this.progressOf(s),
        completed: s.completed,
        finishedMs: s.finishedMs,
      }))
    );

    const finals: FinalPlayer[] = [...this.slots.values()].map((s) => ({
      sessionId: s.sessionId,
      status: s.status,
      finishedMs: s.finishedMs,
      log: s.play
        ? {
            v: 1,
            gameId: this.match.game_id,
            rulesVersion: this.match.rules_version,
            actions: s.actions,
            endT: s.play.endT ?? t,
            reason: s.completed ? 'completed' : s.status === 'forfeited' ? 'quit' : 'timeout',
          }
        : null,
    }));

    try {
      await finalizeMatch(this.deps.db, this.match.id, standings, finals, t, new Date(this.deps.now()), this.deps.judge ?? inlineJudge, (err, sessionId) =>
        this.deps.logger.warn('replay worker failed; checking the result inline', { err, matchId: this.match.id, sessionId })
      );
    } catch (err) {
      this.deps.logger.error('match results could not be saved', { err, matchId: this.match.id });
    }
    this.status = 'finished';
    this.standings = standings;
    this.broadcast({ type: 'finished', standings });
    this.broadcastMatch();
    this.scheduleDispose();
  }

  // ---------------------------------------------------------------- helpers

  private scoreOf(s: Slot): number {
    return s.play ? this.rules.score(s.play.state) : 0;
  }

  private progressOf(s: Slot): number {
    if (!s.play) return 0;
    return s.completed ? 1 : this.rules.progress(s.play.state);
  }

  /** Hidden-information games: send the player their view of the game if it changed. */
  private sendView(slot: Slot, t: number) {
    if (!this.rules.view || !slot.play) return;
    const state = this.rules.view(slot.play.state);
    const key = JSON.stringify(state);
    if (key === slot.lastView) return;
    slot.lastView = key;
    slot.socket?.send({ type: 'state', state, t });
  }

  private broadcast(message: ServerMessage) {
    this.deps.bus.publish(this.match.id, message);
  }

  private broadcastMatch() {
    this.broadcast({ type: 'match', match: this.view(), serverNow: this.deps.now() });
  }

  private broadcastProgress() {
    const players = [...this.slots.values()].map((s) => ({
      playerId: s.sessionId,
      progress: Math.round(this.progressOf(s) * 1000) / 1000,
      score: this.scoreOf(s),
      status: s.status,
      finishedMs: s.finishedMs,
      connected: !!s.socket,
    }));
    const key = JSON.stringify(players);
    if (key === this.lastProgress) return;
    this.lastProgress = key;
    this.broadcast({ type: 'progress', players });
  }

  private persistMatch(startedAt?: Date) {
    saveMatchStatus(this.deps.db, this.match.id, this.status, startedAt).catch((err) => this.deps.logger.error('match status could not be saved', { err, matchId: this.match.id }));
  }

  private persistPlayer(slot: Slot) {
    savePlayerStatus(this.deps.db, this.match.id, slot.sessionId, slot.status).catch((err) => this.deps.logger.error('player status could not be saved', { err, matchId: this.match.id }));
  }

  private scheduleDispose() {
    setTimeout(() => this.dispose(), this.deps.options.lingerMs).unref?.();
  }

  /** Close every connection and forget the room. */
  dispose(reason?: { code: string; message: string }) {
    this.unsubscribe();
    [this.lobbyTimer, this.countdownTimer].forEach((t) => t && clearTimeout(t));
    if (this.ticker) clearInterval(this.ticker);
    for (const s of this.slots.values()) {
      if (s.graceTimer) clearTimeout(s.graceTimer);
      if (reason) s.socket?.send({ type: 'error', ...reason });
      s.socket?.close(1001, reason?.code ?? 'match over');
      s.socket = null;
    }
    this.deps.onDisposed(this.match.id);
  }
}

/** Keeps one room per live match and loads rooms on demand. */
export class MatchHub {
  private readonly rooms = new Map<string, Promise<MatchRoom | null>>();
  private draining = false;

  constructor(
    private readonly db: Db,
    private readonly now: () => number,
    private readonly logger: Logger,
    private readonly options: RealtimeOptions = DEFAULT_REALTIME,
    readonly bus: MatchBus = new InMemoryMatchBus(),
    private readonly judge: Judge = inlineJudge
  ) {}

  /** True once a deploy asked this instance to stop: no new battles start here. */
  get isDraining(): boolean {
    return this.draining;
  }

  room(matchId: string): Promise<MatchRoom | null> {
    let room = this.rooms.get(matchId);
    if (!room) {
      // A draining instance only serves the races it already runs; lobbies reload elsewhere.
      if (this.draining) return Promise.resolve(null);
      room = this.load(matchId);
      this.rooms.set(matchId, room);
    }
    return room;
  }

  /** Only rooms already in memory (for pushing lobby changes). */
  async loadedRoom(matchId: string): Promise<MatchRoom | null> {
    return this.rooms.has(matchId) ? this.rooms.get(matchId)! : null;
  }

  /** How many races (countdown or in progress) this instance is running right now. */
  async liveRaces(): Promise<number> {
    const rooms = await Promise.all(this.rooms.values());
    return rooms.filter((r) => r && (r.status === 'countdown' || r.status === 'in_progress')).length;
  }

  private async load(matchId: string): Promise<MatchRoom | null> {
    const match = await loadMatch(this.db, null, matchId);
    // Only lobbies can be picked up from the database; a live race lives in memory only.
    if (!match || match.status !== 'lobby') {
      this.rooms.delete(matchId);
      return null;
    }
    return new MatchRoom(match, await loadPlayers(this.db, matchId), {
      db: this.db,
      bus: this.bus,
      now: this.now,
      options: this.options,
      logger: this.logger,
      judge: this.judge,
      onDisposed: (id) => this.rooms.delete(id),
    });
  }

  /**
   * Graceful stop for a deploy: refuse new battles, send lobby players away (their lobby is in
   * the database, so they can reconnect to another instance) and let running races finish, for
   * up to maxWaitMs. Whatever is still running after that is closed as on a restart.
   */
  async drain(maxWaitMs: number, pollMs = 500): Promise<{ finished: boolean; stillRunning: number }> {
    this.draining = true;
    const restarting = { code: 'server_restarting', message: 'The game server is restarting' };
    for (const room of await Promise.all(this.rooms.values())) {
      if (room && room.status === 'lobby') room.dispose(restarting);
    }
    const deadline = Date.now() + maxWaitMs;
    let running = await this.liveRaces();
    while (running > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(pollMs, Math.max(1, deadline - Date.now()))));
      running = await this.liveRaces();
    }
    if (running > 0) this.logger.warn('races still running at shutdown', { count: running });
    await this.shutdown();
    return { finished: running === 0, stillRunning: running };
  }

  async shutdown() {
    this.draining = true;
    const rooms = await Promise.all(this.rooms.values());
    rooms.forEach((r) => r?.dispose({ code: 'server_restarting', message: 'The game server is restarting' }));
  }
}

/** Parse and validate a raw client message. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(msg) || typeof msg.type !== 'string') return null;
  switch (msg.type) {
    case 'auth':
      return typeof msg.token === 'string' && msg.token.length < 200 ? { type: 'auth', token: msg.token } : null;
    case 'ready':
    case 'forfeit':
      return { type: msg.type };
    case 'ping':
      return typeof msg.t === 'number' ? { type: 'ping', t: msg.t } : null;
    case 'resign':
      return { type: 'resign' };
    case 'move':
      return typeof msg.seq === 'number' && Array.isArray(msg.a) && typeof msg.a[0] === 'string'
        ? { type: 'move', seq: msg.seq, a: msg.a as [string, unknown?] }
        : null;
    case 'react':
      return typeof msg.emoji === 'string' && msg.emoji.length <= 16 ? { type: 'react', emoji: msg.emoji } : null;
    case 'action':
      return typeof msg.seq === 'number' && typeof msg.t === 'number' && Array.isArray(msg.a)
        ? { type: 'action', seq: msg.seq, t: msg.t, a: msg.a as [string, unknown?] }
        : null;
    default:
      return null;
  }
}
