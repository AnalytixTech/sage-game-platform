import React from 'react';
import { CodeBreakerState } from '@sagegames/game-code-breaker';
import { GameViewProps } from '@sagegames/react-headless';

export function CodeBreakerView({ state }: GameViewProps<CodeBreakerState>) {
  return <div data-testid="code-breaker">{state.moves}</div>;
}
