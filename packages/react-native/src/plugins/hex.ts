import { definePlugin } from '@sagegames/react-headless';
import { hexRules } from '@sagegames/game-hex';
import { HexView } from '../games/HexView';

/** hex on its own, for apps that load each game when a player opens it (see lazyGames). */
export const hex = definePlugin({
  rules: hexRules,
  title: 'Hex',
  instructions: 'Rules to come.',
  View: HexView,
});

export default hex;
