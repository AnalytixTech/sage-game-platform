import React from 'react';
import { LetterHiveState } from '@sagegames/game-letter-hive';
import { GameViewProps } from '@sagegames/react-headless';

export function LetterHiveView({ state }: GameViewProps<LetterHiveState>) {
  return <div data-testid="letter-hive">{state.moves}</div>;
}
