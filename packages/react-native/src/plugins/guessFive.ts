import { definePlugin } from '@sagegames/react-headless';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { guessFiveRules } from '@sagegames/game-guess-five';
import { GuessFiveView } from '../games/GuessFiveView';

/** guessFive on its own, for apps that load each game when a player opens it (see lazyGames). */
export const guessFive = definePlugin({
  rules: guessFiveRules,
  title: 'Guess Five',
  instructions: 'Find the hidden five-letter word in six guesses. Blue tiles are letters in the right place, pink tiles are letters that belong elsewhere.',
  View: GuessFiveView,
  // Decode the word list during the intro, not on the first guess.
  prepare: preloadDictionary,
});

export default guessFive;
