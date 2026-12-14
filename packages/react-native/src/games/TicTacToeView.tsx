import React from 'react';
import { Text, View } from 'react-native';
import { TicTacToeState } from '@sagegames/game-tic-tac-toe';
import { GameViewProps } from '@sagegames/react-headless';

export function TicTacToeView({ state }: GameViewProps<TicTacToeState>) {
  return (
    <View testID="tic-tac-toe">
      <Text>{state.moves}</Text>
    </View>
  );
}
