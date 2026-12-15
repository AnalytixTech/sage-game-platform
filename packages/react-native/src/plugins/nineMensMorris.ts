import { definePlugin } from '@sagegames/react-headless';
import { nineMensMorrisRules } from '@sagegames/game-nine-mens-morris';
import { NineMensMorrisView } from '../games/NineMensMorrisView';

/** nine-mens-morris on its own, for apps that load each game when a player opens it (see lazyGames). */
export const nineMensMorris = definePlugin({
  rules: nineMensMorrisRules,
  title: "Nine Men's Morris",
  instructions: 'Place your nine pieces, then move them along the lines. Three in a line is a mill and removes a computer piece. Leave the computer with two pieces, or none that can move, to win.',
  View: NineMensMorrisView,
});

export default nineMensMorris;
