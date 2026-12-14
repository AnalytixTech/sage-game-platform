import { definePlugin } from '@sagegames/react-headless';
import { codeBreakerRules } from '@sagegames/game-code-breaker';
import { CodeBreakerView } from '../games/CodeBreakerView';

/** codeBreaker on its own, for apps that load each game when a player opens it (see lazyGames). */
export const codeBreaker = definePlugin({
  rules: codeBreakerRules,
  title: 'Code Breaker',
  instructions: 'Rules to come.',
  View: CodeBreakerView,
});

export default codeBreaker;
