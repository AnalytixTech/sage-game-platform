import React from 'react';
import { SpadesState } from '@sagegames/game-spades';
import { GameViewProps } from '@sagegames/react-headless';

export function SpadesView({ state }: GameViewProps<SpadesState>) {
  return <div data-testid="spades">{state.moves}</div>;
}
