import { definePlugin } from '@sagegames/react-headless';
import { wordGridRules } from '@sagegames/game-word-grid';
import { WordGridView } from '../games/WordGridView';

/** wordGrid on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordGrid = definePlugin({
  rules: wordGridRules,
  title: 'Word Grid',
  instructions: 'Rules to come.',
  View: WordGridView,
});

export default wordGrid;
