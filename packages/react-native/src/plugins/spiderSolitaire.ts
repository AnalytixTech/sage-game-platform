import { definePlugin } from '@sagegames/react-headless';
import { spiderSolitaireRules } from '@sagegames/game-spider-solitaire';
import { SpiderSolitaireView } from '../games/SpiderSolitaireView';

/** spiderSolitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const spiderSolitaire = definePlugin({
  rules: spiderSolitaireRules,
  title: 'Spider Solitaire',
  instructions: 'Rules to come.',
  View: SpiderSolitaireView,
});

export default spiderSolitaire;
