import { definePlugin } from '@sagegames/react-headless';
import { chessRules } from '@sagegames/game-chess';
import { ChessView } from '../games/ChessView';

/** chess on its own, for apps that load each game when a player opens it (see lazyGames). */
export const chess = definePlugin({
  rules: chessRules,
  title: 'Chess',
  instructions: 'Rules to come.',
  View: ChessView,
});

export default chess;
