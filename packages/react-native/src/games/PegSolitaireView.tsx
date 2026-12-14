import React from 'react';
import { Text, View } from 'react-native';
import { PegSolitaireState } from '@sagegames/game-peg-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function PegSolitaireView({ state }: GameViewProps<PegSolitaireState>) {
  return (
    <View testID="peg-solitaire">
      <Text>{state.moves}</Text>
    </View>
  );
}
