import { definePlugin } from '@sagegames/react-headless';
import { heartsRules } from '@sagegames/game-hearts';
import { HeartsView } from '../games/HeartsView';

/** hearts on its own, for apps that load each game when a player opens it (see lazyGames). */
export const hearts = definePlugin({
  rules: heartsRules,
  title: 'Hearts',
  instructions: 'Follow suit if you can and avoid taking hearts (1 point each) and the queen of spades (13). When someone reaches the target, the lowest score wins.',
  View: HeartsView,
});

export default hearts;
