import React from 'react';
import { Text, View } from 'react-native';
import { NumberTilesState } from '@sagegames/game-number-tiles';
import { GameViewProps } from '@sagegames/react-headless';

export function NumberTilesView({ state }: GameViewProps<NumberTilesState>) {
  return (
    <View testID="number-tiles">
      <Text>{state.moves}</Text>
    </View>
  );
}
