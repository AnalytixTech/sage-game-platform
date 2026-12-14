import { definePlugin } from '@sagegames/react-headless';
import { solitaireRules } from '@sagegames/game-solitaire';
import { SolitaireView } from '../games/SolitaireView';

/** solitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const solitaire = definePlugin({
  rules: solitaireRules,
  title: 'Solitaire',
  instructions: 'Rules to come.',
  View: SolitaireView,
});

export default solitaire;
