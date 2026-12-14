import React from 'react';
import { Text, View } from 'react-native';
import { GuessFiveState } from '@sagegames/game-guess-five';
import { GameViewProps } from '@sagegames/react-headless';

export function GuessFiveView({ state }: GameViewProps<GuessFiveState>) {
  return (
    <View testID="guess-five">
      <Text>{state.moves}</Text>
    </View>
  );
}
