import { definePlugin } from '@sagegames/react-headless';
import { ticTacToeRules } from '@sagegames/game-tic-tac-toe';
import { TicTacToeView } from '../games/TicTacToeView';

/** ticTacToe on its own, for apps that load each game when a player opens it (see lazyGames). */
export const ticTacToe = definePlugin({
  rules: ticTacToeRules,
  title: 'Tic-Tac-Toe',
  instructions: 'Rules to come.',
  View: TicTacToeView,
});

export default ticTacToe;
