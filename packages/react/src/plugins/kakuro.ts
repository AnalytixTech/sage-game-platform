import { definePlugin } from '@sagegames/react-headless';
import { kakuroRules } from '@sagegames/game-kakuro';
import { KakuroView } from '../games/kakuro';

/** kakuro on its own, for apps that load each game when a player opens it (see lazyGames). */
export const kakuro = definePlugin({
  rules: kakuroRules,
  title: 'Kakuro',
  instructions: 'Rules to come.',
  View: KakuroView,
});

export default kakuro;
