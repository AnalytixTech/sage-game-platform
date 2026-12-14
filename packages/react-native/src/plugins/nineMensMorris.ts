import { definePlugin } from '@sagegames/react-headless';
import { nineMensMorrisRules } from '@sagegames/game-nine-mens-morris';
import { NineMensMorrisView } from '../games/NineMensMorrisView';

/** nineMensMorris on its own, for apps that load each game when a player opens it (see lazyGames). */
export const nineMensMorris = definePlugin({
  rules: nineMensMorrisRules,
  title: 'Nine Men\'s Morris',
  instructions: 'Rules to come.',
  View: NineMensMorrisView,
});

export default nineMensMorris;
