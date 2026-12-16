import { definePlugin } from '@sagegames/react-headless';
import { mahjongSolitaireRules } from '@sagegames/game-mahjong-solitaire';
import { MahjongSolitaireView } from '../games/MahjongSolitaireView';

/** mahjongSolitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mahjongSolitaire = definePlugin({
  rules: mahjongSolitaireRules,
  title: 'Mahjong Solitaire',
  instructions: 'Tap two free tiles with the same picture to take them off the table. A tile is free when nothing covers it and its left or right side is open; clear the whole table to win.',
  View: MahjongSolitaireView,
});

export default mahjongSolitaire;
