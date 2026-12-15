/**
 * Peg Solitaire boards on a 7 × 7 grid (cell = row * 7 + column), the jumps they allow, their
 * eight symmetries, and worked solutions for the full boards (found once by the solver in
 * solver.ts and checked by the tests), so every full-board game starts from a position we know
 * can be finished.
 */

export type PegBoard = 'english' | 'european';
export const PEG_BOARDS: readonly PegBoard[] = ['english', 'european'];
export const PEG_SIZE = 7;
export const PEG_CELLS = PEG_SIZE * PEG_SIZE;
export const PEG_CENTRE = 24;

/** A jump: the peg on `from` hops over `over` into the hole on `to`. */
export interface PegJump {
  from: number;
  over: number;
  to: number;
}

/** Whether a grid cell is a hole on the board: English is the 33-hole cross, European adds the four 1-2-1 corner steps (37). */
export function pegOnBoard(board: PegBoard, cell: number): boolean {
  if (cell < 0 || cell >= PEG_CELLS) return false;
  const r = Math.floor(cell / PEG_SIZE);
  const c = cell % PEG_SIZE;
  if ((r >= 2 && r <= 4) || (c >= 2 && c <= 4)) return true;
  return board === 'european' && (r === 1 || r === 5) && (c === 1 || c === 5);
}

const HOLES: Record<PegBoard, number[]> = {
  english: Array.from({ length: PEG_CELLS }, (_, i) => i).filter((i) => pegOnBoard('english', i)),
  european: Array.from({ length: PEG_CELLS }, (_, i) => i).filter((i) => pegOnBoard('european', i)),
};

/** The board's holes, in reading order. */
export const pegHoles = (board: PegBoard): readonly number[] => HOLES[board];

function buildJumps(board: PegBoard): PegJump[] {
  const out: PegJump[] = [];
  for (const from of HOLES[board]) {
    const r = Math.floor(from / PEG_SIZE);
    const c = from % PEG_SIZE;
    for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const r2 = r + 2 * dr;
      const c2 = c + 2 * dc;
      if (r2 < 0 || c2 < 0 || r2 >= PEG_SIZE || c2 >= PEG_SIZE) continue;
      const over = (r + dr) * PEG_SIZE + c + dc;
      const to = r2 * PEG_SIZE + c2;
      if (pegOnBoard(board, over) && pegOnBoard(board, to)) out.push({ from, over, to });
    }
  }
  return out;
}

const JUMPS: Record<PegBoard, PegJump[]> = { english: buildJumps('english'), european: buildJumps('european') };

/** Every jump the board's shape allows (pegs not considered), in a fixed order. */
export const pegJumpsOf = (board: PegBoard): readonly PegJump[] => JUMPS[board];

/** The jump from `from` to `to`, if the shape allows one (two cells apart in a row or column). */
export function pegJumpBetween(board: PegBoard, from: number, to: number): PegJump | null {
  return JUMPS[board].find((j) => j.from === from && j.to === to) ?? null;
}

/** The eight symmetries of the square grid, each a map from cell to cell. Both boards are symmetric under all eight. */
export const PEG_SYMMETRIES: readonly (readonly number[])[] = Array.from({ length: 8 }, (_, s) =>
  Array.from({ length: PEG_CELLS }, (_, i) => {
    let r = Math.floor(i / PEG_SIZE);
    let c = i % PEG_SIZE;
    if (s & 1) [r, c] = [c, r];
    if (s & 2) r = PEG_SIZE - 1 - r;
    if (s & 4) c = PEG_SIZE - 1 - c;
    return r * PEG_SIZE + c;
  })
);

/** A worked game from a full board with one hole at `start`; `toMark` solutions end on the board's mark. */
export interface PegWorkedGame {
  board: PegBoard;
  start: number;
  end: number;
  toMark: boolean;
  /** Jumps as [from, to]. */
  moves: readonly (readonly [number, number])[];
}

