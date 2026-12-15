import { definePlugin } from '@sagegames/react-headless';
import { propertyTradeRules } from '@sagegames/game-property-trade';
import { PropertyTradeView } from '../games/PropertyTradeView';

/** propertyTrade on its own, for apps that load each game when a player opens it (see lazyGames). */
export const propertyTrade = definePlugin({
  rules: propertyTradeRules,
  title: 'Property Trade',
  instructions: 'Roll round the ring, buy the streets you stop on and collect rent from anyone who lands there. Complete a colour group to build houses and towers, and be the last one standing or the richest when the rounds run out.',
  View: PropertyTradeView,
});

export default propertyTrade;
