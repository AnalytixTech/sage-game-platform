import React from 'react';
import { Text, View } from 'react-native';
import { MineFieldState } from '@sagegames/game-mine-field';
import { GameViewProps } from '@sagegames/react-headless';

export function MineFieldView({ state }: GameViewProps<MineFieldState>) {
  return (
    <View testID="mine-field">
      <Text>{state.moves}</Text>
    </View>
  );
}
