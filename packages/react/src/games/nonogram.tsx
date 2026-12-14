import React from 'react';
import { NonogramState } from '@sagegames/game-nonogram';
import { GameViewProps } from '@sagegames/react-headless';

export function NonogramView({ state }: GameViewProps<NonogramState>) {
  return <div data-testid="nonogram">{state.moves}</div>;
}
