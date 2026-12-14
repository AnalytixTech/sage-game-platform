import React from 'react';
import { Text, View } from 'react-native';
import { TangramState } from '@sagegames/game-tangram';
import { GameViewProps } from '@sagegames/react-headless';

export function TangramView({ state }: GameViewProps<TangramState>) {
  return (
    <View testID="tangram">
      <Text>{state.moves}</Text>
    </View>
  );
}
