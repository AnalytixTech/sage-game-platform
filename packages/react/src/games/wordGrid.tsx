import React from 'react';
import { WordGridState } from '@sagegames/game-word-grid';
import { GameViewProps } from '@sagegames/react-headless';

export function WordGridView({ state }: GameViewProps<WordGridState>) {
  return <div data-testid="word-grid">{state.moves}</div>;
}
