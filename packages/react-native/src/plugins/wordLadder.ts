import { definePlugin } from '@sagegames/react-headless';
import { wordLadderRules } from '@sagegames/game-word-ladder';
import { WordLadderView } from '../games/WordLadderView';

/** wordLadder on its own, for apps that load each game when a player opens it (see lazyGames). */
export const wordLadder = definePlugin({
  rules: wordLadderRules,
  title: 'Word Ladder',
  instructions: 'Climb from the start word to the target, changing one letter at a time. Every rung must be a real word.',
  View: WordLadderView,
});

export default wordLadder;
