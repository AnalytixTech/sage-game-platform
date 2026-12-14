import React from 'react';
import { Text, View } from 'react-native';
import { DropFourState } from '@sagegames/game-drop-four';
import { GameViewProps } from '@sagegames/react-headless';

export function DropFourView({ state }: GameViewProps<DropFourState>) {
  return (
    <View testID="drop-four">
      <Text>{state.moves}</Text>
    </View>
  );
}
