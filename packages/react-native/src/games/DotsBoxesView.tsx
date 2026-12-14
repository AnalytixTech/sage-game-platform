import React from 'react';
import { Text, View } from 'react-native';
import { DotsBoxesState } from '@sagegames/game-dots-boxes';
import { GameViewProps } from '@sagegames/react-headless';

export function DotsBoxesView({ state }: GameViewProps<DotsBoxesState>) {
  return (
    <View testID="dots-boxes">
      <Text>{state.moves}</Text>
    </View>
  );
}
