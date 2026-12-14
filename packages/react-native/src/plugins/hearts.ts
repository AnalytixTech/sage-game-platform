import { definePlugin } from '@sagegames/react-headless';
import { heartsRules } from '@sagegames/game-hearts';
import { HeartsView } from '../games/HeartsView';

/** hearts on its own, for apps that load each game when a player opens it (see lazyGames). */
export const hearts = definePlugin({
  rules: heartsRules,
  title: 'Hearts',
  instructions: 'Rules to come.',
  View: HeartsView,
});

export default hearts;
