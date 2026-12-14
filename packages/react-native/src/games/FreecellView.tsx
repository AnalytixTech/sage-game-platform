import React from 'react';
import { Text, View } from 'react-native';
import { FreecellState } from '@sagegames/game-freecell';
import { GameViewProps } from '@sagegames/react-headless';

export function FreecellView({ state }: GameViewProps<FreecellState>) {
  return (
    <View testID="freecell">
      <Text>{state.moves}</Text>
    </View>
  );
}
