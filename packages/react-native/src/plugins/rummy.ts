import { definePlugin } from '@sagegames/react-headless';
import { rummyRules } from '@sagegames/game-rummy';
import { RummyView } from '../games/RummyView';

/** rummy on its own, for apps that load each game when a player opens it (see lazyGames). */
export const rummy = definePlugin({
  rules: rummyRules,
  title: 'Rummy',
  instructions: 'Rules to come.',
  View: RummyView,
});

export default rummy;
