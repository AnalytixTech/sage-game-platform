import React from 'react';
import { Text, View } from 'react-native';
import { PropertyTradeState } from '@sagegames/game-property-trade';
import { GameViewProps } from '@sagegames/react-headless';

export function PropertyTradeView({ state }: GameViewProps<PropertyTradeState>) {
  return (
    <View testID="property-trade">
      <Text>{state.moves}</Text>
    </View>
  );
}
