import React from 'react';
import { MathCageState } from '@sagegames/game-math-cage';
import { GameViewProps } from '@sagegames/react-headless';

export function MathCageView({ state }: GameViewProps<MathCageState>) {
  return <div data-testid="math-cage">{state.moves}</div>;
}
