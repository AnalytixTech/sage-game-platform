import React from 'react';
import { Text, View } from 'react-native';
import { BackgammonState } from '@sagegames/game-backgammon';
import { GameViewProps } from '@sagegames/react-headless';

export function BackgammonView({ state }: GameViewProps<BackgammonState>) {
  return (
    <View testID="backgammon">
      <Text>{state.moves}</Text>
    </View>
  );
}
