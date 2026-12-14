import React from 'react';
import { Text, View } from 'react-native';
import { GoState } from '@sagegames/game-go';
import { GameViewProps } from '@sagegames/react-headless';

export function GoView({ state }: GameViewProps<GoState>) {
  return (
    <View testID="go">
      <Text>{state.moves}</Text>
    </View>
  );
}
