import { definePlugin } from '@sagegames/react-headless';
import { fiveDiceRules } from '@sagegames/game-five-dice';
import { FiveDiceView } from '../games/FiveDiceView';

/** fiveDice on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fiveDice = definePlugin({
  rules: fiveDiceRules,
  title: 'Five Dice',
  instructions: 'Rules to come.',
  View: FiveDiceView,
});

export default fiveDice;
