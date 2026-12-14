import { definePlugin } from '@sagegames/react-headless';
import { xiangqiRules } from '@sagegames/game-xiangqi';
import { XiangqiView } from '../games/XiangqiView';

/** xiangqi on its own, for apps that load each game when a player opens it (see lazyGames). */
export const xiangqi = definePlugin({
  rules: xiangqiRules,
  title: 'Xiangqi',
  instructions: 'Rules to come.',
  View: XiangqiView,
});

export default xiangqi;
