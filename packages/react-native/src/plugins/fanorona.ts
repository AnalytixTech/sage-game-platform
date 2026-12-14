import { definePlugin } from '@sagegames/react-headless';
import { fanoronaRules } from '@sagegames/game-fanorona';
import { FanoronaView } from '../games/FanoronaView';

/** fanorona on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fanorona = definePlugin({
  rules: fanoronaRules,
  title: "Fanorona",
  instructions: "Move a piece along a line to take by approach (landing next to a computer line) or withdrawal (moving away from one). Captures are compulsory, and a piece that captures may keep capturing in a new direction. Take every computer piece to win.",
  View: FanoronaView,
});

export default fanorona;
