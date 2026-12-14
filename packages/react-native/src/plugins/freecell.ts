import { definePlugin } from '@sagegames/react-headless';
import { freecellRules } from '@sagegames/game-freecell';
import { FreecellView } from '../games/FreecellView';

/** freecell on its own, for apps that load each game when a player opens it (see lazyGames). */
export const freecell = definePlugin({
  rules: freecellRules,
  title: 'FreeCell',
  instructions: 'Rules to come.',
  View: FreecellView,
});

export default freecell;
