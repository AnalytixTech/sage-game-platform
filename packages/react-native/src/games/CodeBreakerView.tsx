import React from 'react';
import { Text, View } from 'react-native';
import { CodeBreakerState } from '@sagegames/game-code-breaker';
import { GameViewProps } from '@sagegames/react-headless';

export function CodeBreakerView({ state }: GameViewProps<CodeBreakerState>) {
  return (
    <View testID="code-breaker">
      <Text>{state.moves}</Text>
    </View>
  );
}
