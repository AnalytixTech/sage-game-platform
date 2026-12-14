import React from 'react';
import { Text, View } from 'react-native';
import { NumberMergeState } from '@sagegames/game-number-merge';
import { GameViewProps } from '@sagegames/react-headless';

export function NumberMergeView({ state }: GameViewProps<NumberMergeState>) {
  return (
    <View testID="number-merge">
      <Text>{state.moves}</Text>
    </View>
  );
}
