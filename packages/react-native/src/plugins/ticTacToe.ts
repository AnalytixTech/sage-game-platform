import { definePlugin } from '@sagegames/react-headless';
import { ticTacToeRules } from '@sagegames/game-tic-tac-toe';
import { TicTacToeView } from '../games/TicTacToeView';

/** ticTacToe on its own, for apps that load each game when a player opens it (see lazyGames). */
export const ticTacToe = definePlugin({
  rules: ticTacToeRules,
  title: 'Tic-Tac-Toe',
  instructions: 'Tap a square to place your cross; the computer answers with a ring. Three in a row across, down or corner to corner wins.',
  View: TicTacToeView,
});

export default ticTacToe;
