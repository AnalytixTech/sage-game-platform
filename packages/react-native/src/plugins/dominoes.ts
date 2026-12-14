import { definePlugin } from '@sagegames/react-headless';
import { dominoesRules } from '@sagegames/game-dominoes';
import { DominoesView } from '../games/DominoesView';

/** dominoes on its own, for apps that load each game when a player opens it (see lazyGames). */
export const dominoes = definePlugin({
  rules: dominoesRules,
  title: 'Dominoes',
  instructions: 'Rules to come.',
  View: DominoesView,
});

export default dominoes;
