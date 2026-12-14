import React from 'react';
import { Text, View } from 'react-native';
import { WordLadderState } from '@sagegames/game-word-ladder';
import { GameViewProps } from '@sagegames/react-headless';

export function WordLadderView({ state }: GameViewProps<WordLadderState>) {
  return (
    <View testID="word-ladder">
      <Text>{state.moves}</Text>
    </View>
  );
}
