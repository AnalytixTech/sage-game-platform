import { definePlugin } from '@sagegames/react-headless';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { wordGridRules } from '@sagegames/game-word-grid';
import { WordGridView } from '../games/WordGridView';

/** wordGrid on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordGrid = definePlugin({
  rules: wordGridRules,
  title: 'Word Grid',
  instructions: 'Lay tiles in a row or column to make words that join the board, and score more than the computer. Tinted squares double or triple letters and words.',
  View: WordGridView,
  // Decode the word list during the intro, not on the first play.
  prepare: preloadDictionary,
});

export default wordGrid;
