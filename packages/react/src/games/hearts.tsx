import React from 'react';
import { HeartsState } from '@sagegames/game-hearts';
import { GameViewProps } from '@sagegames/react-headless';

export function HeartsView({ state }: GameViewProps<HeartsState>) {
  return <div data-testid="hearts">{state.moves}</div>;
}
