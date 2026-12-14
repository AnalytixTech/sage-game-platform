import React from 'react';
import { Text, View } from 'react-native';
import { FiveInARowState } from '@sagegames/game-five-in-a-row';
import { GameViewProps } from '@sagegames/react-headless';

export function FiveInARowView({ state }: GameViewProps<FiveInARowState>) {
  return (
    <View testID="five-in-a-row">
      <Text>{state.moves}</Text>
    </View>
  );
}
