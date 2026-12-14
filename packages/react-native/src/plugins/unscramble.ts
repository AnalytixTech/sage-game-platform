import { definePlugin } from '@sagegames/react-headless';
import { unscrambleRules } from '@sagegames/game-unscramble';
import { UnscrambleView } from '../games/UnscrambleView';

/** unscramble on its own, for apps that load each game when a player opens it (see lazyGames). */
export const unscramble = definePlugin({
  rules: unscrambleRules,
  title: 'Unscramble',
  instructions: 'Rules to come.',
  View: UnscrambleView,
});

export default unscramble;
