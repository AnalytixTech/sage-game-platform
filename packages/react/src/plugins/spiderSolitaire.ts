import { definePlugin } from '@sagegames/react-headless';
import { spiderSolitaireRules } from '@sagegames/game-spider-solitaire';
import { SpiderSolitaireView } from '../games/spiderSolitaire';

/** spiderSolitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const spiderSolitaire = definePlugin({
  rules: spiderSolitaireRules,
  title: 'Spider Solitaire',
  instructions: 'Build eight runs of one suit from king down to ace to clear the table. Put any card on one a rank higher; cards of one suit in order move together. Tap or drag to move, and tap the stock to deal a card onto every column.',
  View: SpiderSolitaireView,
  input: 'drag',
});

export default spiderSolitaire;
