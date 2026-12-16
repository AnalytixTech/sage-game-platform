import { definePlugin } from '@sagegames/react-headless';
import { slidingPuzzleRules } from '@sagegames/game-sliding-puzzle';
import { SlidingPuzzleView } from '../games/SlidingPuzzleView';

/** slidingPuzzle on its own, for apps that load each game when a player opens it (see lazyGames). */
export const slidingPuzzle = definePlugin({
  rules: slidingPuzzleRules,
  title: 'Sliding Puzzle',
  instructions: 'Tap a tile in line with the gap to slide it, along with any tiles between, and keep sliding tiles until they are back in order with the gap in the bottom right corner.',
  View: SlidingPuzzleView,
});

export default slidingPuzzle;
