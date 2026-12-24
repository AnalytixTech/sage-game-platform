import type { EndedBy } from './api';
import type { RulesOption } from './rules';

export type Platform = 'web' | 'ios' | 'android';

export type GameCategory =
  | 'quiz'
  | 'trivia'
  | 'word'
  | 'puzzle'
  | 'memory'
  | 'multiplayer'
  | 'arcade'
  | 'strategy'
  | 'card';

export type GameStatus = 'draft' | 'published' | 'deprecated' | 'maintenance';

export type GameDeliveryModel = 'sdk_rendered' | 'remote_embedded';

/**
 * Game Metadata definition registered in SageGame Platform Catalog
 */
export interface Game<TConfig = Record<string, unknown>> {
  id: string;
  slug: string;
  name: string;
  description?: string;
  version: string;
  category: GameCategory;
  status: GameStatus;
  deliveryModel: GameDeliveryModel;
  remoteUrl?: string;
  thumbnail?: string;
  icon?: string;
  supportedPlatforms: Platform[];
  configuration?: TConfig;
  /** From GET /v2/games. Two people can play one shared game (Play a friend, tournaments). */
  friendPlay?: boolean;
  /** Can be raced in an online battle. */
  battles?: boolean;
  /** Whether solo scores reach leaderboards: yes, only as casual scores, or no. */
  soloRanking?: 'yes' | 'casual' | 'no';
  /** What a player can choose before playing (with an app's key: only what that app allows). */
  options?: RulesOption[];
  /** The oldest SDK release that can play this game. */
  minSdkVersion?: string;
}

/**
 * Tenant Game Access configuration specifying authorized games per tenant
 */
export interface TenantGameAccess {
  tenantId: string;
  gameId: string;
  isEnabled: boolean;
  allowedConfigurations?: Record<string, unknown>;
}

export type GameSessionStatus =
  | 'created'
  | 'active'
  | 'paused'
  | 'completed'
  | 'expired'
  | 'terminated';

/**
 * Game Session Entity linking Tenant -> ExternalUser -> Game -> Session
 */
