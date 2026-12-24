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
  /** The player's picture (https), shown beside their name on boards and in lobbies. */
  avatarUrl?: string | null;
  /** Host-defined grouping for leaderboards, e.g. "dm:123" or "group:42". */
  contextId?: string;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  /** 'daily': today's daily challenge for the game (leave config out). */
  challenge?: 'daily';
  /** Play a "beat my score" (or daily) challenge by id (leave config out). */
  challengeId?: string;
  /** False for practice: kept, never ranked, earns no progress. */
  ranked?: boolean;
}

export interface CreateSessionV2Response extends SessionCredentials {
  challengeId?: string;
  gameId: string;
  expiresAt: string;
  rulesVersion: number;
}

/**
 * Why a result doesn't count on its game's leaderboard:
 * - 'practice': the player chose practice;
 * - 'hidden_information': a solo game that leaves hidden information on the device, in an app that
 *   doesn't show casual scores;
 * - 'flagged': accepted, but the timing or play looked implausible;
 * - 'late': arrived too late for its play time to be checked (the phone was offline); it still
 *   earns streak and XP;
 * - 'challenge': counts on its challenge's own board instead;
 * - 'rejected': the result was not accepted;
 * - 'test': played with a test key.
 */
export type UnrankedReason = 'practice' | 'hidden_information' | 'flagged' | 'late' | 'challenge' | 'rejected' | 'test';

/** How play ended: the game was finished, the player left early, or time ran out. */
export type EndedBy = 'completed' | 'quit' | 'timeout';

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
  /** Whether an accepted result will count on the game's leaderboard. */
  ranked?: boolean;
  /** It counts as a casual score: checked, but a modified app could read hidden information. */
  casual?: boolean;
  /** Why it won't count, or null. */
  unrankedReason?: UnrankedReason | null;
  /** A practice game: checked and kept, but not ranked and earns no progress. */
  practice?: boolean;
  /** The daily or "beat my score" challenge this game plays. */
  challengeId?: string | null;
  /** The app has a challenge link address set, so "Challenge a friend" works with no `share` prop. */
  challengeLinks?: boolean;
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
  /**
   * The player's all-time rank in the session's context (or game) when valid. If `ranked` is
   * false, it comes from an earlier game.
   */
  rank: number | null;
  /** Whether this result counts on the game's leaderboard (absent from older servers). */
  ranked?: boolean;
  /** It counts as a casual score: checked, but a modified app could read hidden information. */
  casual?: boolean;
  /** Why it doesn't count, or null. */
  unrankedReason?: UnrankedReason | null;
  completedAt: string;
  /** Streak, XP and new badges from this game; null for practice, test, flagged and rejected games. */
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

/** A daily or "beat my score" challenge. The seed is never sent. */
export interface ChallengeView {
  challengeId: string;
  kind: 'daily' | 'friend';
  gameId: string;
  /** Daily: the day in the app's time zone (YYYY-MM-DD). */
  day: string | null;
  /** Beat my score: the score to beat. */
  targetScore: number | null;
  createdBy: { externalUserId: string; displayName: string | null; avatarUrl?: string | null } | null;
  config: Record<string, unknown>;
  expiresAt: string | null;
  /**
   * Beat my score: the short link to share (it shows a preview, then opens your app's challenge
   * link address). Null or absent until the app sets that address in the portal.
   */
  shareUrl?: string | null;
}

export interface ChallengeEntry {
  rank: number;
  externalUserId: string;
  displayName: string | null;
  avatarUrl?: string | null;
  score: number;
  durationMs: number;
  completedAt: string;
}

/** GET /v2/challenges/:id/leaderboard */
export interface ChallengeBoard {
  challenge: ChallengeView;
  entries: ChallengeEntry[];
}

/** GET /v2/sessions/:id/challenge: the challenge, its board and where the player stands. */
export interface SessionChallenge extends ChallengeBoard {
  you: ChallengeEntry | null;
  /** Beat my score: whether this game beat the target (null before it ends). */
  beat: boolean | null;
}

/** GET and PATCH /v2/users/:externalUserId: a player's current name and picture. */
export interface PlayerProfile {
  externalUserId: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ApiErrorBody {
  error: string;
  code?: string;
  details?: unknown;
}

/** A tournament: a knockout or a league of Play a friend games (GET /v2/sessions/:id/tournament). */
export interface TournamentView {
  tournamentId: string;
  name: string;
  gameId: string;
  format: 'knockout' | 'league';
  status: 'open' | 'running' | 'finished' | 'cancelled';
  config: Record<string, unknown>;
  contextId: string | null;
  maxPlayers: number;
  roundHours: number;
  currentRound: number;
  totalRounds: number | null;
  startsAt: string | null;
  finishedAt: string | null;
  winner: string | null;
  players: {
    rank: number;
    externalUserId: string;
    displayName: string | null;
    avatarUrl?: string | null;
    seed: number;
    points: number;
    wins: number;
    draws: number;
    losses: number;
    eliminatedRound: number | null;
  }[];
  games: {
    round: number;
    slot: number;
    players: [string | null, string | null];
    matchId: string | null;
    winner: string | null;
    status: 'pending' | 'playing' | 'finished' | 'bye' | 'forfeit';
    dueAt: string | null;
  }[];
}
