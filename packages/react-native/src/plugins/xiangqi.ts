import { definePlugin } from '@sagegames/react-headless';
import { xiangqiRules } from '@sagegames/game-xiangqi';
import { XiangqiView } from '../games/XiangqiView';

/** xiangqi on its own, for apps that load each game when a player opens it (see lazyGames). */
export const xiangqi = definePlugin({
  rules: xiangqiRules,
  title: 'Xiangqi',
  instructions: 'Tap a piece, then the point it moves to. Trap the other general so it can’t escape, or leave the other side with no legal move.',
  View: XiangqiView,
});

export default xiangqi;
