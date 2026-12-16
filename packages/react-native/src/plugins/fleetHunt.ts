import { definePlugin } from '@sagegames/react-headless';
import { fleetHuntRules } from '@sagegames/game-fleet-hunt';
import { FleetHuntView } from '../games/FleetHuntView';

/** fleetHunt on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fleetHunt = definePlugin({
  rules: fleetHuntRules,
  title: 'Fleet Hunt',
  instructions: 'Hide your five ships on your sea, then take turns calling shots at the enemy’s. Sink their whole fleet before they sink yours.',
  View: FleetHuntView,
});

export default fleetHunt;
