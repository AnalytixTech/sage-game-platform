import React from 'react';
import { Text, View } from 'react-native';
import { SnakesLaddersState } from '@sagegames/game-snakes-ladders';
import { GameViewProps } from '@sagegames/react-headless';

export function SnakesLaddersView({ state }: GameViewProps<SnakesLaddersState>) {
  return (
    <View testID="snakes-ladders">
      <Text>{state.moves}</Text>
    </View>
  );
}
