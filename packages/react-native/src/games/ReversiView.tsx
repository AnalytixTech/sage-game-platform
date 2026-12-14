import React from 'react';
import { Text, View } from 'react-native';
import { ReversiState } from '@sagegames/game-reversi';
import { GameViewProps } from '@sagegames/react-headless';

export function ReversiView({ state }: GameViewProps<ReversiState>) {
  return (
    <View testID="reversi">
      <Text>{state.moves}</Text>
    </View>
  );
}
