import React from 'react';
import { Text, View } from 'react-native';
import { SpadesState } from '@sagegames/game-spades';
import { GameViewProps } from '@sagegames/react-headless';

export function SpadesView({ state }: GameViewProps<SpadesState>) {
  return (
    <View testID="spades">
      <Text>{state.moves}</Text>
    </View>
  );
}
