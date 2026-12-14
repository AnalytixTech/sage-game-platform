import { definePlugin } from '@sagegames/react-headless';
import { nonogramRules } from '@sagegames/game-nonogram';
import { NonogramView } from '../games/NonogramView';

/** nonogram on its own, for apps that load each game when a player opens it (see lazyGames). */
export const nonogram = definePlugin({
  rules: nonogramRules,
  title: 'Nonogram',
  instructions: 'Rules to come.',
  View: NonogramView,
});

export default nonogram;
