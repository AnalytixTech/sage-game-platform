import React from 'react';
import { CryptogramState } from '@sagegames/game-cryptogram';
import { GameViewProps } from '@sagegames/react-headless';

export function CryptogramView({ state }: GameViewProps<CryptogramState>) {
  return <div data-testid="cryptogram">{state.moves}</div>;
}
