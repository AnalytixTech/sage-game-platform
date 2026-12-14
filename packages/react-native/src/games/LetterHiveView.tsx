import React from 'react';
import { Text, View } from 'react-native';
import { LetterHiveState } from '@sagegames/game-letter-hive';
import { GameViewProps } from '@sagegames/react-headless';

export function LetterHiveView({ state }: GameViewProps<LetterHiveState>) {
  return (
    <View testID="letter-hive">
      <Text>{state.moves}</Text>
    </View>
  );
}
