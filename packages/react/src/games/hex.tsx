import React from 'react';
import { HexState } from '@sagegames/game-hex';
import { GameViewProps } from '@sagegames/react-headless';

export function HexView({ state }: GameViewProps<HexState>) {
  return <div data-testid="hex">{state.moves}</div>;
}
