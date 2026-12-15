import { definePlugin } from '@sagegames/react-headless';
import { chineseCheckersRules } from '@sagegames/game-chinese-checkers';
import { ChineseCheckersView } from '../games/ChineseCheckersView';

/** chineseCheckers on its own, for apps that load each game when a player opens it (see lazyGames). */
export const chineseCheckers = definePlugin({
  rules: chineseCheckersRules,
  title: 'Chinese Checkers',
  instructions: 'Move one piece a turn: step to a point next to it, or jump over pieces in a chain. Be first to fill the point of the star opposite your start.',
  View: ChineseCheckersView,
});

export default chineseCheckers;
