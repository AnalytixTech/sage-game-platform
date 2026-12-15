import { definePlugin } from '@sagegames/react-headless';
import { mineFieldRules } from '@sagegames/game-mine-field';
import { MineFieldView } from '../games/mineField';

/** mineField on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mineField = definePlugin({
  rules: mineFieldRules,
  title: 'Mine Field',
  instructions: 'Open every cell without a mine: numbers count the mines touching a cell. Right-click or press and hold to flag a mine.',
  View: MineFieldView,
});

export default mineField;
