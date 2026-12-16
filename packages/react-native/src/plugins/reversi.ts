import { definePlugin } from '@sagegames/react-headless';
import { reversiRules } from '@sagegames/game-reversi';
import { ReversiView } from '../games/ReversiView';

/** reversi on its own, for apps that load each game when a player opens it (see lazyGames). */
export const reversi = definePlugin({
  rules: reversiRules,
  title: 'Reversi',
  instructions: 'Place a disc so that a line of the other colour sits between it and one of yours: those discs turn over. Most discs when neither side can move wins.',
  View: ReversiView,
});

export default reversi;
