import { definePlugin } from '@sagegames/react-headless';
import { cryptogramRules } from '@sagegames/game-cryptogram';
import { CryptogramView } from '../games/CryptogramView';

/** cryptogram on its own, for apps that load each game when a player opens it (see lazyGames). */
export const cryptogram = definePlugin({
  rules: cryptogramRules,
  title: 'Cryptogram',
  instructions: 'An old proverb is hidden behind a secret alphabet. Work out which letter each code letter stands for until the proverb reads clearly.',
  View: CryptogramView,
});

export default cryptogram;
