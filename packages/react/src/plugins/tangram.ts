import { definePlugin } from '@sagegames/react-headless';
import { tangramRules } from '@sagegames/game-tangram';
import { TangramView } from '../games/tangram';

/** tangram on its own, for apps that load each game when a player opens it (see lazyGames). */
export const tangram = definePlugin({
  rules: tangramRules,
  title: 'Tangram',
  instructions:
    'Fill the dark outline with all seven pieces. Drag a piece from the tray onto the board; it snaps into line when you let go. Tap a piece to pick it, then turn it by 45° or flip it with the buttons. Drag a piece back to the tray to put it away. On a keyboard, keys 1 to 7 pick a piece, the arrow keys move it, R turns it and F flips it.',
  input: 'drag',
  View: TangramView,
});

export default tangram;
