import { definePlugin } from '@sagegames/react-headless';
import { sudokuRules } from '@sagegames/game-sudoku';
import { SudokuView } from '../games/SudokuView';

/** sudoku on its own, for apps that load each game when a player opens it (see lazyGames). */
export const sudoku = definePlugin({
  rules: sudokuRules,
  title: 'Sudoku Arena',
  instructions: 'Fill every row, column and region with each number once. Mistakes and hints cost points.',
  View: SudokuView,
});

export default sudoku;
