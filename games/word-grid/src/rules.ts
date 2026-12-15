import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import { isDictionaryWord } from '@sagegames/game-word-rush';

export const WORD_GRID_GAME_ID = 'game_word_grid_001';

/**
 * Word Grid: a crossword tile game for two, you against the computer (or a friend).
 *
 * Each player has a rack of seven letter tiles. On your turn you lay one or more tiles in a single
 * row or column so that they read as a word with the tiles already on the board, and every new
 * word made across or down must be a real word. The first word goes through the centre square.
 * A word scores the values of its letters; the coloured squares double or triple a new letter or
 * the whole word. Using all seven tiles at once earns a bonus. Instead of playing you may swap
 * some tiles with the bag (while it holds at least seven) or pass. The game ends when the bag is
 * empty and one player has used every tile, or after six scoreless turns in a row; tiles left on a
 * rack then count against their owner, and the player who went out gains them.
 *
 * Board cells are numbered row by row from the top left (cell = row * 15 + col). The premium layout,
 * the letter counts and the tile values are this game's own.
 */

export type WordGridLevel = 'easy' | 'medium' | 'hard';
export type WordGridPremium = '' | 'L2' | 'L3' | 'W2' | 'W3';

export const WORD_GRID_SIZE = 15;
export const WORD_GRID_CELLS = WORD_GRID_SIZE * WORD_GRID_SIZE;
export const WORD_GRID_CENTRE = 112;
export const WORD_GRID_RACK = 7;
/** Points for using all seven tiles in one play. */
export const WORD_GRID_FULL_RACK_BONUS = 40;
/** The longest word the word list holds. */
export const WORD_GRID_MAX_WORD = 8;
/** A wild tile on a rack; once played it stands for the letter its player chose. */
export const WORD_GRID_WILD = '*';
/** Scoreless turns in a row (both players' turns counted) that end the game. */
export const WORD_GRID_SCORELESS_END = 6;

/**
 * One quarter of the board (rows and columns 0 to 7; the board mirrors it both ways).
 * T triples the word, W doubles it, l triples a letter, d doubles a letter; * is the centre (doubles the word).
 */
const QUADRANT = ['...T...l', '.W...d..', '....l...', 'T.....Wd', '..l.....', '.d...W..', '...W...d', 'l..d..d*'];
const QUAD_PREMIUM: Record<string, WordGridPremium> = { '.': '', T: 'W3', W: 'W2', l: 'L3', d: 'L2', '*': 'W2' };

/** The premium square at each cell. */
export const WORD_GRID_PREMIUMS: ReadonlyArray<WordGridPremium> = Array.from({ length: WORD_GRID_CELLS }, (_, cell) => {
  const r = Math.floor(cell / WORD_GRID_SIZE);
  const c = cell % WORD_GRID_SIZE;
  return QUAD_PREMIUM[QUADRANT[r <= 7 ? r : 14 - r][c <= 7 ? c : 14 - c]];
});

/** How many of each letter the bag holds, and what each is worth. */
export const WORD_GRID_LETTERS: Readonly<Record<string, readonly [count: number, value: number]>> = {
  a: [8, 1], b: [2, 3], c: [3, 3], d: [4, 2], e: [12, 1], f: [2, 4], g: [3, 3], h: [3, 3], i: [8, 1],
  j: [1, 9], k: [1, 6], l: [5, 2], m: [3, 3], n: [6, 1], o: [7, 1], p: [2, 3], q: [1, 10], r: [6, 1],
  s: [5, 1], t: [6, 1], u: [4, 2], v: [2, 5], w: [2, 4], x: [1, 8], y: [2, 4], z: [1, 10],
};
/** Wild tiles in the bag when they are switched on. */
export const WORD_GRID_WILD_COUNT = 2;

/** What a tile on a rack is worth ('*' is worth nothing). */
export const wordGridValue = (letter: string): number => WORD_GRID_LETTERS[letter]?.[1] ?? 0;

/** The two-letter words this game accepts (the main word list starts at three letters). */
const TWO_LETTER_WORDS = new Set(
  'ab ad ah ai am an as at aw ax ay be bi bo by da de do eh el em en er es ex fa go ha he hi hm ho id if in is it jo ka la li lo ma me mi mo mu my na ne no nu of oh oi ok om on op or os ow ox oy pa pe pi po qi re sh si so ta ti to uh um un up us we wo xi xu ya ye yo za'.split(' ')
);

