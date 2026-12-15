import { definePlugin } from '@sagegames/react-headless';
import { ludoRules } from '@sagegames/game-ludo';
import { LudoView } from '../games/LudoView';

/** ludo on its own, for apps that load each game when a player opens it (see lazyGames). */
export const ludo = definePlugin({
  rules: ludoRules,
  title: 'Ludo',
  instructions: 'Roll the die and move a token that many squares round the board; a six brings a token out of your yard. Land on a rival to send it home, and be first to get all four tokens to the centre.',
  View: LudoView,
});

export default ludo;
