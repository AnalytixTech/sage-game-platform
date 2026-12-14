import { definePlugin } from '@sagegames/react-headless';
import { ayoRules } from '@sagegames/game-ayo';
import { AyoView } from '../games/AyoView';

/** ayo on its own, for apps that load each game when a player opens it (see lazyGames). */
export const ayo = definePlugin({
  rules: ayoRules,
  title: 'Ayo Olopon',
  instructions: 'Pick one of your six pits to sow its seeds around the board. End in the computer\'s row making 2 or 3 to capture. Take more than 24 seeds to win.',
  View: AyoView,
});

export default ayo;