/** True when `word` (lowercase) is accepted on the board: two letters from this game's own list, three to eight from the word list. */
export function isWordGridWord(word: string): boolean {
  if (word.length === 2) return TWO_LETTER_WORDS.has(word);
  return word.length >= 3 && word.length <= WORD_GRID_MAX_WORD && isDictionaryWord(word);
}

export interface WordGridConfig {
  level: WordGridLevel;
  /** Two wild tiles in the bag. On by default. */
  wildTiles: boolean;
  /** Both racks face up, for learning. Off by default. */
  openRacks: boolean;
}

/** A tile on the board: the cell, the letter it reads as, and whether it is a wild tile (worth nothing). */
export interface WordGridTile {
  cell: number;
  letter: string;
  wild: boolean;
}

/** A tile laid from the rack, as tapped: the cell, the rack position, and the letter a wild tile stands for. */
export interface WordGridPlacement {
  cell: number;
  index: number;
  letter?: string;
}

export interface WordGridWord {
  word: string;
  cells: number[];
  points: number;
}

export interface WordGridTurn {
  by: 'you' | 'cpu';
  kind: 'play' | 'exchange' | 'pass';
  tiles?: WordGridTile[];
  words?: string[];
  points: number;
  /** Tiles swapped with the bag. */
  count?: number;
}

