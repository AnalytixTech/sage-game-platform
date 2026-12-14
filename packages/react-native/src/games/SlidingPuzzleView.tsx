import React from 'react';
import { Text, View } from 'react-native';
import { SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import { GameViewProps } from '@sagegames/react-headless';

export function SlidingPuzzleView({ state }: GameViewProps<SlidingPuzzleState>) {
  return (
    <View testID="sliding-puzzle">
      <Text>{state.moves}</Text>
    </View>
  );
}
