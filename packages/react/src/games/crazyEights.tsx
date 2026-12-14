import React from 'react';
import { CrazyEightsState } from '@sagegames/game-crazy-eights';
import { GameViewProps } from '@sagegames/react-headless';

export function CrazyEightsView({ state }: GameViewProps<CrazyEightsState>) {
  return <div data-testid="crazy-eights">{state.moves}</div>;
}
