import { definePlugin } from '@sagegames/react-headless';
import { fiveInARowRules } from '@sagegames/game-five-in-a-row';
import { FiveInARowView } from '../games/FiveInARowView';

/** fiveInARow on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fiveInARow = definePlugin({
  rules: fiveInARowRules,
  title: 'Five in a Row',
  instructions: 'Take turns placing stones where the lines cross. The first to make an unbroken line of five across, down or diagonally wins.',
  View: FiveInARowView,
});

export default fiveInARow;
