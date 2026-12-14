import React from 'react';
import { Text, View } from 'react-native';
import { NonogramState } from '@sagegames/game-nonogram';
import { GameViewProps } from '@sagegames/react-headless';

export function NonogramView({ state }: GameViewProps<NonogramState>) {
  return (
    <View testID="nonogram">
      <Text>{state.moves}</Text>
    </View>
  );
}
