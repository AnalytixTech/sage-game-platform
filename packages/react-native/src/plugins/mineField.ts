import { definePlugin } from '@sagegames/react-headless';
import { mineFieldRules } from '@sagegames/game-mine-field';
import { MineFieldView } from '../games/MineFieldView';

/** mineField on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mineField = definePlugin({
  rules: mineFieldRules,
  title: 'Mine Field',
  instructions: 'Rules to come.',
  View: MineFieldView,
});

export default mineField;
