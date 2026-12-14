import React from 'react';
import { Text, View } from 'react-native';
import { SolitaireState } from '@sagegames/game-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function SolitaireView({ state }: GameViewProps<SolitaireState>) {
  return (
    <View testID="solitaire">
      <Text>{state.moves}</Text>
    </View>
  );
}
