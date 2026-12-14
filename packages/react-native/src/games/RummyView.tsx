import React from 'react';
import { Text, View } from 'react-native';
import { RummyState } from '@sagegames/game-rummy';
import { GameViewProps } from '@sagegames/react-headless';

export function RummyView({ state }: GameViewProps<RummyState>) {
  return (
    <View testID="rummy">
      <Text>{state.moves}</Text>
    </View>
  );
}
