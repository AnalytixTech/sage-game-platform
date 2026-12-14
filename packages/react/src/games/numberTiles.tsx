import React from 'react';
import { NumberTilesState } from '@sagegames/game-number-tiles';
import { GameViewProps } from '@sagegames/react-headless';

export function NumberTilesView({ state }: GameViewProps<NumberTilesState>) {
  return <div data-testid="number-tiles">{state.moves}</div>;
}
