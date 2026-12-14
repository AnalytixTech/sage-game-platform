import { definePlugin } from '@sagegames/react-headless';
import { guessFiveRules } from '@sagegames/game-guess-five';
import { GuessFiveView } from '../games/GuessFiveView';

/** guessFive on its own, for apps that load each game when a player opens it (see lazyGames). */
export const guessFive = definePlugin({
  rules: guessFiveRules,
  title: 'Guess Five',
  instructions: 'Rules to come.',
  View: GuessFiveView,
});

export default guessFive;
