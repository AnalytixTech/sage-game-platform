/** The designs of the games that draw themselves from parts. */
import type { GameLookNames } from '@sagegames/react-headless';
import { dotsBoxes, dropFour, fiveInARow, go, hex, reversi, ticTacToe } from './designs/grids';
import { dara, fanorona, morabaraba, nineMensMorris, tsoro, tsoroYematatu } from './designs/points';
import { chess, chineseCheckers, codeBreaker, fleetHunt, pegSolitaire, xiangqi } from './designs/strategy';
import type { PartsDesign } from './parts';

export const partsDesigns = [
  ticTacToe, fiveInARow, dropFour, reversi, go, hex, dotsBoxes,
  tsoroYematatu, dara, morabaraba, fanorona, nineMensMorris, tsoro,
  chess, xiangqi, chineseCheckers, fleetHunt, codeBreaker, pegSolitaire,
] as unknown as PartsDesign<keyof GameLookNames>[];
