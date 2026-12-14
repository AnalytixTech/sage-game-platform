import React from 'react';
import { DropFourState } from '@sagegames/game-drop-four';
import { GameViewProps } from '@sagegames/react-headless';

export function DropFourView({ state }: GameViewProps<DropFourState>) {
  return <div data-testid="drop-four">{state.moves}</div>;
}
