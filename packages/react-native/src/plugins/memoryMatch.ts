import { definePlugin } from '@sagegames/react-headless';
import { memoryMatchRules } from '@sagegames/game-memory-match';
import { MemoryView } from '../games/MemoryView';

/** memoryMatch on its own, for apps that load each game when a player opens it (see lazyGames). */
export const memoryMatch = definePlugin({
  rules: memoryMatchRules,
  title: 'Memory Match',
  instructions: 'Flip two cards at a time and find every pair. Pairs found on the first try earn a bonus.',
  View: MemoryView,
});

export default memoryMatch;
