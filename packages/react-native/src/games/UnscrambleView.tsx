import React from 'react';
import { Text, View } from 'react-native';
import { UnscrambleState } from '@sagegames/game-unscramble';
import { GameViewProps } from '@sagegames/react-headless';

export function UnscrambleView({ state }: GameViewProps<UnscrambleState>) {
  return (
    <View testID="unscramble">
      <Text>{state.moves}</Text>
    </View>
  );
}
