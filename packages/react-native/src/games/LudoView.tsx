import React from 'react';
import { Text, View } from 'react-native';
import { LudoState } from '@sagegames/game-ludo';
import { GameViewProps } from '@sagegames/react-headless';

export function LudoView({ state }: GameViewProps<LudoState>) {
  return (
    <View testID="ludo">
      <Text>{state.moves}</Text>
    </View>
  );
}
