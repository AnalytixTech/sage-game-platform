import { definePlugin } from '@sagegames/react-headless';
import { daraRules } from '@sagegames/game-dara';
import { DaraView } from '../games/DaraView';

/** dara on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dara = definePlugin({
  rules: daraRules,
  title: 'Dara',
  instructions: 'Place your twelve pieces, then move one a step at a time. Make exactly three in a row to take any computer piece. Leave the computer with two pieces, or none that can move, to win.',
  View: DaraView,
});

export default dara;
