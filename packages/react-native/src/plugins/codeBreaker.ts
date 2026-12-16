import { definePlugin } from '@sagegames/react-headless';
import { codeBreakerRules } from '@sagegames/game-code-breaker';
import { CodeBreakerView } from '../games/CodeBreakerView';

/** codeBreaker on its own, for apps that load each game when a player opens it (see lazyGames). */
export const codeBreaker = definePlugin({
  rules: codeBreakerRules,
  title: 'Code Breaker',
  instructions: 'Find the hidden row of coloured gems. After each guess, filled diamonds count gems in the right place and open diamonds gems of the right colour in the wrong place.',
  View: CodeBreakerView,
});

export default codeBreaker;
