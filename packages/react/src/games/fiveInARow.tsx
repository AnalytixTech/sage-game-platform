import React from 'react';
import { FiveInARowState } from '@sagegames/game-five-in-a-row';
import { GameViewProps } from '@sagegames/react-headless';

export function FiveInARowView({ state }: GameViewProps<FiveInARowState>) {
  return <div data-testid="five-in-a-row">{state.moves}</div>;
}
