import { definePlugin } from '@sagegames/react-headless';
import { chineseCheckersRules } from '@sagegames/game-chinese-checkers';
import { ChineseCheckersView } from '../games/ChineseCheckersView';

/** chineseCheckers on its own, for apps that load each game when a player opens it (see lazyGames). */
export const chineseCheckers = definePlugin({
  rules: chineseCheckersRules,
  title: 'Chinese Checkers',
  instructions: 'Rules to come.',
  View: ChineseCheckersView,
});

export default chineseCheckers;
