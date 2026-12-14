/**
 * v2 API response shapes shared by the SDK and the platform API.
 */

/** Credentials a host backend hands to its app for one game. */
export interface SessionCredentials {
  sessionId: string;
  sessionToken: string;
}

/** POST /v2/sessions (host) */
export interface CreateSessionV2Request {
  gameId: string;
  externalUserId: string;
  displayName?: string;
  /** Host-defined grouping for leaderboards, e.g. "dm:123" or "group:42". */
  contextId?: string;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface CreateSessionV2Response extends SessionCredentials {
  gameId: string;
  expiresAt: string;
  rulesVersion: number;
}

/** GET /v2/sessions/:id/play: everything the SDK needs to build the game locally. */
export interface PlayInfo {
  sessionId: string;
  gameId: string;
  rulesVersion: number;
  seed: string;
  config: Record<string, unknown>;
  status: 'created' | 'active' | 'paused' | 'completed' | 'expired';
  displayName: string | null;
  contextId: string | null;
  expiresAt: string;
  startedAt: string | null;
  serverNow: string;
}

/** POST /v2/sessions/:id/complete: the server's verdict after replaying the action log. */
export interface CompletionResult<TResult = Record<string, unknown>> {
  sessionId: string;
  gameId: string;
  /** 'rejected' means the log could not have come from an honest client. */
  status: 'verified' | 'rejected';
  /** Counts on leaderboards (verified, no plausibility flags, not a test key). */
  valid: boolean;
  score: number;
  durationMs: number;
  result: TResult;
  flags: string[];
  rejectCode: string | null;
  /** All-time rank in the session's context (or game) when valid. */
  rank: number | null;
  completedAt: string;
  /** Streak, XP and new badges from this game; null for practice and test games. */
  progress?: ProgressGain | null;
}

/** A badge, from the game's rules or the platform's own (streaks, first game…). */
export interface Achievement {
  id: string;
  name: string;
  description: string;
  /** Null for platform badges. */
  gameId: string | null;
}

/** What one game added to the player's progress. */
export interface ProgressGain {
  /** Days in a row with at least one counted game, in the app's time zone. */
  streak: number;
  bestStreak: number;
  xp: number;
  xpGained: number;
  level: number;
  levelUp: boolean;
  xpToNextLevel: number;
  /** A new highest score in this game. */
  personalBest: boolean;
  /** Badges earned for the first time. */
  achievements: Achievement[];
}

/** GET /v2/users/:externalUserId/progress */
export interface PlayerProgress {
  externalUserId: string;
  streak: number;
  bestStreak: number;
  lastPlayDay: string | null;
  xp: number;
  level: number;
  xpToNextLevel: number;
  achievements: Array<Achievement & { earnedAt: string; sessionId: string | null }>;
}

export interface ApiErrorBody {
  error: string;
  code?: string;
  details?: unknown;
}
