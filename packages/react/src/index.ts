// Shared provider, hooks, theme and types
export * from '@sagegames/react-headless';
export { SageGameClient, SageApiError } from '@sagegames/core';
export type { LauncherEvent, LauncherState, MatchSeat, MatchState, PendingStore, TurnState } from '@sagegames/core';
export type { ChallengeView, CompletionResult, SessionChallenge, SessionCredentials, Leaderboard, Game, MatchStanding, MatchView, ProgressGain, PlayerProgress, TurnMatchView } from '@sagegames/types';

// Web UI
export * from './components';
export * from './match';
export * from './turn';
export * from './review';
export { TournamentBracket } from './tournament';
export type { TournamentBracketProps } from './tournament';
export { HowToPlay } from './guide';
export { ChallengeCard, PracticeToggle, ProgressCard, ShareButton } from './progress';
export * from './games';

// Building blocks for custom game views and slots: <ui.Button/>, <ui.Surface/>, ui.useMotion()…
export * as ui from './ui';
