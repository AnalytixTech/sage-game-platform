import React from 'react';
import { PropertyTradeState } from '@sagegames/game-property-trade';
import { GameViewProps } from '@sagegames/react-headless';

export function PropertyTradeView({ state }: GameViewProps<PropertyTradeState>) {
  return <div data-testid="property-trade">{state.moves}</div>;
}
