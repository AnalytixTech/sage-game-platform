import { definePlugin } from '@sagegames/react-headless';
import { slidingPuzzleRules } from '@sagegames/game-sliding-puzzle';
import { SlidingPuzzleView } from '../games/SlidingPuzzleView';

/** slidingPuzzle on its own, for apps that load each game when a player opens it (see lazyGames). */
export const slidingPuzzle = definePlugin({
  rules: slidingPuzzleRules,
  title: 'Sliding Puzzle',
  instructions: 'Rules to come.',
  View: SlidingPuzzleView,
});

export default slidingPuzzle;
