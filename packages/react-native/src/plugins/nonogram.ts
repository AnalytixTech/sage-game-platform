import { definePlugin } from '@sagegames/react-headless';
import { nonogramRules } from '@sagegames/game-nonogram';
import { NonogramView } from '../games/NonogramView';

/** nonogram on its own, for apps that load each game when a player opens it (see lazyGames). */
export const nonogram = definePlugin({
  rules: nonogramRules,
  title: 'Nonogram',
  instructions: 'The numbers by each row and column give the runs of filled cells in that line. Fill the right cells to reveal the hidden picture.',
  View: NonogramView,
});

export default nonogram;
