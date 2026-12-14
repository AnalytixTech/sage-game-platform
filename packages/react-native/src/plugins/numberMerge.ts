import { definePlugin } from '@sagegames/react-headless';
import { numberMergeRules } from '@sagegames/game-number-merge';
import { NumberMergeView } from '../games/NumberMergeView';

/** numberMerge on its own, for apps that load each game when a player opens it (see lazyGames). */
export const numberMerge = definePlugin({
  rules: numberMergeRules,
  title: 'Number Merge',
  instructions: 'Rules to come.',
  View: NumberMergeView,
});

export default numberMerge;
