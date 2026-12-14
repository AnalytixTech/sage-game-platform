/**
 * Names, colours and tile art for every game, so the portal shows each one the same way (the picker,
 * app cards, the Theme Studio). The art is the "Game Tiles" set: white line drawings on the game's colour.
 * The SDK has the same drawings (packages/react-headless/src/art.ts); change both together.
 */

export type GameCategory = 'Quiz' | 'Word' | 'Puzzle' | 'African classics';

export interface GameMeta {
  name: string;
  blurb: string;
  color: string;
  /** The darker end of the tile's gradient. */
  shade: string;
  category: GameCategory;
  /** SVG markup inside a 0 0 64 64 box (a fixed string, never user data). */
  art: string;
}

export const GAME_META: Record<string, GameMeta> = {
  game_quiz_001: {
    name: 'Quiz Master',
    blurb: 'Timed trivia across general knowledge, science, geography and more.',
    color: '#8b5cf6',
    shade: '#4c3287',
    category: 'Quiz',
    art: '<path d="M12 14h40v26H28l-12 10V40h-4z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M27 23a5 5 0 1 1 7 4.5c-1.5.8-2 1.7-2 3.5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="35.5" r="2" fill="#ffffff"/>',
  },
  game_word_001: {
    name: 'Word Rush',
    blurb: 'Chain touching letter tiles into words before the timer runs out.',
    color: '#f97316',
    shade: '#883f0c',
    category: 'Word',
    art: '<rect x="10" y="10" width="20" height="20" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="34" y="34" width="20" height="20" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M38 10l-6 12h8l-6 12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  game_memory_001: {
    name: 'Memory Match',
    blurb: 'Flip cards and find every pair in as few moves as you can.',
    color: '#ec4899',
    shade: '#812754',
    category: 'Puzzle',
    art: '<rect x="12" y="16" width="22" height="32" rx="5" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="rotate(-10 23 32)"/><rect x="30" y="14" width="22" height="32" rx="5" fill="#ffffff" transform="rotate(8 41 30)" opacity="0.92"/>',
  },
  game_word_search_001: {
    name: 'Word Search',
    blurb: 'Find the hidden words in a grid of letters.',
    color: '#10b981',
    shade: '#086546',
    category: 'Word',
    art: '<circle cx="28" cy="28" r="14" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M38 38l14 14" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M22 28h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  game_sudoku_001: {
    name: 'Sudoku Arena',
    blurb: 'Fill the grid so every row, column and box has 1 to 9.',
    color: '#3b82f6',
    shade: '#204787',
    category: 'Puzzle',
    art: '<rect x="12" y="12" width="40" height="40" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M25.3 12v40M38.6 12v40M12 25.3h40M12 38.6h40" stroke="#ffffff" stroke-width="2.5"/><rect x="27" y="27" width="10" height="10" rx="2" fill="#ffffff"/>',
  },
  game_ayo_001: {
    name: 'Ayo Olopon',
    blurb: 'Sow seeds round the board and capture more than the computer.',
    color: '#c08a2e',
    shade: '#694b19',
    category: 'African classics',
    art: '<rect x="6" y="18" width="52" height="28" rx="12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="18" cy="27" r="4" fill="#ffffff"/><circle cx="18" cy="38" r="4" fill="#ffffff"/><circle cx="32" cy="27" r="4" fill="#ffffff"/><circle cx="32" cy="38" r="4" fill="#ffffff"/><circle cx="46" cy="27" r="4" fill="#ffffff"/><circle cx="46" cy="38" r="4" fill="#ffffff"/>',
  },
  game_draughts_001: {
    name: 'Draughts',
    blurb: 'Six African rule sets, on a 10 by 10 board by default.',
    color: '#94a3b8',
    shade: '#515965',
    category: 'African classics',
    art: '<ellipse cx="32" cy="38" rx="18" ry="8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M14 30v8M50 30v8" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="32" cy="30" rx="18" ry="8" fill="#ffffff"/>',
  },
  game_whot_001: {
    name: 'Naija Whot',
    blurb: 'Match the shape or number and empty your hand first.',
    color: '#e11d48',
    shade: '#7b0f27',
    category: 'African classics',
    art: '<rect x="16" y="8" width="32" height="48" rx="6" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="26" r="7" fill="#ffffff"/><rect x="26" y="38" width="12" height="10" rx="1.5" fill="#ffffff"/>',
  },
  game_tsoro_yematatu_001: {
    name: 'Tsoro Yematatu',
    blurb: 'Get three in a line on the triangle board.',
    color: '#06b6d4',
    shade: '#036474',
    category: 'African classics',
    art: '<path d="M32 8L56 52H8z" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 8v44M20 30h24" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="32" cy="30" r="4" fill="#ffffff"/><circle cx="8" cy="52" r="4" fill="#ffffff"/>',
  },
  game_dara_001: {
    name: 'Dara',
    blurb: 'Make lines of three to take the computer’s pieces.',
    color: '#eab308',
    shade: '#806204',
    category: 'African classics',
    art: '<circle cx="16" cy="16" r="4.5" fill="#ffffff"/><circle cx="16" cy="32" r="4.5" fill="#ffffff"/><circle cx="16" cy="48" r="4.5" fill="#ffffff"/><circle cx="32" cy="16" r="4.5" fill="#ffffff"/><circle cx="32" cy="32" r="4.5" fill="#ffffff"/><circle cx="32" cy="48" r="4.5" fill="#ffffff"/><circle cx="48" cy="16" r="4.5" fill="#ffffff"/><circle cx="48" cy="32" r="4.5" fill="#ffffff"/><circle cx="48" cy="48" r="4.5" fill="#ffffff"/><path d="M12 32h40" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  game_morabaraba_001: {
    name: 'Morabaraba',
    blurb: 'Form mills on the nested squares and block the computer.',
    color: '#84cc16',
    shade: '#48700c',
    category: 'African classics',
    art: '<rect x="8" y="8" width="48" height="48" rx="3" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="20" y="20" width="24" height="24" rx="2" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 8v12M32 44v12M8 32h12M44 32h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  game_tsoro_001: {
    name: 'Tsoro',
    blurb: 'The four-row sowing game from Zimbabwe.',
    color: '#d9603b',
    shade: '#773420',
    category: 'African classics',
    art: '<circle cx="14" cy="14" r="4" fill="#ffffff"/><circle cx="26" cy="14" r="4" fill="#ffffff"/><circle cx="38" cy="14" r="4" fill="#ffffff"/><circle cx="50" cy="14" r="4" fill="#ffffff"/><circle cx="14" cy="26" r="4" fill="#ffffff"/><circle cx="26" cy="26" r="4" fill="#ffffff"/><circle cx="38" cy="26" r="4" fill="#ffffff"/><circle cx="50" cy="26" r="4" fill="#ffffff"/><circle cx="14" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="26" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="38" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="50" cy="38" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="14" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="26" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="38" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="50" cy="50" r="4" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  game_fanorona_001: {
    name: 'Fanorona',
    blurb: 'Capture by approach and withdrawal on the Malagasy board.',
    color: '#6366f1',
    shade: '#363884',
    category: 'African classics',
    art: '<rect x="8" y="14" width="48" height="36" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M32 14v36M8 32h48M8 14l24 18 24-18M8 50l24-18 24 18" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
};

/** The order games are listed in: the five originals, then the African classics. */
export const GAME_ORDER = Object.keys(GAME_META);

export const gameName = (id: string, fallback?: string) => GAME_META[id]?.name ?? fallback ?? id;

/** Sort ids into the catalogue order, unknown ones last. */
export const sortGameIds = (ids: string[]) =>
  [...ids].sort((a, b) => (GAME_ORDER.indexOf(a) + 1 || 999) - (GAME_ORDER.indexOf(b) + 1 || 999));
