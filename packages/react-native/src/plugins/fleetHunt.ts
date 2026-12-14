import { definePlugin } from '@sagegames/react-headless';
import { fleetHuntRules } from '@sagegames/game-fleet-hunt';
import { FleetHuntView } from '../games/FleetHuntView';

/** fleetHunt on its own, for apps that load each game when a player opens it (see lazyGames). */
export const fleetHunt = definePlugin({
  rules: fleetHuntRules,
  title: 'Fleet Hunt',
  instructions: 'Rules to come.',
  View: FleetHuntView,
});

export default fleetHunt;
