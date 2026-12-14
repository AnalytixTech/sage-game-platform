import React from 'react';
import { Text, View } from 'react-native';
import { ChessState } from '@sagegames/game-chess';
import { GameViewProps } from '@sagegames/react-headless';

export function ChessView({ state }: GameViewProps<ChessState>) {
  return (
    <View testID="chess">
      <Text>{state.moves}</Text>
    </View>
  );
}
