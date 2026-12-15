import { definePlugin } from '@sagegames/react-headless';
import { goRules } from '@sagegames/game-go';
import { GoView } from '../games/GoView';

/** go on its own, for apps that load each game when a player opens it (see lazyGames). */
export const go = definePlugin({
  rules: goRules,
  title: 'Go',
  instructions: 'Take turns placing stones to surround empty points and capture stones with no liberties left. Two passes end the game; the bigger area wins.',
  View: GoView,
});

export default go;
