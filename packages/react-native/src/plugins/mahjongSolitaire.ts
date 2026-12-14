import { definePlugin } from '@sagegames/react-headless';
import { mahjongSolitaireRules } from '@sagegames/game-mahjong-solitaire';
import { MahjongSolitaireView } from '../games/MahjongSolitaireView';

/** mahjongSolitaire on its own, for apps that load each game when a player opens it (see lazyGames). */
export const mahjongSolitaire = definePlugin({
  rules: mahjongSolitaireRules,
  title: 'Mahjong Solitaire',
  instructions: 'Rules to come.',
  View: MahjongSolitaireView,
});

export default mahjongSolitaire;
