import { GamePlugin } from '@sagegames/react-headless';
import { AyoView } from './ayo';
import { DraughtsView } from './draughts';
import { WhotView } from './whot';
import { TsoroYematatuView } from './tsoroYematatu';
import { DaraView } from './dara';
import { MemoryView, QuizView, SudokuView, WordRushView, WordSearchView } from './views';
import { MorabarabaView } from './morabaraba';
import { TsoroView } from './tsoro';
import { FanoronaView } from './fanorona';
import { quizMaster } from '../plugins/quizMaster';
import { memoryMatch } from '../plugins/memoryMatch';
import { sudoku } from '../plugins/sudoku';
import { wordSearch } from '../plugins/wordSearch';
import { wordRush } from '../plugins/wordRush';
import { ayo } from '../plugins/ayo';
import { draughts } from '../plugins/draughts';
import { whot } from '../plugins/whot';
import { tsoroYematatu } from '../plugins/tsoroYematatu';
import { dara } from '../plugins/dara';
import { morabaraba } from '../plugins/morabaraba';
import { tsoro } from '../plugins/tsoro';
import { fanorona } from '../plugins/fanorona';

export { quizMaster, memoryMatch, sudoku, wordSearch, wordRush, ayo, draughts, whot, tsoroYematatu, dara, morabaraba, tsoro, fanorona };

/** Every game with its web view. Pass to <SageGameProvider games={allGames}>. */
export const allGames: GamePlugin[] = [quizMaster, memoryMatch, sudoku, wordSearch, wordRush, ayo, draughts, whot, tsoroYematatu, dara, morabaraba, tsoro, fanorona];

export { AyoView, DraughtsView, MemoryView, QuizView, SudokuView, WordRushView, WordSearchView, WhotView, TsoroYematatuView, DaraView, MorabarabaView, TsoroView, FanoronaView };