export interface GameSession {
  id: string;
  tenantId: string;
  externalUserId: string;
  gameId: string;
  status: GameSessionStatus;
  startedAt?: string;
  completedAt?: string;
  expiresAt: string;
  sessionToken?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Host Application Request to create a game session (Backend-to-Backend)
 */
export interface CreateSessionRequest {
  gameId: string;
  externalUserId: string;
  metadata?: Record<string, unknown>;
  configOverride?: Record<string, unknown>;
}

/**
 * Response returned to Host Backend after creating session
 */
export interface CreateSessionResponse {
  sessionId: string;
  sessionToken: string;
  gameId: string;
  expiresAt: string;
}

/**
 * Generic Game Result payload returned upon game completion
 */
export interface GameResult<TDetails = Record<string, unknown>> {
  sessionId: string;
  gameId: string;
  externalUserId: string;
  score: number;
  duration: number;
  completedAt: string;
  data: TDetails;
}

/**
 * Game-Specific Result Types
 */
export interface QuizGameResult {
  correctAnswers: number;
  totalQuestions: number;
  accuracy: number;
  timePerQuestionMs: number[];
}

export interface WordGameResult {
  wordsFound: number;
  longestWord: string;
  bonusPoints: number;
  invalidAttempts: number;
}

export interface MemoryGameResult {
  totalMoves: number;
  matchedPairs: number;
  flawlessMatches: number;
}

export interface WordSearchEntry {
  token: string;
  display: string;
  definition?: string;
  note?: string;
}

export type WordSelectionMode = 'custom_only' | 'default_only' | 'combine';

export interface WordSearchConfig {
  categoryName?: string;
  words?: WordSearchEntry[];
  includeDefaultWords?: boolean;
  wordSelectionMode?: WordSelectionMode;
  gridSize?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
}

export interface WordSearchResult {
  wordsFound: number;
  totalWords: number;
  accuracy: number;
  completedInSeconds: number;
  categoryName: string;
  /** Configured words that could not be placed on the grid (too long or no space). */
  skippedWords?: string[];
}

export type SudokuVariantId =
  | '4x4'
  | '4x4_irregular'
  | '5x5_irregular'
  | '6x6'
  | '6x6_irregular'
  | '7x7_irregular'
  | '8x8'
  | '8x8_irregular'
  | '9x9';

export interface SudokuConfig {
  variant?: SudokuVariantId;
  difficulty?: 'easy' | 'medium' | 'hard';
  timeLimitSeconds?: number;
}

export interface SudokuResult {
  variant: SudokuVariantId;
  movesCount: number;
  mistakesCount: number;
  hintsUsed: number;
  completedInSeconds: number;
  /** True when the puzzle was fully solved (not timed out or quit). */
  solved?: boolean;
}

/**
 * Leaderboard Specs
 */
/**
 * daily, weekly and monthly are rolling (the last 24 hours, 7 days, 30 days). today, this_week and
 * this_month are calendar periods that start at midnight in the app's time zone (weeks on Monday).
 */
export type LeaderboardPeriod = 'all_time' | 'daily' | 'weekly' | 'monthly' | 'today' | 'this_week' | 'this_month';
export type LeaderboardScope = 'global' | 'tenant' | 'game';

export interface LeaderboardEntry {
  rank: number;
  externalUserId: string;
  username?: string;
  /** The player's picture, if the host gave one. */
  avatarUrl?: string | null;
  score: number;
  achievedAt: string;
  gameId: string;
}

export interface Leaderboard {
  gameId?: string;
  contextId?: string;
  period: LeaderboardPeriod;
  /** For calendar periods: the zone the period was counted in, and when it started (ISO). */
  timeZone?: string;
  periodStart?: string;
  entries: LeaderboardEntry[];
  totalPlayers: number;
  /** Boards for a session: the player's own row, even outside `entries`; null if they have none. */
  you?: LeaderboardEntry | null;
  /** Whether solo scores in this game count here: always, as casual scores, or not at all. */
  soloRanking?: 'yes' | 'casual' | 'no';
  /** The board includes casual scores: checked, but a modified app could read hidden information. */
  casual?: boolean;
}

/**
 * Player Statistics
 */
export interface GamePlayerStats {
  gameId: string;
  gamesPlayed: number;
  gamesCompleted: number;
  totalScore: number;
  highestScore: number;
  averageScore: number;
  totalPlayTimeSeconds: number;
}

export interface PlayerStats {
  externalUserId: string;
  gamesPlayed: number;
  gamesCompleted: number;
  totalScore: number;
  averageScore: number;
  perGameStats: Record<string, GamePlayerStats>;
}

/**
 * Webhooks: POSTed to the tenant's webhook URL with a Sage-Signature header
 * (t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" keyed with the webhook secret>).
 */
export type WebhookEventType =
  | 'session.completed'
  | 'match.finished'
  | 'tournament.round_started'
  | 'tournament.finished'
  // Off until the app turns them on in the portal.
  | 'match.turn'
  | 'match.created'
  | 'match.cancelled'
  | 'match.aborted';

export interface WebhookEnvelope<TData = unknown> {
  id: string;
  type: WebhookEventType;
  tenantId: string;
  createdAt: string;
  data: TData;
}

export interface SessionCompletedData {
  sessionId: string;
  gameId: string;
  externalUserId: string;
  displayName: string | null;
  contextId: string | null;
  status: 'verified' | 'rejected';
  valid: boolean;
  score: number;
  durationMs: number;
  result: Record<string, unknown>;
  flags: string[];
  rejectCode: string | null;
  completedAt: string;
  /** How play ended; null when the result was rejected. */
  endedBy?: EndedBy | null;
}

/** Someone in a match webhook. */
export interface WebhookPlayer {
  externalUserId: string;
  displayName: string | null;
}

/** match.turn: whose move it is. Sent again with `reminder: true` when time is running out. */
export interface MatchTurnData {
  matchId: string;
  kind: 'turns';
  gameId: string;
  contextId: string | null;
  tournamentId: string | null;
  turn: WebhookPlayer & { seat: 0 | 1 };
  opponent: WebhookPlayer;
  /** Moves made so far. */
  seq: number;
  /** When the player to move loses on time (ISO); null for no limit. */
  deadline: string | null;
  reminder: boolean;
}

/** match.created: a player asked for a rematch, or a drawn knockout game is played again. */
export interface MatchCreatedData {
  matchId: string;
  kind: 'turns';
  gameId: string;
  contextId: string | null;
  tournamentId: string | null;
  rematchOf: string | null;
  /** externalUserId of the player who asked for the rematch; null when a drawn knockout game is played again, as nobody asked (2.7.1). */
  requestedBy: string | null;
  /** In seat order: the first moves first. */
  players: (WebhookPlayer & { seat: number })[];
  turnTimeoutSec: number | null;
  createdAt: string;
}

/** match.cancelled (the lobby ran out) and match.aborted (cut off part way): no result is kept. */
export interface MatchEndedEarlyData {
  matchId: string;
  kind: 'race' | 'turns';
  gameId: string;
  contextId: string | null;
  tournamentId: string | null;
  rematchOf: string | null;
  players: (WebhookPlayer & { status: string })[];
  reason: 'lobby_expired' | 'server_restart' | 'rules_changed' | 'tournament_cancelled';
  cancelledAt?: string;
  abortedAt?: string;
}

export * from './rules';
export * from './api';
export * from './realtime';
