import React from 'react';
import { Text, View } from 'react-native';
import { WordGridState } from '@sagegames/game-word-grid';
import { GameViewProps } from '@sagegames/react-headless';

export function WordGridView({ state }: GameViewProps<WordGridState>) {
  return (
    <View testID="word-grid">
      <Text>{state.moves}</Text>
    </View>
  );
}
