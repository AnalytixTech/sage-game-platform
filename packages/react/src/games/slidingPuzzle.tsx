import React from 'react';
import { SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import { GameViewProps } from '@sagegames/react-headless';

export function SlidingPuzzleView({ state }: GameViewProps<SlidingPuzzleState>) {
  return <div data-testid="sliding-puzzle">{state.moves}</div>;
}
