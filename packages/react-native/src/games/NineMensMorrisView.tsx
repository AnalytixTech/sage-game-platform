import React from 'react';
import { Text, View } from 'react-native';
import { NineMensMorrisState } from '@sagegames/game-nine-mens-morris';
import { GameViewProps } from '@sagegames/react-headless';

export function NineMensMorrisView({ state }: GameViewProps<NineMensMorrisState>) {
  return (
    <View testID="nine-mens-morris">
      <Text>{state.moves}</Text>
    </View>
  );
}
