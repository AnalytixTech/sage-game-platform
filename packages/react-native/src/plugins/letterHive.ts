import { definePlugin } from '@sagegames/react-headless';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { letterHiveRules } from '@sagegames/game-letter-hive';
import { LetterHiveView } from '../games/LetterHiveView';

/** letterHive on its own, for apps that load each game when a player opens it (see lazyGames). */
export const letterHive = definePlugin({
  rules: letterHiveRules,
  title: 'Letter Hive',
  instructions: 'Make words of four or more letters from the hive, always using the centre letter, and climb the ranks to your goal.',
  View: LetterHiveView,
  // Decode the word list during the intro, not on the first word.
  prepare: preloadDictionary,
});

export default letterHive;
