import React from 'react';
import { GoState } from '@sagegames/game-go';
import { GameViewProps } from '@sagegames/react-headless';

export function GoView({ state }: GameViewProps<GoState>) {
  return <div data-testid="go">{state.moves}</div>;
}
