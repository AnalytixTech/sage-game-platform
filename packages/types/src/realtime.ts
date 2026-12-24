/**
 * Online battles (race mode): the match HTTP API and the WebSocket protocol on /v2/ws.
 * Every player gets the same seed and config; moves are applied on the server as they arrive.
 */

export type MatchStatus = 'lobby' | 'countdown' | 'in_progress' | 'finished' | 'cancelled' | 'aborted';
export type MatchPlayerStatus = 'invited' | 'ready' | 'playing' | 'finished' | 'forfeited' | 'absent';

/** POST /v2/matches (host, API key) */
export interface CreateMatchRequest {
  gameId: string;
  /** Players invited up front (e.g. both people in a DM). */
  players: { externalUserId: string; displayName?: string; avatarUrl?: string | null }[];
  /** Let others join while the lobby is open (e.g. group chats), up to maxPlayers. */
  allowJoin?: boolean;
  minPlayers?: number;
  maxPlayers?: number;
  /** How long the lobby stays open before starting with whoever is ready (or cancelling). */
  lobbyTimeoutSec?: number;
  contextId?: string;
  config?: Record<string, unknown>;
  /**
   * 'race' (default): everyone plays their own copy of the same puzzle. 'turns': Play a friend, two
   * people on one board, live or one move at a time. Only games with two-person rules allow it.
   */
  kind?: 'race' | 'turns';
  /** Turn games: seconds a player has for each move before losing on time (60 to 7 days). Leave out for no limit. */
  turnTimeoutSec?: number;
  /** Turn games: let others watch with a watch token and send reactions. */
  allowSpectators?: boolean;
}

/** A seat in a Play a friend game. Seat 0 moves first. */
export interface TurnPlayerView {
  seat: 0 | 1;
  playerId: string;
  externalUserId: string;
  displayName: string | null;
  avatarUrl?: string | null;
}

/**
 * Play a friend: one shared game as a seat (or a watcher) sees it. `state` is the game's own state
 * shape turned round so the viewer's pieces are at the bottom, with the opponent's secrets hidden,
 * so the solo views draw it unchanged.
 */
export interface TurnMatchView {
  matchId: string;
  gameId: string;
  kind: 'turns';
  status: MatchStatus;
  contextId: string | null;
  rulesVersion: number;
  /** The resolved config, for drawing the board (the seed is never sent). */
  config: Record<string, unknown>;
  players: TurnPlayerView[];
  /** The viewer's seat; null for a watcher or the host. */
  seat: 0 | 1 | null;
  /** Whose move it is; null once the game is over. */
  turn: 0 | 1 | null;
  yourTurn: boolean;
  /** Moves made so far, both seats: send it back as `seq` with the next move. */
  seq: number;
  state: unknown;
  /** Null while playing. */
  winner: 0 | 1 | 'draw' | null;
  ending: 'played' | 'resigned' | 'timeout' | null;
  turnTimeoutSec: number | null;
  /** When the player to move loses on time (ISO), if there is a limit. */
  turnDeadline: string | null;
  lastMoveAt: string | null;
  allowSpectators: boolean;
  /** The match this one is a rematch of, and the rematch made from this one, if any. */
  rematchOf: string | null;
  rematch: string | null;
  tournamentId: string | null;
}

/** POST /v2/matches/:id/watch (host): a token for watching a turn game and sending reactions. */
export interface WatchToken {
  matchId: string;
  watchToken: string;
  expiresAt: string;
}

/** Emoji players and watchers may send. Anything else is refused. */
export const REACTIONS = ['👏', '🔥', '😂', '😮', '😢', '🎉', '👍', '💪'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface MatchPlayerView {
  playerId: string;
  externalUserId: string;
  displayName: string | null;
  avatarUrl?: string | null;
  status: MatchPlayerStatus;
  connected: boolean;
  /** 0..1 */
  progress: number;
  score: number;
  /** Active ms when the player completed the puzzle, if they did. */
  finishedMs: number | null;
}

export interface MatchView {
  matchId: string;
  gameId: string;
  status: MatchStatus;
  contextId: string | null;
  minPlayers: number;
  maxPlayers: number;
  allowJoin: boolean;
  lobbyExpiresAt: string;
  /** Server time (ms since epoch) the race starts / started. */
  startAt: number | null;
  players: MatchPlayerView[];
  standings: MatchStanding[] | null;
}

export interface MatchStanding {
  rank: number;
  playerId: string;
  externalUserId: string;
  displayName: string | null;
  avatarUrl?: string | null;
  status: MatchPlayerStatus;
  score: number;
  progress: number;
  /** Solved the puzzle (not just ran out of time). */
  completed: boolean;
  finishedMs: number | null;
}

/** POST /v2/matches/:id/tokens and /players (host, API key) */
export interface MatchPlayerToken {
  matchId: string;
  playerId: string;
  /** Session token scoped to this player's seat; send it in the WebSocket auth message. */
  playerToken: string;
}

// ---- WebSocket messages: client → server

export type ClientMessage =
  | { type: 'auth'; token: string }
  | { type: 'ready' }
  | { type: 'action'; seq: number; t: number; a: [type: string, payload?: unknown] }
  | { type: 'forfeit' }
  | { type: 'ping'; t: number }
  /** Turn games: play a move. `seq` is the view's seq; a stale one is rejected so the client can refresh. */
  | { type: 'move'; seq: number; a: [type: string, payload?: unknown] }
  | { type: 'resign' }
  /** Players and watchers: an emoji from REACTIONS (at most one every 2 seconds). */
  | { type: 'react'; emoji: string };

// ---- WebSocket messages: server → client

export interface WelcomeMessage {
  type: 'welcome';
  you: string;
  match: MatchView;
  /**
   * For games with hidden information (`hidden: true`) there is no seed or config: the server
   * plays the game and sends your view of it in `state` messages.
   */
  play: { gameId: string; rulesVersion: number; hidden: boolean; seed?: string; config?: Record<string, unknown> };
  /** Your moves the server already has (after a reconnect), with server-applied times. */
  actions: [t: number, type: string, payload?: unknown][];
  /** Hidden-information games, mid-race: your current view of the game. */
  state?: unknown;
  serverNow: number;
}

export type ServerMessage =
  | WelcomeMessage
  | { type: 'match'; match: MatchView; serverNow: number }
  | { type: 'countdown'; startAt: number; serverNow: number }
  | { type: 'started'; startAt: number; serverNow: number }
  | { type: 'ack'; seq: number; t: number }
  /** Hidden-information games: your view of the game after a move or a timeout (race time `t`). */
  | { type: 'state'; state: unknown; t: number }
  | { type: 'reject'; seq: number; code: string }
  | { type: 'progress'; players: Pick<MatchPlayerView, 'playerId' | 'progress' | 'score' | 'status' | 'finishedMs' | 'connected'>[] }
  | { type: 'finished'; standings: MatchStanding[] }
  | { type: 'pong'; t: number; serverNow: number }
  /** Turn games: the game as you see it, after every move (yours or theirs). */
  | { type: 'turn'; match: TurnMatchView }
  | { type: 'reaction'; from: string; name: string | null; emoji: string; watching: boolean }
  /** Turn games: how many people are watching. */
  | { type: 'watchers'; count: number }
  | { type: 'error'; code: string; message: string };
