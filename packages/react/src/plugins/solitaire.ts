import { definePlugin } from '@sagegames/react-headless';
import { solitaireRules } from '@sagegames/game-solitaire';
import { SolitaireView } from '../games/solitaire';

/** solitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const solitaire = definePlugin({
  rules: solitaireRules,
  title: 'Solitaire',
  instructions: 'Build the four foundations up by suit from ace to king. In the seven columns, stack cards down in alternating colours; tap or drag a card to move it, and tap the stock for more.',
  View: SolitaireView,
  input: 'drag',
});

export default solitaire;
