import { definePlugin } from '@sagegames/react-headless';
import { draughtsRules } from '@sagegames/game-draughts';
import { DraughtsView } from '../games/DraughtsView';

/** draughts on its own, for apps that load each game when a player opens it (see lazyGames). */
export const draughts = definePlugin({
  rules: draughtsRules,
  title: 'Draughts',
  instructions: 'Tap a piece, then where it goes. Captures are compulsory, and a piece that reaches the far row becomes a flying king. Take all the computer\'s pieces or leave it no move to win.',
  View: DraughtsView,
});

export default draughts;
