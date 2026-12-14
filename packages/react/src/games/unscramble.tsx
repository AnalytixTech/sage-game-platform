import React from 'react';
import { UnscrambleState } from '@sagegames/game-unscramble';
import { GameViewProps } from '@sagegames/react-headless';

export function UnscrambleView({ state }: GameViewProps<UnscrambleState>) {
  return <div data-testid="unscramble">{state.moves}</div>;
}
