import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';

export const DRAUGHTS_GAME_ID = 'game_draughts_001';

/**
 * Draughts with the rule sets played in Africa. One engine, with the differences as settings.
 *
 * Squares are numbered row by row from the top-left corner: index = row * size + col. Pieces sit
 * on the dark squares, where (row + col) is odd. The player's pieces start at the bottom and move
 * up; the computer's start at the top and move down. The player always moves first.
 */
export type DraughtsRuleSet = 'african' | 'ghanaian' | 'tanzanian' | 'kenyan' | 'mozambican' | 'international' | 'english';
export type DraughtsLevel = 'easy' | 'medium' | 'hard';
export const DRAUGHTS_RULE_SETS: readonly DraughtsRuleSet[] = ['african', 'ghanaian', 'tanzanian', 'kenyan', 'mozambican', 'international', 'english'];

export interface DraughtsRuleSpec {
  size: 8 | 10;
  /** Men may capture backwards as well as forwards. */
  menCaptureBackward: boolean;
  /** Which capture must be taken: any full sequence, the one that takes most pieces, or most by weight (a king counts two). */
  choice: 'any' | 'most' | 'weighted';
  /** A man that reaches the far row in the middle of a capture: the move ends there and it is crowned ('stop'), or it carries on capturing as a man ('continue'). */
  crownMidCapture: 'stop' | 'continue';
  /** Where a king lands after a capture: any empty square beyond the captured piece, or only the one right after it. */
  kingLanding: 'any' | 'next';
  /** A player left with a single piece loses (Ghanaian rules). */
  lastPieceLoses: boolean;
  /** With only kings against a lone king, the stronger side must win within this many of its moves (Mozambican rules). */
  kingsVsKingMoves?: number;
  /** Captures are compulsory (the "must capture" switch; on unless the player turns it off). */
  mustCapture?: boolean;
  /** Kings move and capture any distance along a diagonal (the "flying kings" switch; on unless turned off). */
  flyingKings?: boolean;
}

/**
 * The six rule sets. Where the sources are silent (marked "assumed"), the closest well-documented
 * neighbouring rules are used.
 */
export const DRAUGHTS_RULES: Record<DraughtsRuleSet, DraughtsRuleSpec> = {
  african: { size: 10, menCaptureBackward: true, choice: 'any', crownMidCapture: 'stop', kingLanding: 'any', lastPieceLoses: false },
  ghanaian: { size: 10, menCaptureBackward: true, choice: 'any', crownMidCapture: 'stop', kingLanding: 'any', lastPieceLoses: true },
  tanzanian: { size: 8, menCaptureBackward: false, choice: 'any', crownMidCapture: 'stop', kingLanding: 'any', lastPieceLoses: false },
  // Assumed: men capture forwards only, as in Tanzanian rules.
  kenyan: { size: 8, menCaptureBackward: false, choice: 'any', crownMidCapture: 'stop', kingLanding: 'next', lastPieceLoses: false },
  // Assumed: men capture backwards and keep capturing on the far row, as in the Portuguese-family rules.
  mozambican: { size: 8, menCaptureBackward: true, choice: 'weighted', crownMidCapture: 'continue', kingLanding: 'any', lastPieceLoses: false, kingsVsKingMoves: 13 },
  international: { size: 10, menCaptureBackward: true, choice: 'most', crownMidCapture: 'continue', kingLanding: 'any', lastPieceLoses: false },
  // English checkers: men move and capture forwards only, kings step one square, a man crowned mid-capture stops there.
  english: { size: 8, menCaptureBackward: false, choice: 'any', crownMidCapture: 'stop', kingLanding: 'next', lastPieceLoses: false, flyingKings: false },
};

export interface DraughtsConfig {
  rules: DraughtsRuleSet;
  level: DraughtsLevel;
  /** Captures are compulsory (on by default). */
  mustCapture: boolean;
  /** Kings move any distance (on by default); off, a king moves and jumps one square like a man, in any direction. */
  flyingKings: boolean;
}

/** 1 = your man, 2 = your king, -1 = computer man, -2 = computer king, 0 = empty. */
export type DraughtsPiece = -2 | -1 | 0 | 1 | 2;
export type DraughtsSide = 1 | -1;

export interface DraughtsMove {
  from: number;
  /** Squares the piece lands on, in order (one for a step, one per jump for a capture). */
  path: number[];
  /** Squares of the pieces taken, in order. */
  captured: number[];
  /** True when a man is crowned by this move. */
  crowned: boolean;
}

