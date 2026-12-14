import React from 'react';
import { DominoesState } from '@sagegames/game-dominoes';
import { GameViewProps } from '@sagegames/react-headless';

export function DominoesView({ state }: GameViewProps<DominoesState>) {
  return <div data-testid="dominoes">{state.moves}</div>;
}
