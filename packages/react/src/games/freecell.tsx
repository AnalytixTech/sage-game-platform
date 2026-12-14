import React from 'react';
import { FreecellState } from '@sagegames/game-freecell';
import { GameViewProps } from '@sagegames/react-headless';

export function FreecellView({ state }: GameViewProps<FreecellState>) {
  return <div data-testid="freecell">{state.moves}</div>;
}
