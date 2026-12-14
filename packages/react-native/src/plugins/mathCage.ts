import { definePlugin } from '@sagegames/react-headless';
import { mathCageRules } from '@sagegames/game-math-cage';
import { MathCageView } from '../games/MathCageView';

/** mathCage on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mathCage = definePlugin({
  rules: mathCageRules,
  title: 'Math Cage',
  instructions: 'Rules to come.',
  View: MathCageView,
});

export default mathCage;
