import React from 'react';
import { KakuroState } from '@sagegames/game-kakuro';
import { GameViewProps } from '@sagegames/react-headless';

export function KakuroView({ state }: GameViewProps<KakuroState>) {
  return <div data-testid="kakuro">{state.moves}</div>;
}
