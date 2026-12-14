import React from 'react';
import { GuessFiveState } from '@sagegames/game-guess-five';
import { GameViewProps } from '@sagegames/react-headless';

export function GuessFiveView({ state }: GameViewProps<GuessFiveState>) {
  return <div data-testid="guess-five">{state.moves}</div>;
}
