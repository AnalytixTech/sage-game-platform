import React from 'react';
import { Text, View } from 'react-native';
import { MahjongSolitaireState } from '@sagegames/game-mahjong-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function MahjongSolitaireView({ state }: GameViewProps<MahjongSolitaireState>) {
  return (
    <View testID="mahjong-solitaire">
      <Text>{state.moves}</Text>
    </View>
  );
}
