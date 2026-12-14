import React from 'react';
import { MahjongSolitaireState } from '@sagegames/game-mahjong-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function MahjongSolitaireView({ state }: GameViewProps<MahjongSolitaireState>) {
  return <div data-testid="mahjong-solitaire">{state.moves}</div>;
}
