import React from 'react';
import { Text, View } from 'react-native';
import { CryptogramState } from '@sagegames/game-cryptogram';
import { GameViewProps } from '@sagegames/react-headless';

export function CryptogramView({ state }: GameViewProps<CryptogramState>) {
  return (
    <View testID="cryptogram">
      <Text>{state.moves}</Text>
    </View>
  );
}
