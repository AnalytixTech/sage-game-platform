import React from 'react';
import { XiangqiState } from '@sagegames/game-xiangqi';
import { GameViewProps } from '@sagegames/react-headless';

export function XiangqiView({ state }: GameViewProps<XiangqiState>) {
  return <div data-testid="xiangqi">{state.moves}</div>;
}
