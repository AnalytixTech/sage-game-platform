// Shared provider, hooks, theme and types
export * from '@sagegames/react-headless';
export { SageGameClient, SageApiError } from '@sagegames/core';
export type { LauncherEvent, LauncherState, MatchSeat, MatchState, PendingStore, TurnState } from '@sagegames/core';
export type { CompletionResult, SessionCredentials, Leaderboard, Game, MatchStanding, MatchView, TurnMatchView } from '@sagegames/types';

// React Native UI
export * from './GameLauncher';
export * from './MatchLauncher';
export * from './TurnGame';
export { TournamentBracket } from './TournamentBracket';
export type { TournamentBracketProps } from './TournamentBracket';
export * from './GamePreview';
export { HowToPlay } from './HowToPlay';
export * from './GameCatalog';
export { LeaderboardList, ResultView } from './ui/ResultView';
export { ChallengeCard, PracticeToggle, ProgressCard, ShareButton } from './ui/ProgressViews';
export { ReviewView } from './ui/ReviewView';
export type { RenderReview, ReviewInfo } from './ui/ReviewView';
export * from './games';

// Building blocks for custom game views and slots: <ui.Button/>, <ui.Surface/>, ui.useMotion()…
export * as ui from './ui/primitives';
export { TileArt } from './ui/TileArt';
