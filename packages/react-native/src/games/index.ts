import { GamePlugin } from '@sagegames/react-headless';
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

/** Every game with its React Native view. Pass to <SageGameProvider games={allGames}>. */
export const allGames: GamePlugin[] = [quizMaster, memoryMatch, sudoku, wordSearch, wordRush, ayo, draughts, whot, tsoroYematatu, dara, morabaraba, tsoro, fanorona];

export { AyoView, DraughtsView, MemoryView, QuizView, SudokuView, WordRushView, WordSearchView, WhotView, TsoroYematatuView, DaraView, MorabarabaView, TsoroView, FanoronaView };
