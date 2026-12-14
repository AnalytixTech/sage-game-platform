import { definePlugin } from '@sagegames/react-headless';
import { preloadDictionary, wordRushRules } from '@sagegames/game-word-rush';
import { WordRushView } from '../games/WordRushView';

/** wordRush on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordRush = definePlugin({
  rules: wordRushRules,
  title: 'Word Rush',
  instructions: 'Make words of 3+ letters from touching tiles before time runs out. Longer words score more.',
  View: WordRushView,
  input: 'drag',
  // Decode the 115k-word list during the intro, not on the first submit mid-round.
  prepare: preloadDictionary,
});

export default wordRush;
