import { AnyGameRules, ClientMessage, Reaction, ServerMessage, TurnMatchView } from '@sagegames/types';
import { SageApiError, SessionClient, SageGameClient } from '../api/client';
import { RemoteRuntime } from '../runtime/RemoteRuntime';
import { friendlyError, MatchError, MatchSeat, WebSocketLike } from './MatchController';

export type TurnPhase = 'connecting' | 'playing' | 'finished' | 'error';

export interface TurnReaction {
  from: string;
  name: string | null;
  emoji: string;
  watching: boolean;
  /** Local time it arrived, for fading it out. */
  at: number;
}

export interface TurnState {
  phase: TurnPhase;
  match: TurnMatchView | null;
  rules: AnyGameRules | null;
  /** The board: shows the server's view and sends your moves. */
  runtime: RemoteRuntime | null;
  /** True when you're watching rather than playing. */
  watching: boolean;
  connected: boolean;
  reconnecting: boolean;
  /** A move is on its way to the server. */
  sending: boolean;
  /** The last move the server refused (cleared by the next view). */
  refused: string | null;
  reactions: TurnReaction[];
  watchers: number;
  error: MatchError | null;
}

export interface TurnControllerOptions {
  /** API origin (http/https); the socket connects to <origin>/v2/ws. */
  baseUrl: string;
  resolveRules: (gameId: string) => AnyGameRules | undefined;
  /** Your seat (POST /v2/matches/:id/tokens on your backend)… */
  seat?: MatchSeat;
  getSeat?: () => Promise<MatchSeat>;
  /** …or a watch token (POST /v2/matches/:id/watch) to follow the game. */
  watchToken?: string;
  createSocket?: (url: string) => WebSocketLike;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  now?: () => number;
  onFinished?: (match: TurnMatchView) => void;
  reconnectDelaysMs?: number[];
}

const OPEN = 1;
const FINAL = ['invalid_token', 'not_a_player', 'match_closed', 'token_expired', 'auth_timeout', 'unauthenticated'];
/** Reactions stay on screen this long. */
const REACTION_MS = 4000;

/**
 * Drives one Play a friend game: two people on one board, live or a move a day. The server holds
 * the game; this shows the board turned to face you and sends your moves when it's your turn.
 * If the socket drops, moves still go through over HTTP.
 */
export class TurnController {
  private state: TurnState = {
    phase: 'connecting',
    match: null,
    rules: null,
    runtime: null,
    watching: false,
    connected: false,
    reconnecting: false,
    sending: false,
    refused: null,
    reactions: [],
    watchers: 0,
    error: null,
  };
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;
  private socket: WebSocketLike | null = null;
  private seat: MatchSeat | null = null;
  private session: SessionClient | null = null;
  private attempt = 0;
  private disposed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private finishedReported = false;

  constructor(private readonly options: TurnControllerOptions) {
    if (!options.seat && !options.getSeat && !options.watchToken) throw new Error('TurnController needs `seat`, `getSeat` or `watchToken`');
    this.now = options.now ?? Date.now;
    this.state.watching = !!options.watchToken && !options.seat && !options.getSeat;
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): TurnState => this.state;

  public async connect(): Promise<void> {
    if (this.disposed) return;
    if (!this.state.watching) {
      try {
        this.seat = this.seat ?? this.options.seat ?? (await this.options.getSeat!());
      } catch (err) {
        return this.fail({ message: err instanceof Error ? err.message : 'Could not join the game', retryable: true });
      }
      this.session = new SageGameClient({ baseUrl: this.options.baseUrl, fetch: this.options.fetch }).forSession(this.seat.playerToken);
    }
    this.open();
  }

  /** Play a move (the same actions as the game played solo). Ignored when it isn't your turn. */
  public move(type: string, payload?: unknown): boolean {
    const m = this.state.match;
    if (!m || !m.yourTurn || this.state.sending) return false;
    const a: [string, unknown?] = payload === undefined ? [type] : [type, payload];
    this.set({ sending: true, refused: null });
    if (this.socket && this.socket.readyState === OPEN) {
      this.send({ type: 'move', seq: m.seq, a });
    } else {
      void this.viaHttp(() => this.session!.move(this.playerId()!, m.seq, a));
    }
    return true;
  }

  public resign(): void {
    if (!this.state.match || this.state.watching || this.state.match.winner !== null) return;
    if (this.socket && this.socket.readyState === OPEN) this.send({ type: 'resign' });
    else void this.viaHttp(() => this.session!.resign(this.playerId()!));
  }

  /** Send an emoji to the other player and any watchers. */
  public react(emoji: Reaction): void {
    this.send({ type: 'react', emoji });
  }

  /**
   * Play the same friend again. Returns your seat in the rematch; mount a new game with it.
   * If the other player asked first, this joins their rematch.
   */
  public async rematch(): Promise<MatchSeat> {
    if (!this.session) throw new Error('Watchers cannot ask for a rematch');
    const seat = await this.session.rematch(this.playerId()!);
    return { matchId: seat.matchId, playerToken: seat.playerToken };
  }

  public async retry(): Promise<void> {
    if (!this.state.error?.retryable) return;
    this.attempt = 0;
    this.set({ error: null, phase: this.state.match ? this.phaseFor(this.state.match) : 'connecting' });
    if (!this.seat && !this.state.watching) return this.connect();
    this.open();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const s = this.socket;
    this.socket = null;
    s?.close(1000, 'left');
    this.listeners.clear();
  }

