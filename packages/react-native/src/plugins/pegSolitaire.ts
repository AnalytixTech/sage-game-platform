import { definePlugin } from '@sagegames/react-headless';
import { pegSolitaireRules } from '@sagegames/game-peg-solitaire';
import { PegSolitaireView } from '../games/PegSolitaireView';

/** pegSolitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const pegSolitaire = definePlugin({
  rules: pegSolitaireRules,
  title: 'Peg Solitaire',
  instructions: 'Tap a peg, then the empty hole two steps away in a straight line, to jump over and remove the peg between. Keep jumping until only one peg is left.',
  View: PegSolitaireView,
});

export default pegSolitaire;
