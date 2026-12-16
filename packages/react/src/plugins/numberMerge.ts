import { definePlugin } from '@sagegames/react-headless';
import { numberMergeRules } from '@sagegames/game-number-merge';
import { NumberMergeView } from '../games/numberMerge';

/** numberMerge on its own, for apps that load each game when a player opens it (see lazyGames). */
export const numberMerge = definePlugin({
  rules: numberMergeRules,
  title: 'Number Merge',
  instructions: 'Swipe or use the arrow keys to slide the tiles. Equal numbers merge and double; make the target tile to win.',
  View: NumberMergeView,
});

export default numberMerge;
