import { definePlugin } from '@sagegames/react-headless';
import { snakesLaddersRules } from '@sagegames/game-snakes-ladders';
import { SnakesLaddersView } from '../games/SnakesLaddersView';

/** snakesLadders on its own, for apps that load each game when a player opens it (see lazyGames). */
export const snakesLadders = definePlugin({
  rules: snakesLaddersRules,
  title: 'Snakes and Ladders',
  instructions: 'Rules to come.',
  View: SnakesLaddersView,
});

export default snakesLadders;
