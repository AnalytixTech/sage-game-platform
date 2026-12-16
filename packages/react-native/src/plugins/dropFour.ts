import { definePlugin } from '@sagegames/react-headless';
import { dropFourRules } from '@sagegames/game-drop-four';
import { DropFourView } from '../games/DropFourView';

/** dropFour on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dropFour = definePlugin({
  rules: dropFourRules,
  title: 'Drop Four',
  instructions: 'Take turns dropping discs into the columns; each falls to the lowest free cell. The first to line up four across, down or diagonally wins.',
  View: DropFourView,
});

export default dropFour;
