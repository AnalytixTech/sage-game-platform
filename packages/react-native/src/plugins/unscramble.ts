import { definePlugin } from '@sagegames/react-headless';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { unscrambleRules } from '@sagegames/game-unscramble';
import { UnscrambleView } from '../games/UnscrambleView';

/** unscramble on its own, for apps that load each game when a player opens it (see lazyGames). */
export const unscramble = definePlugin({
  rules: unscrambleRules,
  title: 'Unscramble',
  instructions: 'Put the jumbled letters back in order to find each word before time runs out. Hints help, but cost points.',
  View: UnscrambleView,
  // Decode the word list during the intro, not on the first guess.
  prepare: preloadDictionary,
});

export default unscramble;
