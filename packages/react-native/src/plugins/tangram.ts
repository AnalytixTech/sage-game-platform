import { definePlugin } from '@sagegames/react-headless';
import { tangramRules } from '@sagegames/game-tangram';
import { TangramView } from '../games/TangramView';

/** tangram on its own, for apps that load each game when a player opens it (see lazyGames). */
export const tangram = definePlugin({
  rules: tangramRules,
  title: 'Tangram',
  instructions: 'Rules to come.',
  View: TangramView,
});

export default tangram;
