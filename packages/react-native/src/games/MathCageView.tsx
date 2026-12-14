import React from 'react';
import { Text, View } from 'react-native';
import { MathCageState } from '@sagegames/game-math-cage';
import { GameViewProps } from '@sagegames/react-headless';

export function MathCageView({ state }: GameViewProps<MathCageState>) {
  return (
    <View testID="math-cage">
      <Text>{state.moves}</Text>
    </View>
  );
}
