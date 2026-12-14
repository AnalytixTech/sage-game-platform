import { definePlugin } from '@sagegames/react-headless';
import { whotRules } from '@sagegames/game-whot';
import { WhotView } from '../games/WhotView';

/** whot on its own, for apps that load each game when a player opens it (see lazyGames). */
export const whot = definePlugin({
  rules: whotRules,
  title: 'Naija Whot',
  instructions: "Play a card that matches the top card's shape or number. 1 is Hold On, 2 is Pick Two, 5 is Pick Three, 8 is Suspension, 14 is General Market, and a Whot card asks for any shape. Nothing to play? Go to market. Empty your hand first to win.",
  View: WhotView,
});

export default whot;
