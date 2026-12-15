import { definePlugin } from '@sagegames/react-headless';
import { dotsBoxesRules } from '@sagegames/game-dots-boxes';
import { DotsBoxesView } from '../games/DotsBoxesView';

/** dotsBoxes on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dotsBoxes = definePlugin({
  rules: dotsBoxesRules,
  title: 'Dots and Boxes',
  instructions: 'Take turns drawing a line between two dots. Draw the fourth side of a box to claim it and go again; most boxes wins.',
  View: DotsBoxesView,
});

export default dotsBoxes;