export const PEG_WORKED_GAMES: readonly PegWorkedGame[] = [
  { board: 'english', start: 2, end: 44, toMark: false, moves: [[4, 2], [17, 3], [2, 4], [15, 17], [18, 16], [4, 18], [16, 2], [25, 11], [20, 18], [11, 25], [29, 15], [14, 16], [23, 9], [2, 16], [28, 14], [31, 17], [17, 15], [14, 16], [33, 31], [37, 23], [16, 30], [46, 32], [25, 39], [27, 25], [44, 46], [46, 32], [31, 33], [34, 32], [25, 39], [39, 37], [30, 44]] },
  { board: 'english', start: 3, end: 45, toMark: false, moves: [[17, 3], [15, 17], [2, 16], [4, 2], [17, 15], [14, 16], [18, 4], [20, 18], [23, 9], [2, 16], [21, 23], [23, 9], [25, 23], [27, 25], [25, 11], [4, 18], [30, 16], [9, 23], [28, 30], [31, 29], [39, 25], [34, 32], [44, 30], [23, 37], [46, 44], [44, 30], [29, 31], [31, 33], [18, 32], [33, 31], [31, 45]] },
  { board: 'english', start: 9, end: 30, toMark: false, moves: [[11, 9], [24, 10], [3, 17], [22, 24], [9, 23], [14, 16], [17, 15], [19, 17], [24, 10], [28, 14], [14, 16], [23, 9], [2, 16], [32, 18], [27, 25], [25, 11], [4, 18], [34, 32], [38, 24], [29, 31], [31, 17], [17, 19], [20, 18], [39, 25], [25, 11], [11, 9], [9, 23], [44, 30], [23, 37], [46, 44], [44, 30]] },
  { board: 'english', start: 10, end: 31, toMark: false, moves: [[24, 10], [3, 17], [22, 24], [9, 23], [14, 16], [17, 15], [19, 17], [4, 18], [17, 19], [20, 18], [24, 22], [21, 23], [25, 11], [27, 25], [30, 16], [28, 30], [32, 18], [11, 25], [34, 32], [31, 33], [37, 23], [23, 9], [2, 16], [15, 17], [46, 32], [25, 39], [44, 46], [46, 32], [33, 31], [38, 24], [17, 31]] },
  { board: 'english', start: 16, end: 19, toMark: false, moves: [[2, 16], [4, 2], [11, 9], [24, 10], [9, 11], [15, 17], [18, 16], [20, 18], [18, 4], [23, 9], [2, 16], [29, 15], [15, 17], [31, 29], [28, 30], [14, 28], [33, 31], [31, 29], [28, 30], [34, 20], [45, 31], [31, 29], [44, 30], [29, 31], [46, 32], [31, 33], [33, 19], [20, 18], [25, 11], [4, 18], [17, 19]] },
  { board: 'english', start: 17, end: 14, toMark: false, moves: [[3, 17], [24, 10], [15, 17], [2, 16], [10, 24], [19, 17], [4, 18], [17, 19], [20, 18], [23, 9], [21, 23], [24, 22], [25, 11], [27, 25], [29, 15], [14, 16], [9, 23], [32, 18], [11, 25], [34, 32], [31, 33], [46, 32], [25, 39], [44, 46], [46, 32], [33, 31], [38, 24], [24, 22], [37, 23], [23, 21], [28, 14]] },
  { board: 'english', start: 24, end: 24, toMark: true, moves: [[10, 24], [15, 17], [2, 16], [4, 2], [17, 15], [14, 16], [18, 4], [20, 18], [23, 9], [2, 16], [21, 23], [23, 9], [25, 23], [27, 25], [25, 11], [4, 18], [30, 16], [9, 23], [28, 30], [31, 29], [39, 25], [34, 32], [44, 30], [23, 37], [46, 44], [44, 30], [29, 31], [31, 33], [18, 32], [33, 31], [38, 24]] },
  { board: 'english', start: 3, end: 24, toMark: true, moves: [[17, 3], [15, 17], [2, 16], [4, 2], [17, 15], [14, 16], [18, 4], [20, 18], [23, 9], [2, 16], [21, 23], [23, 9], [25, 23], [27, 25], [25, 11], [4, 18], [30, 16], [9, 23], [28, 30], [31, 29], [39, 25], [34, 32], [44, 30], [23, 37], [46, 44], [44, 30], [29, 31], [31, 33], [18, 32], [33, 31], [38, 24]] },
  { board: 'european', start: 10, end: 38, toMark: true, moves: [[8, 10], [11, 9], [22, 8], [8, 10], [17, 15], [3, 17], [14, 16], [17, 15], [19, 17], [24, 10], [28, 14], [14, 16], [23, 9], [2, 16], [33, 19], [12, 26], [31, 33], [29, 31], [33, 19], [20, 18], [25, 11], [4, 18], [44, 30], [46, 32], [31, 33], [34, 32], [45, 31], [31, 33], [40, 26], [27, 25], [25, 11], [11, 9], [9, 23], [23, 37], [36, 38]] },
  { board: 'european', start: 17, end: 28, toMark: false, moves: [[3, 17], [8, 10], [11, 9], [22, 8], [8, 10], [17, 15], [14, 16], [19, 17], [17, 15], [28, 14], [33, 19], [12, 26], [31, 33], [29, 31], [33, 19], [20, 18], [25, 11], [4, 18], [44, 30], [46, 32], [31, 33], [34, 32], [45, 31], [31, 33], [40, 26], [27, 25], [25, 11], [11, 9], [2, 16], [15, 17], [17, 31], [31, 29], [36, 22], [23, 21], [14, 28]] },
];
