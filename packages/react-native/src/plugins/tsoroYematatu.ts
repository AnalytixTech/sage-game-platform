import { definePlugin } from '@sagegames/react-headless';
import { tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { TsoroYematatuView } from '../games/TsoroYematatuView';

/** tsoroYematatu on its own, for apps that load each game when a player opens it (see lazyGames). */
export const tsoroYematatu = definePlugin({
  rules: tsoroYematatuRules,
  title: 'Tsoro Yematatu',
  instructions: 'Place your three pieces on the triangle, then move one along a line or jump over any piece to an empty point. Get three in a line to win.',
  View: TsoroYematatuView,
});

export default tsoroYematatu;
