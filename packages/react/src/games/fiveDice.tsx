import React from 'react';
import { FiveDiceState } from '@sagegames/game-five-dice';
import { GameViewProps } from '@sagegames/react-headless';

export function FiveDiceView({ state }: GameViewProps<FiveDiceState>) {
  return <div data-testid="five-dice">{state.moves}</div>;
}
