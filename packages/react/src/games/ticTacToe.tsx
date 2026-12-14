import React from 'react';
import { TicTacToeState } from '@sagegames/game-tic-tac-toe';
import { GameViewProps } from '@sagegames/react-headless';

export function TicTacToeView({ state }: GameViewProps<TicTacToeState>) {
  return <div data-testid="tic-tac-toe">{state.moves}</div>;
}
