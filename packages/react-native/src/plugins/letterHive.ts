import { definePlugin } from '@sagegames/react-headless';
import { letterHiveRules } from '@sagegames/game-letter-hive';
import { LetterHiveView } from '../games/LetterHiveView';

/** letterHive on its own, for apps that load each game when a player opens it (see lazyGames). */
export const letterHive = definePlugin({
  rules: letterHiveRules,
  title: 'Letter Hive',
  instructions: 'Rules to come.',
  View: LetterHiveView,
});

export default letterHive;