export interface DraughtsPlayed extends DraughtsMove {
  by: 'you' | 'cpu';
}

export interface DraughtsState {
  rules: DraughtsRuleSet;
  level: DraughtsLevel;
  /** The rule switches picked before the game; read as on when missing. */
  mustCapture: boolean;
  flyingKings: boolean;
  size: 8 | 10;
  seed: string;
  board: DraughtsPiece[];
  /** Pieces taken: [by you, by the computer]. */
  captured: [number, number];
  /** Moves the player has made. */
  moves: number;
  plies: number;
  /** Plies since the last capture or man move (only kings shuffling). */
  quietPlies: number;
  /** Computer moves played while it has only kings against a lone king (Mozambican limit). */
  kingsVsKing: number;
  lastMoves: DraughtsPlayed[];
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: 'no_moves' | 'last_piece' | 'no_progress' | 'kings_limit';
  elapsedMs: number;
}

export interface DraughtsResult {
  outcome: 'win' | 'loss' | 'draw';
  piecesCaptured: number;
  piecesLost: number;
  moves: number;
  rules: DraughtsRuleSet;
  level: DraughtsLevel;
}

export type DraughtsAction = RulesAction<'MOVE', { from: number; path: number[] }>;

const LOG_SIZE = 8;
/** Plies with only king moves and no capture before the game is drawn. */
const QUIET_PLIES = 50;
const LEVEL_MULTIPLIER: Record<DraughtsLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const DEPTH: Record<DraughtsLevel, number> = { easy: 1, medium: 3, hard: 5 };
/** Positions the computer may look at per move: keeps every reply fast on a phone and on the server. */
const NODE_BUDGET: Record<DraughtsLevel, number> = { easy: 2_000, medium: 6_000, hard: 12_000 };
const WIN_BONUS = 500;
const DRAW_BONUS = 200;
const CAPTURE_POINTS = 400;

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export const isDark = (size: number, sq: number) => (Math.floor(sq / size) + (sq % size)) % 2 === 1;
const sideOf = (p: number): DraughtsSide | 0 => (p > 0 ? 1 : p < 0 ? -1 : 0);
const isKing = (p: number) => p === 2 || p === -2;
/** Row a side's men are crowned on. */
const crownRow = (size: number, side: DraughtsSide) => (side === 1 ? 0 : size - 1);
/** Pieces per side: four rows on 10x10, three on 8x8. */
export const piecesPerSide = (size: 8 | 10) => (size === 10 ? 20 : 12);

export function initialBoard(size: 8 | 10): DraughtsPiece[] {
  const board: DraughtsPiece[] = new Array(size * size).fill(0);
  const rows = size === 10 ? 4 : 3;
  for (let sq = 0; sq < size * size; sq++) {
    if (!isDark(size, sq)) continue;
    const r = Math.floor(sq / size);
    if (r < rows) board[sq] = -1;
    else if (r >= size - rows) board[sq] = 1;
  }
  return board;
}

const at = (size: number, r: number, c: number) => (r >= 0 && c >= 0 && r < size && c < size ? r * size + c : -1);

/**
 * Append every full capture sequence for the piece on `from` to `out`. `work` is a scratch copy
 * of the board shared by all pieces (one copy per position, not one per piece, keeps the
 * computer's search cheap on the server's replay); it is left exactly as it was found.
 */
