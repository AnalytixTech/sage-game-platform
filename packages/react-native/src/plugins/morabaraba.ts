import { definePlugin } from '@sagegames/react-headless';
import { morabarabaRules } from '@sagegames/game-morabaraba';
import { MorabarabaView } from '../games/MorabarabaView';

/** morabaraba on its own, for apps that load each game when a player opens it (see lazyGames). */
export const morabaraba = definePlugin({
  rules: morabarabaRules,
  title: "Morabaraba",
  instructions: "Place your twelve pieces, then move them along the lines. Three in a line is a mill and shoots a computer piece. With three pieces left you can fly to any point. Leave the computer with two pieces, or none that can move, to win.",
  View: MorabarabaView,
});

export default morabaraba;
