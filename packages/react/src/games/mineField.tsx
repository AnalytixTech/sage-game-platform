import React from 'react';
import { MineFieldState } from '@sagegames/game-mine-field';
import { GameViewProps } from '@sagegames/react-headless';

export function MineFieldView({ state }: GameViewProps<MineFieldState>) {
  return <div data-testid="mine-field">{state.moves}</div>;
}
