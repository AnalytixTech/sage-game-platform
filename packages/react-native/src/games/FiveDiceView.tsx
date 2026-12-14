import React from 'react';
import { Text, View } from 'react-native';
import { FiveDiceState } from '@sagegames/game-five-dice';
import { GameViewProps } from '@sagegames/react-headless';

export function FiveDiceView({ state }: GameViewProps<FiveDiceState>) {
  return (
    <View testID="five-dice">
      <Text>{state.moves}</Text>
    </View>
  );
}
