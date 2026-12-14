import { definePlugin } from '@sagegames/react-headless';
import { crazyEightsRules } from '@sagegames/game-crazy-eights';
import { CrazyEightsView } from '../games/CrazyEightsView';

/** crazyEights on its own, for apps that load each game when a player opens it (see lazyGames). */
export const crazyEights = definePlugin({
  rules: crazyEightsRules,
  title: 'Crazy Eights',
  instructions: 'Rules to come.',
  View: CrazyEightsView,
});

export default crazyEights;
