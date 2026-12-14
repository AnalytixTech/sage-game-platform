import React from 'react';
import { Text, View } from 'react-native';
import { KakuroState } from '@sagegames/game-kakuro';
import { GameViewProps } from '@sagegames/react-headless';

export function KakuroView({ state }: GameViewProps<KakuroState>) {
  return (
    <View testID="kakuro">
      <Text>{state.moves}</Text>
    </View>
  );
}