function captureSequences(work: DraughtsPiece[], size: number, from: number, spec: DraughtsRuleSpec, out: DraughtsMove[]): void {
  const piece = work[from];
  const side = sideOf(piece) as DraughtsSide;
  work[from] = 0; // the moving piece has left its square

  const flying = spec.flyingKings !== false;
  const walk = (sq: number, king: boolean, path: number[], taken: number[]) => {
    const r = Math.floor(sq / size);
    const c = sq % size;
    let extended = false;
    for (const [dr, dc] of DIRS) {
      if (!king && !spec.menCaptureBackward && dr !== (side === 1 ? -1 : 1)) continue;
      // Find the first piece along this line (a man only looks at the next square).
      let k = 1;
      let target = -1;
      for (;;) {
        const t = at(size, r + dr * k, c + dc * k);
        if (t < 0) break;
        if (work[t] !== 0) {
          target = t;
          break;
        }
        if (!king || !flying) break;
        k++;
      }
      if (target < 0 || sideOf(work[target]) !== -side || taken.includes(target)) continue;
      // Landing squares beyond it.
      const landings: number[] = [];
      for (let j = k + 1; ; j++) {
        const l = at(size, r + dr * j, c + dc * j);
        if (l < 0 || work[l] !== 0) break;
        landings.push(l);
        if (!king || !flying || spec.kingLanding === 'next') break;
      }
      for (const land of landings) {
        extended = true;
        const nextPath = [...path, land];
        const nextTaken = [...taken, target];
        const reachesCrown = !king && Math.floor(land / size) === crownRow(size, side);
        if (reachesCrown && spec.crownMidCapture === 'stop') {
          out.push({ from, path: nextPath, captured: nextTaken, crowned: true });
          continue;
        }
        walk(land, king, nextPath, nextTaken);
      }
    }
    if (!extended && path.length > 0) {
      const crowned = !king && Math.floor(sq / size) === crownRow(size, side);
      out.push({ from, path, captured: taken, crowned });
    }
  };

  walk(from, isKing(piece), [], []);
  work[from] = piece;
}

/** Simple (non-capturing) moves for the piece on `from`. */
function stepMoves(board: DraughtsPiece[], size: number, from: number, flying: boolean): DraughtsMove[] {
  const piece = board[from];
  const side = sideOf(piece) as DraughtsSide;
  const king = isKing(piece);
  const r = Math.floor(from / size);
  const c = from % size;
  const out: DraughtsMove[] = [];
  for (const [dr, dc] of DIRS) {
    if (!king && dr !== (side === 1 ? -1 : 1)) continue;
    for (let k = 1; ; k++) {
      const t = at(size, r + dr * k, c + dc * k);
      if (t < 0 || board[t] !== 0) break;
      out.push({ from, path: [t], captured: [], crowned: !king && Math.floor(t / size) === crownRow(size, side) });
      if (!king || !flying) break;
    }
  }
  return out;
}

const weightOf = (board: DraughtsPiece[], captured: number[], weighted: boolean) =>
  captured.reduce((sum, sq) => sum + (weighted && isKing(board[sq]) ? 2 : 1), 0);

const moveKey = (m: { from: number; path: number[] }) => `${m.from}:${m.path.join(',')}`;

/**
 * Every legal move for `side`. Captures are compulsory unless the "must capture" switch is off; the
 * rule set decides which ones count.
 */
