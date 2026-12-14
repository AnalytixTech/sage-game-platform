import { definePlugin } from '@sagegames/react-headless';
import { numberTilesRules } from '@sagegames/game-number-tiles';
import { NumberTilesView } from '../games/NumberTilesView';

/** numberTiles on its own, for apps that load each game when a player opens it (see lazyGames). */
export const numberTiles = definePlugin({
  rules: numberTilesRules,
  title: 'Number Tiles',
  instructions: 'Rules to come.',
  View: NumberTilesView,
});

export default numberTiles;
