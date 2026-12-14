import React from 'react';
import { WordLadderState } from '@sagegames/game-word-ladder';
import { GameViewProps } from '@sagegames/react-headless';

export function WordLadderView({ state }: GameViewProps<WordLadderState>) {
  return <div data-testid="word-ladder">{state.moves}</div>;
}
