import { definePlugin } from '@sagegames/react-headless';
import { wordSearchRules } from '@sagegames/game-word-search';
import { WordSearchView } from '../games/WordSearchView';

/** wordSearch on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordSearch = definePlugin({
  rules: wordSearchRules,
  title: 'Word Search',
  instructions: 'Find every word hidden in the grid. Drag across a word, or tap its first and last letters.',
  View: WordSearchView,
  input: 'drag',
});

export default wordSearch;
