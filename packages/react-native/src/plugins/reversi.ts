import { definePlugin } from '@sagegames/react-headless';
import { reversiRules } from '@sagegames/game-reversi';
import { ReversiView } from '../games/ReversiView';

/** reversi on its own, for apps that load each game when a player opens it (see lazyGames). */
export const reversi = definePlugin({
  rules: reversiRules,
  title: 'Reversi',
  instructions: 'Rules to come.',
  View: ReversiView,
});

export default reversi;
