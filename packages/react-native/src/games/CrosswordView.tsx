import React from 'react';
import { Text, View } from 'react-native';
import { CrosswordState } from '@sagegames/game-crossword';
import { GameViewProps } from '@sagegames/react-headless';

export function CrosswordView({ state }: GameViewProps<CrosswordState>) {
  return (
    <View testID="crossword">
      <Text>{state.moves}</Text>
    </View>
  );
}
