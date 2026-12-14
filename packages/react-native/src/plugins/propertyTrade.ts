import { definePlugin } from '@sagegames/react-headless';
import { propertyTradeRules } from '@sagegames/game-property-trade';
import { PropertyTradeView } from '../games/PropertyTradeView';

/** propertyTrade on its own, for apps that load each game when a player opens it (see lazyGames). */
export const propertyTrade = definePlugin({
  rules: propertyTradeRules,
  title: 'Property Trade',
  instructions: 'Rules to come.',
  View: PropertyTradeView,
});

export default propertyTrade;
