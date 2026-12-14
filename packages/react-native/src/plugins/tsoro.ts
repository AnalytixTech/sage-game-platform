import { definePlugin } from '@sagegames/react-headless';
import { tsoroRules } from '@sagegames/game-tsoro';
import { TsoroView } from '../games/TsoroView';

/** tsoro on its own, for apps that load each game when a player opens it (see lazyGames). */
export const tsoro = definePlugin({
  rules: tsoroRules,
  title: "Tsoro",
  instructions: "Pick one of your holes to sow its seeds anticlockwise around your two rows. Land in a full hole and you keep sowing. End in a full inner hole facing two full computer holes and you capture them. Leave the computer with no seeds to move to win.",
  View: TsoroView,
});

export default tsoro;
