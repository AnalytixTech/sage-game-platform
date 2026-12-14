import React from 'react';
import { SpiderSolitaireState } from '@sagegames/game-spider-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function SpiderSolitaireView({ state }: GameViewProps<SpiderSolitaireState>) {
  return <div data-testid="spider-solitaire">{state.moves}</div>;
}
