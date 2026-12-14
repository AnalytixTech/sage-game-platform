import React from 'react';
import { RummyState } from '@sagegames/game-rummy';
import { GameViewProps } from '@sagegames/react-headless';

export function RummyView({ state }: GameViewProps<RummyState>) {
  return <div data-testid="rummy">{state.moves}</div>;
}
