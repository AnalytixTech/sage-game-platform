import React from 'react';
import { SnakesLaddersState } from '@sagegames/game-snakes-ladders';
import { GameViewProps } from '@sagegames/react-headless';

export function SnakesLaddersView({ state }: GameViewProps<SnakesLaddersState>) {
  return <div data-testid="snakes-ladders">{state.moves}</div>;
}