  // ---------------------------------------------------------------- internals

  private playerId(): string | null {
    const m = this.state.match;
    return m && m.seat !== null ? m.players[m.seat].playerId : null;
  }

  private async viaHttp(call: () => Promise<TurnMatchView>) {
    try {
      this.onView(await call());
    } catch (err) {
      const code = err instanceof SageApiError ? err.code ?? 'error' : 'network_error';
      this.set({ sending: false, refused: code });
      // Out of date: fetch the game again.
      if (code === 'stale_seq' || code === 'not_your_turn') void this.refresh();
    }
  }

  private async refresh() {
    const id = this.playerId();
    if (!this.session || !id) return;
    try {
      this.onView(await this.session.turn(id));
    } catch {
      /* the socket will bring it */
    }
  }

  private wsUrl(): string {
    return `${this.options.baseUrl.replace(/\/$/, '').replace(/^http/, 'ws')}/v2/ws`;
  }

  private open() {
    const create = this.options.createSocket ?? ((url: string) => new (globalThis as unknown as { WebSocket: new (u: string) => WebSocketLike }).WebSocket(url));
    const socket = create(this.wsUrl());
    this.socket = socket;
    socket.onopen = () => {
      if (socket !== this.socket) return;
      const token = this.state.watching ? this.options.watchToken! : this.seat!.playerToken;
      socket.send(JSON.stringify({ type: 'auth', token } satisfies ClientMessage));
    };
    socket.onmessage = (ev) => {
      if (socket !== this.socket) return;
      try {
        this.onMessage(JSON.parse(String(ev.data)) as ServerMessage);
      } catch {
        /* ignore malformed */
      }
    };
    socket.onclose = (ev) => {
      if (socket !== this.socket || this.disposed) return;
      this.socket = null;
      this.set({ connected: false });
      if (this.state.phase === 'error') return;
      if (ev.code !== undefined && [4001, 4003, 4004, 4008].includes(ev.code)) return;
      this.scheduleReconnect();
    };
    socket.onerror = () => undefined;
  }

  private scheduleReconnect() {
    const delays = this.options.reconnectDelaysMs ?? [500, 1000, 2000, 4000, 8000, 15000, 30000];
    // A finished game, or a slow game between moves, doesn't need a live line forever.
    if (this.attempt >= delays.length) {
      if (this.state.phase === 'finished') return;
      return this.fail({ message: 'Lost connection to the game.', code: 'connection_lost', retryable: true });
    }
    this.set({ reconnecting: true });
    this.reconnectTimer = setTimeout(() => this.open(), delays[this.attempt++]);
  }

  private send(msg: ClientMessage) {
    if (this.socket && this.socket.readyState === OPEN) this.socket.send(JSON.stringify(msg));
  }

  private onMessage(msg: ServerMessage) {
    switch (msg.type) {
      case 'turn':
        this.attempt = 0;
        if (!this.state.connected) this.set({ connected: true, reconnecting: false });
        return this.onView(msg.match);
      case 'reaction': {
        const at = this.now();
        const reactions = [...this.state.reactions.filter((r) => at - r.at < REACTION_MS), { ...msg, at }].slice(-8);
        return this.set({ reactions });
      }
      case 'watchers':
        return this.set({ watchers: msg.count });
      case 'error': {
        if (FINAL.includes(msg.code)) return this.fail({ message: friendlyError(msg.code, msg.message), code: msg.code, retryable: false });
        if (msg.code === 'server_restarting') return;
        // A refused move: show why, and get the game again if ours was out of date.
        this.set({ sending: false, refused: msg.code });
        if (msg.code === 'stale_seq' || msg.code === 'not_your_turn') void this.refresh();
        return;
      }
      default:
        return;
    }
  }

  private onView(view: TurnMatchView) {
    // Views can cross: never go back to an older position.
    const current = this.state.match;
    if (current && current.matchId === view.matchId && view.seq < current.seq) return;
    let rules = this.state.rules;
    if (!rules) {
      rules = this.options.resolveRules(view.gameId) ?? null;
      if (!rules) return this.fail({ message: `This app cannot render game ${view.gameId}`, code: 'game_not_supported', retryable: false });
      if (rules.rulesVersion !== view.rulesVersion) {
        return this.fail({ message: 'This game has been updated. Please update the app to play it.', code: 'sdk_update_required', retryable: false });
      }
    }
    let runtime = this.state.runtime;
    if (!runtime) {
      runtime = new RemoteRuntime({
        rules,
        state: view.state,
        startedAt: this.now(),
        // Taps on the board become moves; when it isn't your turn they go nowhere.
        send: (_t, type, payload) => void this.move(type, payload),
        now: this.now,
      });
    } else {
      runtime.receive(view.state);
    }
    const changed = !current || view.seq !== current.seq;
    this.set({ match: view, rules, runtime, phase: this.phaseFor(view), sending: false, refused: changed ? null : this.state.refused });
    if (view.winner !== null && !this.finishedReported) {
      this.finishedReported = true;
      this.options.onFinished?.(view);
    }
  }

  private phaseFor(view: TurnMatchView): TurnPhase {
    return view.winner !== null || view.status !== 'in_progress' ? 'finished' : 'playing';
  }

  private fail(error: MatchError) {
    this.set({ phase: 'error', error });
  }

  private set(patch: Partial<TurnState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }
}
