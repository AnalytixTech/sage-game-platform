import { definePlugin } from '@sagegames/react-headless';
import { ludoRules } from '@sagegames/game-ludo';
import { LudoView } from '../games/LudoView';

/** ludo on its own, for apps that load each game when a player opens it (see lazyGames). */
export const ludo = definePlugin({
  rules: ludoRules,
  title: 'Ludo',
  instructions: 'Rules to come.',
  View: LudoView,
});

export default ludo;
