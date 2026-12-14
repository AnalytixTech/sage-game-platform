import React from 'react';
import { PegSolitaireState } from '@sagegames/game-peg-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function PegSolitaireView({ state }: GameViewProps<PegSolitaireState>) {
  return <div data-testid="peg-solitaire">{state.moves}</div>;
}