export interface WordGridState {
  level: WordGridLevel;
  wildTiles: boolean;
  openRacks: boolean;
  seed: string;
  /** Lowercase letters, '' where empty. */
  board: string[];
  /** Cells holding wild tiles. */
  wild: number[];
  /** [yours, the computer's]: letters, '*' for a wild tile; '' where hidden. */
  racks: [string[], string[]];
  /** Tiles still to draw, drawn from the end; '' in views. */
  bag: string[];
  scores: [number, number];
  /** Your turns so far. */
  moves: number;
  plies: number;
  /** Scoreless turns in a row. */
  scoreless: number;
  /** Most points in one play, by player. */
  best: [number, number];
  /** Plays that used all seven tiles, by player. */
  fullRacks: [number, number];
  /** Plays made (not swaps or passes), by player. */
  plays: [number, number];
  lastTurns: WordGridTurn[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'out_of_tiles' | 'scoreless';
  /** Points each player gained or lost for tiles left at the end. */
  finalAdjust?: [number, number];
  elapsedMs: number;
}

export interface WordGridResult {
  outcome: 'win' | 'loss' | 'draw';
  points: number;
  opponent: number;
  bestPlay: number;
  fullRacks: number;
  plays: number;
  level: WordGridLevel;
}

export type WordGridAction =
  | RulesAction<'PLAY', { tiles: WordGridPlacement[] }>
  | RulesAction<'EXCHANGE', { tiles: number[] }>
  | RulesAction<'PASS', Record<string, never>>;

const LOG_SIZE = 6;
const LEVEL_MULTIPLIER: Record<WordGridLevel, number> = { easy: 1, medium: 1.25, hard: 1.5 };
const WIN_BONUS = 100;
const DRAW_BONUS = 40;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const N = WORD_GRID_SIZE;

// ---------------------------------------------------------------- Checking and scoring a play

export type WordGridProblem = 'no_tiles' | 'bad_tile' | 'occupied' | 'not_in_line' | 'gap' | 'centre' | 'too_short' | 'not_connected' | 'too_long' | 'not_a_word';

export type WordGridCheck = { ok: true; words: WordGridWord[]; points: number; bonus: number } | { ok: false; problem: WordGridProblem; word?: string };

const isLetter = (s: unknown): s is string => typeof s === 'string' && s.length === 1 && s >= 'a' && s <= 'z';

/** The run of letters through `cell` along a line (step 1 across, 15 down) on `get`. */
function runThrough(get: (cell: number) => string, cell: number, across: boolean): number[] {
  const step = across ? 1 : N;
  const r = Math.floor(cell / N);
  const inLine = (p: number) => p >= 0 && p < WORD_GRID_CELLS && (!across || Math.floor(p / N) === r);
  let start = cell;
  while (inLine(start - step) && get(start - step)) start -= step;
  const out: number[] = [];
  for (let p = start; inLine(p) && get(p); p += step) out.push(p);
  return out;
}

function scoreWord(cells: readonly number[], letterAt: (cell: number) => string, isWild: (cell: number) => boolean, fresh: ReadonlyMap<number, unknown>): number {
  let sum = 0;
  let mult = 1;
  for (const cell of cells) {
    let v = isWild(cell) ? 0 : wordGridValue(letterAt(cell));
    if (fresh.has(cell)) {
      const prem = WORD_GRID_PREMIUMS[cell];
      if (prem === 'L2') v *= 2;
      else if (prem === 'L3') v *= 3;
      else if (prem === 'W2') mult *= 2;
      else if (prem === 'W3') mult *= 3;
    }
    sum += v;
  }
  return sum * mult;
}

/**
 * Check a play of `tiles` on `board` and score it: every word it makes, the points, and the
 * full-rack bonus. With `checkWords` false the words are only scored (the computer's search has
 * already checked them).
 */
export function checkWordGridPlay(board: readonly string[], wild: readonly number[], tiles: readonly WordGridTile[], checkWords = true): WordGridCheck {
  if (tiles.length === 0) return { ok: false, problem: 'no_tiles' };
  if (tiles.length > WORD_GRID_RACK) return { ok: false, problem: 'bad_tile' };
  const fresh = new Map<number, WordGridTile>();
  for (const t of tiles) {
    if (!isNonNegativeInt(t.cell) || t.cell >= WORD_GRID_CELLS || !isLetter(t.letter) || fresh.has(t.cell)) return { ok: false, problem: 'bad_tile' };
    if (board[t.cell]) return { ok: false, problem: 'occupied' };
    fresh.set(t.cell, t);
  }
  const get = (cell: number) => fresh.get(cell)?.letter ?? board[cell];
  const rows = new Set(tiles.map((t) => Math.floor(t.cell / N)));
  const cols = new Set(tiles.map((t) => t.cell % N));
  if (rows.size > 1 && cols.size > 1) return { ok: false, problem: 'not_in_line' };
  const single = tiles.length === 1;
  const first = !board.some((ch) => ch);
  // The direction of the main word: the line the tiles share (a single tile: the way it reaches other letters, across first).
  let across = rows.size === 1 && !single;
  if (single) {
    const c = tiles[0].cell;
    across = runThrough(get, c, true).length > 1 || runThrough(get, c, false).length <= 1;
  }
  const main = runThrough(get, tiles[0].cell, across);
  if (!tiles.every((t) => main.includes(t.cell))) return { ok: false, problem: 'gap' };
  if (first) {
    if (!fresh.has(WORD_GRID_CENTRE)) return { ok: false, problem: 'centre' };
    if (main.length < 2) return { ok: false, problem: 'too_short' };
  } else {
    const touches = tiles.some((t) => {
      const r = Math.floor(t.cell / N);
      const c = t.cell % N;
      return (r > 0 && board[t.cell - N]) || (r < N - 1 && board[t.cell + N]) || (c > 0 && board[t.cell - 1]) || (c < N - 1 && board[t.cell + 1]);
    });
    if (!touches) return { ok: false, problem: 'not_connected' };
  }
  const lines: number[][] = [];
  if (main.length > 1) lines.push(main);
  for (const t of tiles) {
    const cross = runThrough(get, t.cell, !across);
    if (cross.length > 1) lines.push(cross);
  }
  if (!lines.length) return { ok: false, problem: 'too_short' };
  const wildSet = new Set(wild);
  for (const t of tiles) if (t.wild) wildSet.add(t.cell);
  const words: WordGridWord[] = [];
  for (const cells of lines) {
    const word = cells.map(get).join('');
    if (checkWords) {
      if (word.length > WORD_GRID_MAX_WORD) return { ok: false, problem: 'too_long', word };
      if (!isWordGridWord(word)) return { ok: false, problem: 'not_a_word', word };
    }
    words.push({ word, cells, points: scoreWord(cells, get, (p) => wildSet.has(p), fresh) });
  }
  const bonus = tiles.length === WORD_GRID_RACK ? WORD_GRID_FULL_RACK_BONUS : 0;
  return { ok: true, words, points: words.reduce((n, w) => n + w.points, 0) + bonus, bonus };
}

/** The tiles a placement lays from `rack`, or null when it names a tile that isn't there or a wild tile without its letter. */
export function wordGridTilesFor(rack: readonly string[], placements: readonly WordGridPlacement[]): WordGridTile[] | null {
  const used = new Set<number>();
  const out: WordGridTile[] = [];
  for (const p of placements) {
    if (!isNonNegativeInt(p.index) || p.index >= rack.length || used.has(p.index)) return null;
    used.add(p.index);
    const tile = rack[p.index];
    if (tile === WORD_GRID_WILD) {
      if (!isLetter(p.letter)) return null;
      out.push({ cell: p.cell, letter: p.letter, wild: true });
    } else {
      if (!isLetter(tile) || (p.letter !== undefined && p.letter !== tile)) return null;
      out.push({ cell: p.cell, letter: tile, wild: false });
    }
  }
  return out;
}

/** Check a placement from your rack, for the views (what the play would make, or why it can't be made). */
export function wordGridPreview(state: WordGridState, placements: readonly WordGridPlacement[]): WordGridCheck {
  const tiles = wordGridTilesFor(state.racks[0], placements);
  if (!tiles) return { ok: false, problem: 'bad_tile' };
  return checkWordGridPlay(state.board, state.wild, tiles);
}

/** True while the bag holds enough tiles to swap some (at least a full rack). */
export const wordGridCanExchange = (state: Pick<WordGridState, 'bag' | 'over'>) => !state.over && state.bag.length >= WORD_GRID_RACK;

// ---------------------------------------------------------------- The computer's search

export interface WordGridCandidate {
  tiles: WordGridTile[];
  /** Rack positions used, in the same order as `tiles`. */
  indexes: number[];
  points: number;
  main: string;
}

export interface WordGridSearch {
  /** Longest main word it looks for. */
  maxLen: number;
  /** Most steps (letters tried and words looked up) for one move. */
  budget: number;
  /** Letters a wild tile may stand for. */
  wildLetters: string;
}

export const WORD_GRID_SEARCH: Readonly<Record<WordGridLevel, WordGridSearch>> = {
  easy: { maxLen: 4, budget: 150_000, wildLetters: '' },
  medium: { maxLen: 6, budget: 500_000, wildLetters: 'eas' },
  hard: { maxLen: 8, budget: 1_400_000, wildLetters: 'esairtnold' },
};

const bitOf = (ch: string) => 1 << (ch.charCodeAt(0) - 97);
const ALL_LETTERS = (1 << 26) - 1;

/**
 * Every play the computer finds for `rack` within its search budget: from each anchor (an empty
 * square next to a tile), words are built along each row and column from the rack, and only
 * letters that also make good words across the line (the cross-checks) are tried.
 */
export function wordGridCandidates(board: readonly string[], wild: readonly number[], rack: readonly string[], settings: WordGridSearch = WORD_GRID_SEARCH.hard): WordGridCandidate[] {
  const ctx = { nodes: 0 };
  const empty = !board.some((ch) => ch);
  const anchor: boolean[] = board.map((ch, p) => {
    if (ch) return false;
    if (empty) return p === WORD_GRID_CENTRE;
    const r = Math.floor(p / N);
    const c = p % N;
    return !!((r > 0 && board[p - N]) || (r < N - 1 && board[p + N]) || (c > 0 && board[p - 1]) || (c < N - 1 && board[p + 1]));
  });
  const found = new Map<string, WordGridTile[]>();
  const letterCount = new Map<string, number>();
  let wilds = 0;
  for (const t of rack) {
    if (t === WORD_GRID_WILD) wilds++;
    else if (isLetter(t)) letterCount.set(t, (letterCount.get(t) ?? 0) + 1);
  }
  const letters = [...letterCount.keys()].sort();
  const get = (p: number) => board[p];

  /** For one direction: the letters each empty cell may hold (by the word across the line), and whether it has such a word. */
  const crossChecks = (across: boolean) => {
    const masks = new Int32Array(WORD_GRID_CELLS).fill(ALL_LETTERS);
    const has = new Uint8Array(WORD_GRID_CELLS);
    for (let p = 0; p < WORD_GRID_CELLS; p++) {
      if (board[p]) continue;
      const r = Math.floor(p / N);
      const c = p % N;
      const near = across ? (r > 0 && board[p - N]) || (r < N - 1 && board[p + N]) : (c > 0 && board[p - 1]) || (c < N - 1 && board[p + 1]);
      if (!near) continue;
      has[p] = 1;
      const run = runThrough((q) => (q === p ? '?' : get(q)), p, !across);
      const at = run.indexOf(p);
      const before = run.slice(0, at).map(get).join('');
      const after = run.slice(at + 1).map(get).join('');
      let mask = 0;
      if (run.length <= WORD_GRID_MAX_WORD) {
        for (const ch of LETTERS) {
          ctx.nodes++;
          if (isWordGridWord(before + ch + after)) mask |= bitOf(ch);
        }
      }
      masks[p] = mask;
    }
    return { masks, has };
  };
  const acrossChecks = crossChecks(true);
  const downChecks = crossChecks(false);

  const search = (useWild: boolean) => {
    for (let line = 0; line < N; line++) {
      for (const across of [true, false]) {
        const checks = across ? acrossChecks : downChecks;
        const at = (i: number) => (across ? line * N + i : i * N + line);
        for (let s = 0; s < N; s++) {
          if (ctx.nodes > settings.budget) return;
          if (s > 0 && board[at(s - 1)]) continue;
          let reach = false;
          for (let i = s; i < Math.min(N, s + settings.maxLen); i++) {
            if (anchor[at(i)]) {
              reach = true;
              break;
            }
          }
          if (!reach) continue;
          const placed: WordGridTile[] = [];
          let wildLeft = useWild ? wilds : 0;
          let usedWild = false;
          const dfs = (i: number, word: string, touched: boolean) => {
            if (i >= N || word.length >= settings.maxLen || ctx.nodes > settings.budget) return;
            const p = at(i);
            const next = (w: string, t: boolean) => {
              const end = i + 1 >= N || !board[at(i + 1)];
              if (end && placed.length > 0 && t && w.length >= 2 && (!useWild || usedWild)) {
                ctx.nodes++;
                if (isWordGridWord(w)) {
                  const key = placed.map((x) => `${x.cell}${x.letter}${x.wild ? '*' : ''}`).sort().join(',');
                  if (!found.has(key)) found.set(key, placed.slice());
                }
              }
              dfs(i + 1, w, t);
            };
            if (board[p]) {
              next(word + board[p], true);
              return;
            }
            if (placed.length >= rack.length) return;
            const mask = checks.masks[p];
            const t = touched || anchor[p] || checks.has[p] === 1;
            for (const ch of letters) {
              const n = letterCount.get(ch)!;
              if (!n || !(mask & bitOf(ch))) continue;
              ctx.nodes++;
              letterCount.set(ch, n - 1);
              placed.push({ cell: p, letter: ch, wild: false });
              next(word + ch, t);
              placed.pop();
              letterCount.set(ch, n);
            }
            if (wildLeft > 0) {
              for (const ch of settings.wildLetters) {
                if (!(mask & bitOf(ch))) continue;
                ctx.nodes++;
                wildLeft--;
                const was = usedWild;
                usedWild = true;
                placed.push({ cell: p, letter: ch, wild: true });
                next(word + ch, t);
                placed.pop();
                usedWild = was;
                wildLeft++;
              }
            }
          };
          dfs(s, '', false);
        }
      }
    }
  };

  // Plays without a wild tile first, then (with what is left of the budget) plays that use one.
  search(false);
  if (wilds > 0 && settings.wildLetters) search(true);

  const out: WordGridCandidate[] = [];
  for (const tiles of found.values()) {
    const checked = checkWordGridPlay(board, wild, tiles, false);
    if (!checked.ok) continue;
    const indexes: number[] = [];
    const taken = new Set<number>();
    for (const t of tiles) {
      const want = t.wild ? WORD_GRID_WILD : t.letter;
      const i = rack.findIndex((x, k) => x === want && !taken.has(k));
      taken.add(i);
      indexes.push(i);
    }
    out.push({ tiles, indexes, points: checked.points, main: checked.words[0].word });
  }
  return out;
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

/** How good the tiles kept on the rack are, roughly in points (for the hard computer). */
function leaveValue(rack: readonly string[]): number {
  let v = 0;
  const seen = new Set<string>();
  let vowels = 0;
  let wilds = 0;
  for (const t of rack) {
    if (t === WORD_GRID_WILD) {
      v += 10;
      wilds++;
    } else if (t === 's' && !seen.has('s')) v += 4;
    else if (seen.has(t)) v -= 3;
    if (VOWELS.has(t)) vowels++;
    seen.add(t);
  }
  if (rack.includes('q') && !rack.includes('u')) v -= 6;
  const letters = rack.length - wilds;
  v -= 2 * Math.abs(vowels - Math.round(letters * 0.4));
  return v;
}

/** The computer's turn for player `side` (1 is the computer). Deterministic for a seed and ply, so the server's replay matches. */
export function chooseWordGridMove(state: WordGridState, side: 0 | 1 = 1, level: WordGridLevel = state.level): WordGridAction {
  const rng = createRng(`${state.seed}|${state.plies}`).fork('word-grid-cpu');
  const rack = state.racks[side];
  const candidates = wordGridCandidates(state.board, state.wild, rack, WORD_GRID_SEARCH[level]);
  if (candidates.length) {
    let pick: WordGridCandidate;
    if (level === 'easy') {
      const byLow = candidates.sort((a, b) => a.points - b.points || a.main.localeCompare(b.main));
      pick = byLow[rng.int(Math.max(1, Math.ceil(byLow.length / 2)))];
    } else if (level === 'medium') {
      const byHigh = candidates.sort((a, b) => b.points - a.points || a.main.localeCompare(b.main));
      pick = byHigh[rng.int(Math.min(5, byHigh.length))];
    } else {
      const value = (c: WordGridCandidate) => {
        const kept = rack.filter((_, i) => !c.indexes.includes(i));
        return c.points + (state.bag.length > 0 ? leaveValue(kept) : -kept.reduce((n, t) => n + wordGridValue(t), 0));
      };
      pick = candidates.map((c) => ({ c, v: value(c) })).sort((a, b) => b.v - a.v || a.c.main.localeCompare(b.c.main))[0].c;
    }
    return { type: 'PLAY', payload: { tiles: pick.tiles.map((t, k) => (t.wild ? { cell: t.cell, index: pick.indexes[k], letter: t.letter } : { cell: t.cell, index: pick.indexes[k] })) } };
  }
  if (state.bag.length >= WORD_GRID_RACK) {
    // Keep a wild tile and (on hard) one S; swap the rest.
    let keptS = false;
    const swap = rack
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => {
        if (level !== 'easy' && t === WORD_GRID_WILD) return false;
        if (level === 'hard' && t === 's' && !keptS) return !(keptS = true);
        return true;
      })
      .map(({ i }) => i);
    if (swap.length) return { type: 'EXCHANGE', payload: { tiles: swap } };
  }
  return { type: 'PASS', payload: {} };
}

// ---------------------------------------------------------------- Turns

const draw = (rack: string[], bag: string[]) => {
  while (rack.length < WORD_GRID_RACK && bag.length) rack.push(bag.pop()!);
};

const rackValue = (rack: readonly string[]) => rack.reduce((n, t) => n + wordGridValue(t), 0);

function finish(state: WordGridState, reason: 'out_of_tiles' | 'scoreless', outSide?: 0 | 1): WordGridState {
  const left: [number, number] = [rackValue(state.racks[0]), rackValue(state.racks[1])];
  const adjust: [number, number] = [-left[0], -left[1]];
  if (outSide !== undefined) adjust[outSide] = left[outSide === 0 ? 1 : 0];
  const scores: [number, number] = [state.scores[0] + adjust[0], state.scores[1] + adjust[1]];
  const outcome = scores[0] > scores[1] ? 'win' : scores[0] < scores[1] ? 'loss' : 'draw';
  return { ...state, scores, finalAdjust: adjust, over: true, outcome, endReason: reason };
}

/** One turn by player `side`; null when the action isn't legal. */
function turn(state: WordGridState, side: 0 | 1, action: WordGridAction): WordGridState | null {
  if (state.over) return null;
  const by = side === 0 ? ('you' as const) : ('cpu' as const);
  const racks: [string[], string[]] = [state.racks[0].slice(), state.racks[1].slice()];
  const rack = racks[side];
  let bag = state.bag.slice();
  let entry: WordGridTurn;
  let next: WordGridState;
  if (action.type === 'PLAY') {
    const tiles = wordGridTilesFor(rack, action.payload.tiles);
    if (!tiles) return null;
    const checked = checkWordGridPlay(state.board, state.wild, tiles);
    if (!checked.ok) return null;
    const board = state.board.slice();
    for (const t of tiles) board[t.cell] = t.letter;
    const used = new Set(action.payload.tiles.map((p) => p.index));
    racks[side] = rack.filter((_, i) => !used.has(i));
    draw(racks[side], bag);
    const scores: [number, number] = [state.scores[0], state.scores[1]];
    scores[side] += checked.points;
    const best: [number, number] = [state.best[0], state.best[1]];
    best[side] = Math.max(best[side], checked.points);
    const fullRacks: [number, number] = [state.fullRacks[0], state.fullRacks[1]];
    if (checked.bonus) fullRacks[side] += 1;
    const plays: [number, number] = [state.plays[0], state.plays[1]];
    plays[side] += 1;
    entry = { by, kind: 'play', tiles, words: checked.words.map((w) => w.word), points: checked.points };
    next = {
      ...state,
      board,
      wild: [...state.wild, ...tiles.filter((t) => t.wild).map((t) => t.cell)],
      racks,
      bag,
      scores,
      best,
      fullRacks,
      plays,
      scoreless: checked.points > 0 ? 0 : state.scoreless + 1,
    };
  } else if (action.type === 'EXCHANGE') {
    const idx = action.payload.tiles;
    if (!wordGridCanExchange(state) || !idx.length || new Set(idx).size !== idx.length || idx.some((i) => i >= rack.length)) return null;
    const out = idx.map((i) => rack[i]);
    racks[side] = rack.filter((_, i) => !idx.includes(i));
    draw(racks[side], bag);
    bag = createRng(`${state.seed}|${state.plies}`).fork('word-grid-bag').shuffle([...bag, ...out]);
    entry = { by, kind: 'exchange', points: 0, count: out.length };
    next = { ...state, racks, bag, scoreless: state.scoreless + 1 };
  } else {
    entry = { by, kind: 'pass', points: 0 };
    next = { ...state, scoreless: state.scoreless + 1 };
  }
  next = { ...next, plies: state.plies + 1, lastTurns: [...state.lastTurns, entry].slice(-LOG_SIZE) };
  if (next.racks[side].length === 0 && next.bag.length === 0) return finish(next, 'out_of_tiles', side);
  if (next.scoreless >= WORD_GRID_SCORELESS_END) return finish(next, 'scoreless');
  return next;
}

function fullBag(rng: ReturnType<typeof createRng>, wildTiles: boolean): string[] {
  const tiles: string[] = [];
  for (const [letter, [count]] of Object.entries(WORD_GRID_LETTERS)) for (let i = 0; i < count; i++) tiles.push(letter);
  if (wildTiles) for (let i = 0; i < WORD_GRID_WILD_COUNT; i++) tiles.push(WORD_GRID_WILD);
  return rng.shuffle(tiles);
}

/** Tiles in a full bag for these rules. */
export const wordGridTileCount = (wildTiles: boolean) => Object.values(WORD_GRID_LETTERS).reduce((n, [c]) => n + c, 0) + (wildTiles ? WORD_GRID_WILD_COUNT : 0);

const isPlacement = (p: unknown): p is WordGridPlacement =>
  isRecord(p) && isNonNegativeInt(p.cell) && p.cell < WORD_GRID_CELLS && isNonNegativeInt(p.index) && p.index < WORD_GRID_RACK && (p.letter === undefined || isLetter(p.letter));

export const wordGridRules: GameRules<WordGridConfig, WordGridState, WordGridAction, WordGridResult> = {
  gameId: WORD_GRID_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('wildTiles', 'Wild tiles'), ruleSwitch('openRacks', 'Open racks', false)],
  // The computer's rack and the bag are on the device.
  soloRanked: false,

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      wildTiles: readBool(config, 'wildTiles', true),
      openRacks: readBool(config, 'openRacks', false),
    };
  },

  init(seed, config) {
    const bag = fullBag(createRng(seed).fork('word-grid-bag'), config.wildTiles);
    const racks: [string[], string[]] = [[], []];
    draw(racks[0], bag);
    draw(racks[1], bag);
    return {
      level: config.level,
      wildTiles: config.wildTiles,
      openRacks: config.openRacks,
      seed,
      board: Array(WORD_GRID_CELLS).fill(''),
      wild: [],
      racks,
      bag,
      scores: [0, 0],
      moves: 0,
      plies: 0,
      scoreless: 0,
      best: [0, 0],
      fullRacks: [0, 0],
      plays: [0, 0],
      lastTurns: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload): WordGridAction | null {
    if (type === 'PASS') return { type: 'PASS', payload: {} };
    if (!isRecord(payload) || !Array.isArray(payload.tiles)) return null;
    const tiles: unknown[] = payload.tiles;
    if (tiles.length < 1 || tiles.length > WORD_GRID_RACK) return null;
    if (type === 'PLAY') {
      if (!tiles.every(isPlacement)) return null;
      return { type: 'PLAY', payload: { tiles: (tiles as WordGridPlacement[]).map((p) => (p.letter === undefined ? { cell: p.cell, index: p.index } : { cell: p.cell, index: p.index, letter: p.letter })) } };
    }
    if (type === 'EXCHANGE') {
      if (!tiles.every((i) => isNonNegativeInt(i) && i < WORD_GRID_RACK)) return null;
      return { type: 'EXCHANGE', payload: { tiles: (tiles as number[]).slice() } };
    }
    return null;
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    const mine = turn(state, 0, action);
    if (!mine) return state;
    const next = { ...mine, moves: state.moves + 1 };
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    return turn(next, 1, chooseWordGridMove(next)) ?? turn(next, 1, { type: 'PASS', payload: {} })!;
  },

  isOver: (state) => state.over,

  score: (state) => {
    const points = Math.max(0, state.scores[0]);
    if (!state.over) return points;
    const bonus = state.outcome === 'win' ? WIN_BONUS : state.outcome === 'draw' ? DRAW_BONUS : 0;
    return Math.round((points + bonus) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => {
    if (state.over) return 1;
    const left = state.bag.length + state.racks[0].length + state.racks[1].length;
    return Math.min(0.95, Math.max(0, 1 - left / wordGridTileCount(state.wildTiles)));
  },

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    points: state.scores[0],
    opponent: state.scores[1],
    bestPlay: state.best[0],
    fullRacks: state.fullRacks[0],
    plays: state.plays[0],
    level: state.level,
  }),

  achievements: [
    { id: 'word_grid_first_win', name: 'Wordsmith', description: 'Win a game of Word Grid', earned: (r) => r.outcome === 'win' },
    { id: 'word_grid_full_rack', name: 'Empty rack', description: 'Use all seven tiles in one play', earned: (r) => r.fullRacks > 0 },
    { id: 'word_grid_big_play', name: 'Big play', description: 'Score 60 points or more with one play', earned: (r) => r.bestPlay >= 60 },
    { id: 'word_grid_hard_win', name: 'Grid master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
  ],

  limits: {
    maxActions: 300,
    maxDurationMs: () => 90 * 60 * 1000,
    minActionIntervalMs: 300,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // The opponent's rack (unless racks are open), the bag order and the seed stay on the server.
  view: (state) => ({
    ...state,
    seed: '',
    elapsedMs: 0,
    bag: state.bag.map(() => ''),
    racks: [state.racks[0], state.openRacks ? state.racks[1] : state.racks[1].map(() => '')],
  }),

  versus: {
    ply(state, action) {
      const next = turn(state, 0, action);
      return next ? { state: { ...next, moves: state.moves + 1 }, turnOver: true } : null;
    },
    flip: flipWordGrid,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The game from the other player's side: racks, scores and turns swap. */
export function flipWordGrid(state: WordGridState): WordGridState {
  const swap = <T>(pair: [T, T]): [T, T] => [pair[1], pair[0]];
  return {
    ...state,
    racks: swap(state.racks),
    scores: swap(state.scores),
    best: swap(state.best),
    fullRacks: swap(state.fullRacks),
    plays: swap(state.plays),
    finalAdjust: state.finalAdjust ? swap(state.finalAdjust) : undefined,
    lastTurns: state.lastTurns.map((t) => ({ ...t, by: flipBy(t.by) })),
    outcome: flipOutcome(state.outcome),
  };
}
