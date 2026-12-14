import { definePlugin } from '@sagegames/react-headless';
import { goRules } from '@sagegames/game-go';
import { GoView } from '../games/GoView';

/** go on its own, for apps that load each game when a player opens it (see lazyGames). */
export const go = definePlugin({
  rules: goRules,
  title: 'Go',
  instructions: 'Rules to come.',
  View: GoView,
});

export default go;
