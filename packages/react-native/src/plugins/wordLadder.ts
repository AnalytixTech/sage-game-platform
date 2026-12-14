import { definePlugin } from '@sagegames/react-headless';
import { wordLadderRules } from '@sagegames/game-word-ladder';
import { WordLadderView } from '../games/WordLadderView';

/** wordLadder on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordLadder = definePlugin({
  rules: wordLadderRules,
  title: 'Word Ladder',
  instructions: 'Rules to come.',
  View: WordLadderView,
});

export default wordLadder;
