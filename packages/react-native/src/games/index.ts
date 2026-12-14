import { ayoRules } from '@sagegames/game-ayo';
import { draughtsRules } from '@sagegames/game-draughts';
import { whotRules } from '@sagegames/game-whot';
import { tsoroYematatuRules } from '@sagegames/game-tsoro-yematatu';
import { daraRules } from '@sagegames/game-dara';
import { memoryMatchRules } from '@sagegames/game-memory-match';
import { quizMasterRules } from '@sagegames/game-quiz-master';
import { sudokuRules } from '@sagegames/game-sudoku';
import { preloadDictionary, wordRushRules } from '@sagegames/game-word-rush';
import { wordSearchRules } from '@sagegames/game-word-search';
import { morabarabaRules } from '@sagegames/game-morabaraba';
import { tsoroRules } from '@sagegames/game-tsoro';
import { fanoronaRules } from '@sagegames/game-fanorona';
import { AYO_OPTIONS, definePlugin, DRAUGHTS_OPTIONS, GamePlugin, LEVEL_OPTIONS, WHOT_OPTIONS } from '@sagegames/react-headless';
import { AyoView } from './AyoView';
import { DraughtsView } from './DraughtsView';
import { WhotView } from './WhotView';
import { TsoroYematatuView } from './TsoroYematatuView';
import { DaraView } from './DaraView';
import { MemoryView } from './MemoryView';
import { QuizView } from './QuizView';
import { SudokuView } from './SudokuView';
import { WordRushView } from './WordRushView';
import { WordSearchView } from './WordSearchView';
import { MorabarabaView } from './MorabarabaView';
import { TsoroView } from './TsoroView';
import { FanoronaView } from './FanoronaView';

export const quizMaster = definePlugin({
  rules: quizMasterRules,
  title: 'Quiz Master',
  instructions: 'Answer each question before the timer runs out. Faster answers and streaks score more.',
  View: QuizView,
});

export const memoryMatch = definePlugin({
  rules: memoryMatchRules,
  title: 'Memory Match',
  instructions: 'Flip two cards at a time and find every pair. Pairs found on the first try earn a bonus.',
  View: MemoryView,
});

export const sudoku = definePlugin({
  rules: sudokuRules,
  title: 'Sudoku Arena',
  instructions: 'Fill every row, column and region with each number once. Mistakes and hints cost points.',
  View: SudokuView,
});

export const wordSearch = definePlugin({
  rules: wordSearchRules,
  title: 'Word Search',
  instructions: 'Find every word hidden in the grid. Drag across a word, or tap its first and last letters.',
  View: WordSearchView,
  input: 'drag',
});

export const wordRush = definePlugin({
  rules: wordRushRules,
  title: 'Word Rush',
  instructions: 'Make words of 3+ letters from touching tiles before time runs out. Longer words score more.',
  View: WordRushView,
  input: 'drag',
  // Decode the 115k-word list during the intro, not on the first submit mid-round.
  prepare: preloadDictionary,
});

export const ayo = definePlugin({
  rules: ayoRules,
  title: 'Ayo Olopon',
  instructions: 'Pick one of your six pits to sow its seeds around the board. End in the computer\'s row making 2 or 3 to capture. Take more than 24 seeds to win.',
  View: AyoView,
  options: AYO_OPTIONS,
});

export const draughts = definePlugin({
  rules: draughtsRules,
  title: 'Draughts',
  instructions: 'Tap a piece, then where it goes. Captures are compulsory, and a piece that reaches the far row becomes a flying king. Take all the computer\'s pieces or leave it no move to win.',
  View: DraughtsView,
  options: DRAUGHTS_OPTIONS,
});

export const whot = definePlugin({
  rules: whotRules,
  title: 'Naija Whot',
  instructions: "Play a card that matches the top card's shape or number. 1 is Hold On, 2 is Pick Two, 5 is Pick Three, 8 is Suspension, 14 is General Market, and a Whot card asks for any shape. Nothing to play? Go to market. Empty your hand first to win.",
  View: WhotView,
  options: WHOT_OPTIONS,
});

export const tsoroYematatu = definePlugin({
  rules: tsoroYematatuRules,
  title: 'Tsoro Yematatu',
  instructions: 'Place your three pieces on the triangle, then move one along a line or jump over any piece to an empty point. Get three in a line to win.',
  View: TsoroYematatuView,
  options: LEVEL_OPTIONS,
});

export const dara = definePlugin({
  rules: daraRules,
  title: 'Dara',
  instructions: 'Place your twelve pieces, then move one a step at a time. Make exactly three in a row to take any computer piece. Leave the computer with two pieces, or none that can move, to win.',
  View: DaraView,
  options: LEVEL_OPTIONS,
});

export const morabaraba = definePlugin({
  rules: morabarabaRules,
  title: "Morabaraba",
  instructions: "Place your twelve pieces, then move them along the lines. Three in a line is a mill and shoots a computer piece. With three pieces left you can fly to any point. Leave the computer with two pieces, or none that can move, to win.",
  View: MorabarabaView,
  options: LEVEL_OPTIONS,
});

export const tsoro = definePlugin({
  rules: tsoroRules,
  title: "Tsoro",
  instructions: "Pick one of your holes to sow its seeds anticlockwise around your two rows. Land in a full hole and you keep sowing. End in a full inner hole facing two full computer holes and you capture them. Leave the computer with no seeds to move to win.",
  View: TsoroView,
  options: LEVEL_OPTIONS,
});

export const fanorona = definePlugin({
  rules: fanoronaRules,
  title: "Fanorona",
  instructions: "Move a piece along a line to take by approach (landing next to a computer line) or withdrawal (moving away from one). Captures are compulsory, and a piece that captures may keep capturing in a new direction. Take every computer piece to win.",
  View: FanoronaView,
  options: LEVEL_OPTIONS,
});

/** Every game with its React Native view. Pass to <SageGameProvider games={allGames}>. */
export const allGames: GamePlugin[] = [quizMaster, memoryMatch, sudoku, wordSearch, wordRush, ayo, draughts, whot, tsoroYematatu, dara, morabaraba, tsoro, fanorona];

export { AyoView, DraughtsView, MemoryView, QuizView, SudokuView, WordRushView, WordSearchView, WhotView, TsoroYematatuView, DaraView, MorabarabaView, TsoroView, FanoronaView };
