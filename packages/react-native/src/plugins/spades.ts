import { definePlugin } from '@sagegames/react-headless';
import { spadesRules } from '@sagegames/game-spades';
import { SpadesView } from '../games/SpadesView';

/** spades on its own, for apps that load each game when a player opens it (see lazyGames). */
export const spades = definePlugin({
  rules: spadesRules,
  title: 'Spades',
  instructions: 'Bid the tricks you expect to take, then follow suit; spades beat every other suit. With your partner, make your bids and be first to the target score.',
  View: SpadesView,
});

export default spades;
