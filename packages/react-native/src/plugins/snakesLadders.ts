import { definePlugin } from '@sagegames/react-headless';
import { snakesLaddersRules } from '@sagegames/game-snakes-ladders';
import { SnakesLaddersView } from '../games/SnakesLaddersView';

/** snakesLadders on its own, for apps that load each game when a player opens it (see lazyGames). */
export const snakesLadders = definePlugin({
  rules: snakesLaddersRules,
  title: 'Snakes and Ladders',
  instructions: 'Roll the die to move your token along the numbered squares: a ladder’s foot carries you up, a snake’s head sends you down. First to reach square 100 wins.',
  View: SnakesLaddersView,
});

export default snakesLadders;
