import { definePlugin } from '@sagegames/react-headless';
import { fiveDiceRules } from '@sagegames/game-five-dice';
import { FiveDiceView } from '../games/FiveDiceView';

/** fiveDice on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fiveDice = definePlugin({
  rules: fiveDiceRules,
  title: 'Five Dice',
  instructions: 'Roll five dice up to three times a turn, holding the ones you want, then score them in one of thirteen boxes. Fill the card for the highest total.',
  View: FiveDiceView,
});

export default fiveDice;
