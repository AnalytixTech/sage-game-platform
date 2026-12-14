/** How-to-play guides for the modern set, by game id (merged into defaultGuides). */
import type { GameGuide } from '../guides';
import { ticTacToeGuide } from './tic-tac-toe';
import { fiveInARowGuide } from './five-in-a-row';
import { dropFourGuide } from './drop-four';
import { reversiGuide } from './reversi';
import { dotsBoxesGuide } from './dots-boxes';
import { hexGuide } from './hex';
import { chessGuide } from './chess';
import { xiangqiGuide } from './xiangqi';
import { goGuide } from './go';
import { chineseCheckersGuide } from './chinese-checkers';
import { nineMensMorrisGuide } from './nine-mens-morris';
import { fleetHuntGuide } from './fleet-hunt';
import { codeBreakerGuide } from './code-breaker';
import { ludoGuide } from './ludo';
import { snakesLaddersGuide } from './snakes-ladders';
import { backgammonGuide } from './backgammon';
import { fiveDiceGuide } from './five-dice';
import { propertyTradeGuide } from './property-trade';
import { dominoesGuide } from './dominoes';
import { numberTilesGuide } from './number-tiles';
import { solitaireGuide } from './solitaire';
import { freecellGuide } from './freecell';
import { spiderSolitaireGuide } from './spider-solitaire';
import { crazyEightsGuide } from './crazy-eights';
import { heartsGuide } from './hearts';
import { spadesGuide } from './spades';
import { rummyGuide } from './rummy';
import { wordGridGuide } from './word-grid';
import { guessFiveGuide } from './guess-five';
import { letterHiveGuide } from './letter-hive';
import { unscrambleGuide } from './unscramble';
import { hangmanGuide } from './hangman';
import { crosswordGuide } from './crossword';
import { wordLadderGuide } from './word-ladder';
import { cryptogramGuide } from './cryptogram';
import { numberMergeGuide } from './number-merge';
import { mineFieldGuide } from './mine-field';
import { mathCageGuide } from './math-cage';
import { kakuroGuide } from './kakuro';
import { nonogramGuide } from './nonogram';
import { mahjongSolitaireGuide } from './mahjong-solitaire';
import { slidingPuzzleGuide } from './sliding-puzzle';
import { pegSolitaireGuide } from './peg-solitaire';
import { tangramGuide } from './tangram';

export const MODERN_GUIDES: Record<string, GameGuide> = {
  game_tic_tac_toe_001: ticTacToeGuide,
  game_five_in_a_row_001: fiveInARowGuide,
  game_drop_four_001: dropFourGuide,
  game_reversi_001: reversiGuide,
  game_dots_boxes_001: dotsBoxesGuide,
  game_hex_001: hexGuide,
  game_chess_001: chessGuide,
  game_xiangqi_001: xiangqiGuide,
  game_go_001: goGuide,
  game_chinese_checkers_001: chineseCheckersGuide,
  game_nine_mens_morris_001: nineMensMorrisGuide,
  game_fleet_hunt_001: fleetHuntGuide,
  game_code_breaker_001: codeBreakerGuide,
  game_ludo_001: ludoGuide,
  game_snakes_ladders_001: snakesLaddersGuide,
  game_backgammon_001: backgammonGuide,
  game_five_dice_001: fiveDiceGuide,
  game_property_trade_001: propertyTradeGuide,
  game_dominoes_001: dominoesGuide,
  game_number_tiles_001: numberTilesGuide,
  game_solitaire_001: solitaireGuide,
  game_freecell_001: freecellGuide,
  game_spider_solitaire_001: spiderSolitaireGuide,
  game_crazy_eights_001: crazyEightsGuide,
  game_hearts_001: heartsGuide,
  game_spades_001: spadesGuide,
  game_rummy_001: rummyGuide,
  game_word_grid_001: wordGridGuide,
  game_guess_five_001: guessFiveGuide,
  game_letter_hive_001: letterHiveGuide,
  game_unscramble_001: unscrambleGuide,
  game_hangman_001: hangmanGuide,
  game_crossword_001: crosswordGuide,
  game_word_ladder_001: wordLadderGuide,
  game_cryptogram_001: cryptogramGuide,
  game_number_merge_001: numberMergeGuide,
  game_mine_field_001: mineFieldGuide,
  game_math_cage_001: mathCageGuide,
  game_kakuro_001: kakuroGuide,
  game_nonogram_001: nonogramGuide,
  game_mahjong_solitaire_001: mahjongSolitaireGuide,
  game_sliding_puzzle_001: slidingPuzzleGuide,
  game_peg_solitaire_001: pegSolitaireGuide,
  game_tangram_001: tangramGuide,
};
