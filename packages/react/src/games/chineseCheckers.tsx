import React from 'react';
import { ChineseCheckersState } from '@sagegames/game-chinese-checkers';
import { GameViewProps } from '@sagegames/react-headless';

export function ChineseCheckersView({ state }: GameViewProps<ChineseCheckersState>) {
  return <div data-testid="chinese-checkers">{state.moves}</div>;
}
