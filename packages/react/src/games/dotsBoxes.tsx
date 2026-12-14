import React from 'react';
import { DotsBoxesState } from '@sagegames/game-dots-boxes';
import { GameViewProps } from '@sagegames/react-headless';

export function DotsBoxesView({ state }: GameViewProps<DotsBoxesState>) {
  return <div data-testid="dots-boxes">{state.moves}</div>;
}
