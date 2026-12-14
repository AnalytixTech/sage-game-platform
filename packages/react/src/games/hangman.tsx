import React from 'react';
import { HangmanState } from '@sagegames/game-hangman';
import { GameViewProps } from '@sagegames/react-headless';

export function HangmanView({ state }: GameViewProps<HangmanState>) {
  return <div data-testid="hangman">{state.moves}</div>;
}
