import { definePlugin } from '@sagegames/react-headless';
import { chessRules } from '@sagegames/game-chess';
import { ChessView } from '../games/ChessView';

/** chess on its own, for apps that load each game when a player opens it (see lazyGames). */
export const chess = definePlugin({
  rules: chessRules,
  title: 'Chess',
  instructions: 'Tap a piece, then the square it moves to. Checkmate the other king to win: attack it so it has no safe square and no way to block or take the attacker.',
  View: ChessView,
});

export default chess;
