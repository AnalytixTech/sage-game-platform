import React from 'react';
import { Text, View } from 'react-native';
import { FleetHuntState } from '@sagegames/game-fleet-hunt';
import { GameViewProps } from '@sagegames/react-headless';

export function FleetHuntView({ state }: GameViewProps<FleetHuntState>) {
  return (
    <View testID="fleet-hunt">
      <Text>{state.moves}</Text>
    </View>
  );
}
