import { definePlugin } from '@sagegames/react-headless';
import { freecellRules } from '@sagegames/game-freecell';
import { FreecellView } from '../games/freecell';

/** freecell on its own, for apps that load each game when a player opens it (see lazyGames). */
export const freecell = definePlugin({
  rules: freecellRules,
  title: 'FreeCell',
  instructions: 'Every card is face up: build the four foundations up by suit from ace to king. Stack the columns down in alternating colours and park cards in the free cells; tap or drag a card to move it.',
  View: FreecellView,
  input: 'drag',
});

export default freecell;
