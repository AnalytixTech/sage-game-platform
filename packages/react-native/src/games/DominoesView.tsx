import React from 'react';
import { Text, View } from 'react-native';
import { DominoesState } from '@sagegames/game-dominoes';
import { GameViewProps } from '@sagegames/react-headless';

export function DominoesView({ state }: GameViewProps<DominoesState>) {
  return (
    <View testID="dominoes">
      <Text>{state.moves}</Text>
    </View>
  );
}
