import { definePlugin } from '@sagegames/react-headless';
import { mathCageRules } from '@sagegames/game-math-cage';
import { MathCageView } from '../games/MathCageView';

/** mathCage on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mathCage = definePlugin({
  rules: mathCageRules,
  title: 'Math Cage',
  instructions: 'Fill the grid so each number appears once in every row and column. The numbers in each cage must reach its target with the sign shown.',
  View: MathCageView,
});

export default mathCage;
