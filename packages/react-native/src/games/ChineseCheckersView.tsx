import React from 'react';
import { Text, View } from 'react-native';
import { ChineseCheckersState } from '@sagegames/game-chinese-checkers';
import { GameViewProps } from '@sagegames/react-headless';

export function ChineseCheckersView({ state }: GameViewProps<ChineseCheckersState>) {
  return (
    <View testID="chinese-checkers">
      <Text>{state.moves}</Text>
    </View>
  );
}
