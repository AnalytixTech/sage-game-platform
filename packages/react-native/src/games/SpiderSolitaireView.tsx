import React from 'react';
import { Text, View } from 'react-native';
import { SpiderSolitaireState } from '@sagegames/game-spider-solitaire';
import { GameViewProps } from '@sagegames/react-headless';

export function SpiderSolitaireView({ state }: GameViewProps<SpiderSolitaireState>) {
  return (
    <View testID="spider-solitaire">
      <Text>{state.moves}</Text>
    </View>
  );
}