export function legalMoves(board: DraughtsPiece[], size: 8 | 10, side: DraughtsSide, spec: DraughtsRuleSpec): DraughtsMove[] {
  const captures: DraughtsMove[] = [];
  const work = board.slice();
  for (let sq = 0; sq < board.length; sq++) if (sideOf(board[sq]) === side) captureSequences(work, size, sq, spec, captures);
  const mustCapture = spec.mustCapture !== false;
  let pool: DraughtsMove[] = [];
  if (captures.length) {
    pool = captures;
    if (spec.choice !== 'any') {
      const weighted = spec.choice === 'weighted';
      const best = Math.max(...captures.map((m) => weightOf(board, m.captured, weighted)));
      pool = captures.filter((m) => weightOf(board, m.captured, weighted) === best);
    }
    // The same landings can be reached in more than one order of the same captures: keep one.
    const seen = new Set<string>();
    pool = pool.filter((m) => {
      const key = moveKey(m);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (mustCapture) return pool;
  }
  const flying = spec.flyingKings !== false;
  const steps: DraughtsMove[] = [];
  for (let sq = 0; sq < board.length; sq++) if (sideOf(board[sq]) === side) steps.push(...stepMoves(board, size, sq, flying));
  return pool.length ? [...pool, ...steps] : steps;
}

/**
 * Whether `side` has any capture, and whether it has any move at all, without building the move
 * lists. The search asks this at its leaves, which are most of the positions it visits.
 */
function mobility(board: DraughtsPiece[], size: number, side: DraughtsSide, spec: DraughtsRuleSpec): { capture: boolean; any: boolean } {
  let step = false;
  const flying = spec.flyingKings !== false;
  for (let sq = 0; sq < board.length; sq++) {
    const p = board[sq];
    if (sideOf(p) !== side) continue;
    const king = isKing(p);
    const r = Math.floor(sq / size);
    const c = sq % size;
    for (const [dr, dc] of DIRS) {
      const forward = dr === (side === 1 ? -1 : 1);
      const near = at(size, r + dr, c + dc);
      if (near >= 0 && board[near] === 0 && (king || forward)) step = true;
      if (!king && !spec.menCaptureBackward && !forward) continue;
      let k = 1;
      let target = -1;
      for (;;) {
        const t = at(size, r + dr * k, c + dc * k);
        if (t < 0) break;
        if (board[t] !== 0) {
          target = t;
          break;
        }
        if (!king || !flying) break;
        k++;
      }
      if (target < 0 || sideOf(board[target]) !== -side) continue;
      const land = at(size, r + dr * (k + 1), c + dc * (k + 1));
      if (land >= 0 && board[land] === 0) return { capture: true, any: true };
    }
  }
  return { capture: false, any: step };
}

/** The board after `move`. Assumes the move is legal. */
export function applyMove(board: DraughtsPiece[], move: DraughtsMove): DraughtsPiece[] {
  const next = board.slice();
  const piece = next[move.from];
  next[move.from] = 0;
  for (const sq of move.captured) next[sq] = 0;
  const to = move.path[move.path.length - 1];
  next[to] = move.crowned ? ((piece > 0 ? 2 : -2) as DraughtsPiece) : piece;
  return next;
}

function count(board: DraughtsPiece[]) {
  let you = 0;
  let cpu = 0;
  let youMen = 0;
  let cpuMen = 0;
  for (const p of board) {
    if (p > 0) {
      you++;
      if (p === 1) youMen++;
    } else if (p < 0) {
      cpu++;
      if (p === -1) cpuMen++;
    }
  }
  return { you, cpu, youMen, cpuMen };
}

// ---------------------------------------------------------------- Computer player

const MAN_VALUE = 100;
const KING_VALUE = 320;
const WIN_VALUE = 100_000;

/** Material and a little for advancing men and holding the centre, from `side`'s point of view. */
function evaluate(board: DraughtsPiece[], size: number, side: DraughtsSide): number {
  let score = 0;
  const mid = (size - 1) / 2;
  for (let sq = 0; sq < board.length; sq++) {
    const p = board[sq];
    if (p === 0) continue;
    const s = sideOf(p);
    const r = Math.floor(sq / size);
    const c = sq % size;
    let v = isKing(p) ? KING_VALUE : MAN_VALUE;
    if (!isKing(p)) v += (s === 1 ? size - 1 - r : r) * 3; // advancement
    v += Math.round((mid - Math.abs(c - mid)) * 1.5); // centre files
    score += s === side ? v : -v;
  }
  return score;
}

interface SearchContext {
  size: 8 | 10;
  spec: DraughtsRuleSpec;
  nodes: number;
  budget: number;
}

function negamax(board: DraughtsPiece[], side: DraughtsSide, depth: number, alpha: number, beta: number, ctx: SearchContext, ply: number): number {
  ctx.nodes++;
  const lastPiece = () => {
    if (!ctx.spec.lastPieceLoses) return false;
    const n = count(board);
    return (side === 1 ? n.you : n.cpu) === 1;
  };
  const out = ctx.nodes >= ctx.budget;
  if (depth <= 0 || out) {
    // A leaf: answer without building the move list unless a capture forces the search on.
    const m = mobility(board, ctx.size, side, ctx.spec);
    if (!m.any || lastPiece()) return -WIN_VALUE + ply;
    // Keep looking while captures are forced, so the search never stops in the middle of an exchange.
    if (!m.capture || out) return evaluate(board, ctx.size, side);
  }
  const moves = legalMoves(board, ctx.size, side, ctx.spec);
  if (moves.length === 0 || (depth > 0 && lastPiece())) return -WIN_VALUE + ply;
  let best = -Infinity;
  for (const m of moves) {
    const value = -negamax(applyMove(board, m), -side as DraughtsSide, depth - 1, -beta, -alpha, ctx, ply + 1);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * The computer's move. Deterministic for a given seed and ply (the search is bounded by a node
 * count, never by the clock), so the server's replay reproduces it exactly.
 */
export function chooseComputerMove(board: DraughtsPiece[], size: 8 | 10, spec: DraughtsRuleSpec, level: DraughtsLevel, seed: string, plies: number): DraughtsMove {
  const rng = createRng(`${seed}|${plies}`).fork('draughts-cpu');
  const moves = rng.shuffle(legalMoves(board, size, -1, spec));
  if (moves.length === 1) return moves[0];
  if (level === 'easy' && rng.int(10) < 3) return moves[0];
  const ctx: SearchContext = { size, spec, nodes: 0, budget: NODE_BUDGET[level] };
  let best = moves[0];
  let bestValue = -Infinity;
  let alpha = -Infinity;
  for (const m of moves) {
    const value = -negamax(applyMove(board, m), 1, DEPTH[level] - 1, -Infinity, -alpha, ctx, 1);
    if (value > bestValue) {
      bestValue = value;
      best = m;
    }
    if (value > alpha) alpha = value;
  }
  return best;
}

// ---------------------------------------------------------------- Game

function finish(state: DraughtsState, outcome: 'win' | 'loss' | 'draw', reason: NonNullable<DraughtsState['endReason']>): DraughtsState {
  return { ...state, over: true, outcome, endReason: reason };
}

/** Play one ply, then end the game if the next side can't move, has one piece left (Ghanaian) or play has stalled. */
function ply(state: DraughtsState, side: DraughtsSide, move: DraughtsMove): DraughtsState {
  const spec = draughtsSpec(state);
  const wasMan = Math.abs(state.board[move.from]) === 1;
  const board = applyMove(state.board, move);
  const captured: [number, number] = [state.captured[0], state.captured[1]];
  captured[side === 1 ? 0 : 1] += move.captured.length;
  const played: DraughtsPlayed = { ...move, by: side === 1 ? 'you' : 'cpu' };
  let next: DraughtsState = {
    ...state,
    board,
    captured,
    plies: state.plies + 1,
    quietPlies: move.captured.length > 0 || wasMan ? 0 : state.quietPlies + 1,
    lastMoves: [...state.lastMoves, played].slice(-LOG_SIZE),
  };
  const n = count(board);
  const opponent = -side as DraughtsSide;
  const mine = side === 1 ? 'win' : 'loss';
  const theirs = side === 1 ? 'loss' : 'win';
  if ((opponent === 1 ? n.you : n.cpu) === 0) return finish(next, mine, 'no_moves');
  if (spec.lastPieceLoses && (opponent === 1 ? n.you : n.cpu) === 1) return finish(next, mine, 'last_piece');
  if (spec.lastPieceLoses && (side === 1 ? n.you : n.cpu) === 1) return finish(next, theirs, 'last_piece');
  if (legalMoves(board, state.size, opponent, spec).length === 0) return finish(next, mine, 'no_moves');
  if (spec.kingsVsKingMoves) {
    const loneKing = (n.you === 1 && n.youMen === 0 && n.cpu >= 3 && n.cpuMen === 0) || (n.cpu === 1 && n.cpuMen === 0 && n.you >= 3 && n.youMen === 0);
    const stronger: DraughtsSide = n.you >= 3 ? 1 : -1;
    next = { ...next, kingsVsKing: loneKing ? next.kingsVsKing + (side === stronger ? 1 : 0) : 0 };
    if (next.kingsVsKing >= spec.kingsVsKingMoves) return finish(next, 'draw', 'kings_limit');
  }
  if (next.quietPlies >= QUIET_PLIES) return finish(next, 'draw', 'no_progress');
  return next;
}

/** The rule set with the game's rule switches applied. */
export function draughtsSpec(state: Pick<DraughtsState, 'rules' | 'mustCapture' | 'flyingKings'>): DraughtsRuleSpec {
  const base = DRAUGHTS_RULES[state.rules];
  if (state.mustCapture !== false && state.flyingKings !== false) return base;
  // A rule set whose kings never fly (English checkers) keeps them short whatever the switch says.
  return { ...base, mustCapture: state.mustCapture !== false, flyingKings: base.flyingKings !== false && state.flyingKings !== false };
}

export const draughtsRules: GameRules<DraughtsConfig, DraughtsState, DraughtsAction, DraughtsResult> = {
  gameId: DRAUGHTS_GAME_ID,
  rulesVersion: 1,
  options: [
    {
      key: 'rules',
      label: 'Rules',
      choices: [
        { value: 'african', label: 'African 10×10' },
        { value: 'ghanaian', label: 'Ghanaian 10×10' },
        { value: 'tanzanian', label: 'Tanzanian 8×8' },
        { value: 'kenyan', label: 'Kenyan 8×8' },
        { value: 'mozambican', label: 'Mozambican 8×8' },
        { value: 'international', label: 'International 10×10' },
        { value: 'english', label: 'English Checkers 8×8' },
      ],
    },
    LEVEL_RULES_OPTION,
    ruleSwitch('mustCapture', 'Must capture'),
    ruleSwitch('flyingKings', 'Flying kings'),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      rules: readEnum(config, 'rules', DRAUGHTS_RULE_SETS, 'african'),
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      mustCapture: readBool(config, 'mustCapture', true),
      flyingKings: readBool(config, 'flyingKings', true),
    };
  },

  init(seed, config) {
    const size = DRAUGHTS_RULES[config.rules].size;
    return {
      rules: config.rules,
      level: config.level,
      mustCapture: config.mustCapture,
      flyingKings: config.flyingKings,
      size,
      seed,
      board: initialBoard(size),
      captured: [0, 0],
      moves: 0,
      plies: 0,
      quietPlies: 0,
      kingsVsKing: 0,
      lastMoves: [],
      over: false,
      elapsedMs: 0,
    };
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload) || !isNonNegativeInt(payload.from) || payload.from >= 100) return null;
    const path = payload.path;
    if (!Array.isArray(path) || path.length === 0 || path.length > 20 || !path.every((sq) => isNonNegativeInt(sq) && sq < 100)) return null;
    return { type: 'MOVE', payload: { from: payload.from, path: path.slice() as number[] } };
  },

  advance(state, tMs) {
    return tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state;
  },

  reduce(state, action) {
    if (state.over) return state;
    const spec = draughtsSpec(state);
    const key = moveKey(action.payload);
    const move = legalMoves(state.board, state.size, 1, spec).find((m) => moveKey(m) === key);
    if (!move) return state;
    let next = ply({ ...state, moves: state.moves + 1 }, 1, move);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    const reply = chooseComputerMove(next.board, next.size, spec, next.level, next.seed, next.plies);
    next = ply(next, -1, reply);
    return next;
  },

  isOver: (state) => state.over,

  score: (state) => {
    const bonus = state.outcome === 'win' ? WIN_BONUS : state.outcome === 'draw' ? DRAW_BONUS : 0;
    const taken = Math.round((state.captured[0] / piecesPerSide(state.size)) * CAPTURE_POINTS);
    return Math.round((taken + bonus) * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.99, Math.max(state.captured[0], state.captured[1]) / piecesPerSide(state.size))),

  achievements: [
    { id: 'draughts_first_win', name: 'First win', description: 'Win a game', earned: (r) => r.outcome === 'win' },
    { id: 'draughts_hard_win', name: 'Master', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' && !('vs' in (r as object)) },
    { id: 'draughts_flawless', name: 'Flawless', description: 'Win without losing a piece', earned: (r) => r.outcome === 'win' && r.piecesLost === 0 },
  ],

  result: (state) => ({
    outcome: state.outcome ?? 'draw',
    piecesCaptured: state.captured[0],
    piecesLost: state.captured[1],
    moves: state.moves,
    rules: state.rules,
    level: state.level,
  }),

  limits: {
    maxActions: 300,
    maxDurationMs: () => 45 * 60 * 1000,
    minActionIntervalMs: 250,
    allowPause: true,
  },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      if (state.over) return null;
      const key = moveKey(action.payload);
      const move = legalMoves(state.board, state.size, 1, draughtsSpec(state)).find((m) => moveKey(m) === key);
      if (!move) return null;
      return { state: ply({ ...state, moves: state.moves + 1 }, 1, move), turnOver: true };
    },
    flip: flipDraughts,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
  },
};

/** The board turned round for the other player: squares rotate half a turn and the colours swap. */
export function flipDraughts(state: DraughtsState): DraughtsState {
  const last = state.board.length - 1;
  const sq = (i: number) => last - i;
  return {
    ...state,
    board: state.board.map((_, i) => (state.board[sq(i)] === 0 ? 0 : -state.board[sq(i)]) as DraughtsPiece),
    captured: [state.captured[1], state.captured[0]],
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by), from: sq(m.from), path: m.path.map(sq), captured: m.captured.map(sq) })),
    outcome: flipOutcome(state.outcome),
  };
}

/** The player's legal moves now (empty when the game is over); the views use them to highlight squares. */
export function draughtsPlayerMoves(state: DraughtsState): DraughtsMove[] {
  if (state.over) return [];
  return legalMoves(state.board, state.size, 1, draughtsSpec(state));
}
