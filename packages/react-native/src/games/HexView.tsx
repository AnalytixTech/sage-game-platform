import React from 'react';
import { Text, View } from 'react-native';
import { HexState } from '@sagegames/game-hex';
import { GameViewProps } from '@sagegames/react-headless';

export function HexView({ state }: GameViewProps<HexState>) {
  return (
    <View testID="hex">
      <Text>{state.moves}</Text>
    </View>
  );
}
