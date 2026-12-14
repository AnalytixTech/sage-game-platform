import React from 'react';
import { ChessState } from '@sagegames/game-chess';
import { GameViewProps } from '@sagegames/react-headless';

export function ChessView({ state }: GameViewProps<ChessState>) {
  return <div data-testid="chess">{state.moves}</div>;
}
