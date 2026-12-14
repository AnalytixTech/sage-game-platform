import React from 'react';
import { LudoState } from '@sagegames/game-ludo';
import { GameViewProps } from '@sagegames/react-headless';

export function LudoView({ state }: GameViewProps<LudoState>) {
  return <div data-testid="ludo">{state.moves}</div>;
}
