import React from 'react';
import { FleetHuntState } from '@sagegames/game-fleet-hunt';
import { GameViewProps } from '@sagegames/react-headless';

export function FleetHuntView({ state }: GameViewProps<FleetHuntState>) {
  return <div data-testid="fleet-hunt">{state.moves}</div>;
}
