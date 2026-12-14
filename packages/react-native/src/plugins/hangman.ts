import { definePlugin } from '@sagegames/react-headless';
import { hangmanRules } from '@sagegames/game-hangman';
import { HangmanView } from '../games/HangmanView';

/** hangman on its own, for apps that load each game when a player opens it (see lazyGames). */
export const hangman = definePlugin({
  rules: hangmanRules,
  title: 'Hangman',
  instructions: 'Rules to come.',
  View: HangmanView,
});

export default hangman;
