import React from 'react';
import { TangramState } from '@sagegames/game-tangram';
import { GameViewProps } from '@sagegames/react-headless';

export function TangramView({ state }: GameViewProps<TangramState>) {
  return <div data-testid="tangram">{state.moves}</div>;
}
