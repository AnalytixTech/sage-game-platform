import { definePlugin } from '@sagegames/react-headless';
import { kakuroRules } from '@sagegames/game-kakuro';
import { KakuroView } from '../games/KakuroView';

/** kakuro on its own, for apps that load each game when a player opens it (see lazyGames). */
export const kakuro = definePlugin({
  rules: kakuroRules,
  title: 'Kakuro',
  instructions: 'Fill the white cells with digits 1 to 9 so each run adds up to the clue at its start. A digit can’t repeat within a run.',
  View: KakuroView,
});

export default kakuro;
