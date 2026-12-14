import React from 'react';
import { Text, View } from 'react-native';
import { CrazyEightsState } from '@sagegames/game-crazy-eights';
import { GameViewProps } from '@sagegames/react-headless';

export function CrazyEightsView({ state }: GameViewProps<CrazyEightsState>) {
  return (
    <View testID="crazy-eights">
      <Text>{state.moves}</Text>
    </View>
  );
}
