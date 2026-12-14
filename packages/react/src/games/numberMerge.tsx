import React from 'react';
import { NumberMergeState } from '@sagegames/game-number-merge';
import { GameViewProps } from '@sagegames/react-headless';

export function NumberMergeView({ state }: GameViewProps<NumberMergeState>) {
  return <div data-testid="number-merge">{state.moves}</div>;
}
