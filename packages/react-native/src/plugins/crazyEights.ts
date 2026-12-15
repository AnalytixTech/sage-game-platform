import { definePlugin } from '@sagegames/react-headless';
import { crazyEightsRules } from '@sagegames/game-crazy-eights';
import { CrazyEightsView } from '../games/CrazyEightsView';

/** crazyEights on its own, for apps that load each game when a player opens it (see lazyGames). */
export const crazyEights = definePlugin({
  rules: crazyEightsRules,
  title: 'Crazy Eights',
  instructions: 'Play a card that matches the top card’s suit or rank; an eight is wild and names the next suit. Can’t play? Draw from the stock. Empty your hand first to win.',
  View: CrazyEightsView,
});

export default crazyEights;
