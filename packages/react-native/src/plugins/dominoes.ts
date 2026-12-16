import { definePlugin } from '@sagegames/react-headless';
import { dominoesRules } from '@sagegames/game-dominoes';
import { DominoesView } from '../games/DominoesView';

/** dominoes on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dominoes = definePlugin({
  rules: dominoesRules,
  title: 'Dominoes',
  instructions: 'Play a tile that matches an open end of the line; draw or pass when nothing fits. Empty your hand first to score the pips the computer is left holding.',
  View: DominoesView,
});

export default dominoes;
