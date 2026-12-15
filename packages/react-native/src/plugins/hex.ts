import { definePlugin } from '@sagegames/react-headless';
import { hexRules } from '@sagegames/game-hex';
import { HexView } from '../games/HexView';

/** hex on its own, for apps that load each game when a player opens it (see lazyGames). */
export const hex = definePlugin({
  rules: hexRules,
  title: 'Hex',
  instructions: 'Take turns placing a stone on any empty cell. Join your two edges, top and bottom, with an unbroken chain before the computer joins left and right.',
  View: HexView,
});

export default hex;
