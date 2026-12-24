/** The designs of the games that draw themselves from parts. */
import type { GameLookNames } from '@sagegames/react-headless';
import { crazyEights, freecell, hearts, rummy, solitaire, spades, spiderSolitaire } from './designs/cards';
import { dotsBoxes, dropFour, fiveInARow, go, hex, reversi, ticTacToe } from './designs/grids';
import { dara, fanorona, morabaraba, nineMensMorris, tsoro, tsoroYematatu } from './designs/points';
import { kakuro, mathCage, memoryMatch, mineField, nonogram, numberMerge, quizMaster, slidingPuzzle, sudoku, tangram } from './designs/puzzles';
import { backgammon, fiveDice, ludo, propertyTrade, snakesLadders } from './designs/race';
import { chess, chineseCheckers, codeBreaker, fleetHunt, pegSolitaire, xiangqi } from './designs/strategy';
import { dominoes, mahjongSolitaire, numberTiles } from './designs/tiles';
import { crossword, cryptogram, guessFive, hangman, letterHive, unscramble, wordGrid, wordLadder, wordRush, wordSearch } from './designs/words';
import type { PartsDesign } from './parts';

export const partsDesigns = [
  crazyEights, hearts, spades, rummy, solitaire, spiderSolitaire, freecell,
  ticTacToe, fiveInARow, dropFour, reversi, go, hex, dotsBoxes,
  tsoroYematatu, dara, morabaraba, fanorona, nineMensMorris, tsoro,
  sudoku, kakuro, mathCage, nonogram, mineField, numberMerge, slidingPuzzle, tangram, memoryMatch, quizMaster,
  backgammon, ludo, snakesLadders, fiveDice, propertyTrade,
  chess, xiangqi, chineseCheckers, fleetHunt, codeBreaker, pegSolitaire,
  dominoes, numberTiles, mahjongSolitaire,
  wordSearch, wordRush, crossword, cryptogram, guessFive, hangman, letterHive, unscramble, wordGrid, wordLadder,
] as unknown as PartsDesign<keyof GameLookNames>[];
