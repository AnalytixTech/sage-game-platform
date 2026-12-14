import React from 'react';
import { Text, View } from 'react-native';
import { HangmanState } from '@sagegames/game-hangman';
import { GameViewProps } from '@sagegames/react-headless';

export function HangmanView({ state }: GameViewProps<HangmanState>) {
  return (
    <View testID="hangman">
      <Text>{state.moves}</Text>
    </View>
  );
}
