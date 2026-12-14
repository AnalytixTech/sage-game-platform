import React from 'react';
import { SolitaireState } from '@sagegames/game-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function SolitaireView({ state }: GameViewProps<SolitaireState>) {
  return <div data-testid="solitaire">{state.moves}</div>;
}
