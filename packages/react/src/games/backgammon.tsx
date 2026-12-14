import React from 'react';
import { BackgammonState } from '@sagegames/game-backgammon';
import { GameViewProps } from '@sagegames/react-headless';

export function BackgammonView({ state }: GameViewProps<BackgammonState>) {
  return <div data-testid="backgammon">{state.moves}</div>;
}
