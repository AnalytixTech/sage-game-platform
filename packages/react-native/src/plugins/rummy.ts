import { definePlugin } from '@sagegames/react-headless';
import { rummyRules } from '@sagegames/game-rummy';
import { RummyView } from '../games/RummyView';

/** rummy on its own, for apps that load each game when a player opens it (see lazyGames). */
export const rummy = definePlugin({
  rules: rummyRules,
  title: 'Rummy',
  instructions: 'Draw from the stock or take the top discard, lay down sets and runs or add to melds on the table, then discard one card. Go out first to score the cards left in the other hand.',
  View: RummyView,
});

export default rummy;
