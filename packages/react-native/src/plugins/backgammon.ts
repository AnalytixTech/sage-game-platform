import { definePlugin } from '@sagegames/react-headless';
import { backgammonRules } from '@sagegames/game-backgammon';
import { BackgammonView } from '../games/BackgammonView';

/** backgammon on its own, for apps that load each game when a player opens it (see lazyGames). */
export const backgammon = definePlugin({
  rules: backgammonRules,
  title: 'Backgammon',
  instructions: 'Rules to come.',
  View: BackgammonView,
});

export default backgammon;
