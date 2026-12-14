import React from 'react';
import { Text, View } from 'react-native';
import { HeartsState } from '@sagegames/game-hearts';
import { GameViewProps } from '@sagegames/react-headless';

export function HeartsView({ state }: GameViewProps<HeartsState>) {
  return (
    <View testID="hearts">
      <Text>{state.moves}</Text>
    </View>
  );
}
