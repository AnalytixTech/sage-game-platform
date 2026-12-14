import { definePlugin } from '@sagegames/react-headless';
import { crosswordRules } from '@sagegames/game-crossword';
import { CrosswordView } from '../games/CrosswordView';

/** crossword on its own, for apps that load each game when a player opens it (see lazyGames). */
export const crossword = definePlugin({
  rules: crosswordRules,
  title: 'Crossword',
  instructions: 'Rules to come.',
  View: CrosswordView,
});

export default crossword;
