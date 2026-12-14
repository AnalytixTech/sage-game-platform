import React from 'react';
import { Text, View } from 'react-native';
import { XiangqiState } from '@sagegames/game-xiangqi';
import { GameViewProps } from '@sagegames/react-headless';

export function XiangqiView({ state }: GameViewProps<XiangqiState>) {
  return (
    <View testID="xiangqi">
      <Text>{state.moves}</Text>
    </View>
  );
}
