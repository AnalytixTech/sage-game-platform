import { definePlugin } from '@sagegames/react-headless';
import { numberTilesRules } from '@sagegames/game-number-tiles';
import { NumberTilesView } from '../games/NumberTilesView';

/** numberTiles on its own, for apps that load each game when a player opens it (see lazyGames). */
export const numberTiles = definePlugin({
  rules: numberTilesRules,
  title: 'Number Tiles',
  instructions: 'Lay runs of one colour and groups of one number from your rack, add to the sets on the table or rebuild them, and draw when you can’t play. Empty your rack first to win.',
  View: NumberTilesView,
});

export default numberTiles;
