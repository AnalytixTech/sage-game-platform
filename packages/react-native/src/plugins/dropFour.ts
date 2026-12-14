import { definePlugin } from '@sagegames/react-headless';
import { dropFourRules } from '@sagegames/game-drop-four';
import { DropFourView } from '../games/DropFourView';

/** dropFour on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dropFour = definePlugin({
  rules: dropFourRules,
  title: 'Drop Four',
  instructions: 'Rules to come.',
  View: DropFourView,
});

export default dropFour;
