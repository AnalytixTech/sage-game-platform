import React from 'react';
import { ReversiState } from '@sagegames/game-reversi';
import { GameViewProps } from '@sagegames/react-headless';

export function ReversiView({ state }: GameViewProps<ReversiState>) {
  return <div data-testid="reversi">{state.moves}</div>;
}
