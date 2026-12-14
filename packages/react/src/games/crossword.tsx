import React from 'react';
import { CrosswordState } from '@sagegames/game-crossword';
import { GameViewProps } from '@sagegames/react-headless';

export function CrosswordView({ state }: GameViewProps<CrosswordState>) {
  return <div data-testid="crossword">{state.moves}</div>;
}
