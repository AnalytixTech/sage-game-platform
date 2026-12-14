import React from 'react';
import { NineMensMorrisState } from '@sagegames/game-nine-mens-morris';
import { GameViewProps } from '@sagegames/react-headless';

export function NineMensMorrisView({ state }: GameViewProps<NineMensMorrisState>) {
  return <div data-testid="nine-mens-morris">{state.moves}</div>;
}
