import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import {
  TANGRAM_KINDS,
  TangramCoord,
  tangramInside,
  TangramKind,
  TangramLevel,
  tangramOutline,
  TangramPoint,
  tangramPolygon,
  tangramSameShape,
} from './pieces';
import { TANGRAM_TARGETS, TangramTarget } from './targets';

export const TANGRAM_GAME_ID = 'game_tangram_001';

/** The board, in units (the small triangle's legs are 1). Pieces may lie anywhere on it. */
export const TANGRAM_BOARD = { width: 10, height: 8 } as const;
/** Coordinate pairs stay within ±COORD_LIMIT. */
const COORD_LIMIT = 64;

export interface TangramConfig {
  level: TangramLevel;
  /** Draw the lines between the pieces inside the shape. */
  pieceHints: boolean;
}

export interface TangramPiece {
  kind: TangramKind;
  /** False while the piece waits in the tray. */
  placed: boolean;
  rot: number;
  flip: boolean;
  x: TangramCoord;
  y: TangramCoord;
}

/** Where one piece goes in the answer, on the board. */
export interface TangramSlot {
  kind: TangramKind;
  rot: number;
  flip: boolean;
  x: TangramCoord;
  y: TangramCoord;
}

export interface TangramState {
  level: TangramLevel;
  pieceHints: boolean;
  targetId: string;
  targetName: string;
  /** The shape is turned by 45°: its pieces sit on diagonals. */
  tilted: boolean;
  /** The shape's whole-unit offset on the board, for snapping diagonal pieces into line with it. */
  origin: readonly [number, number];
  /** The shape's outline in board units (closed loops; fill with the even-odd rule). */
  outline: TangramPoint[][];
  /** The answer, on the board (hidden in view() unless piece hints are on or the game is over). */
  solution: TangramSlot[];
  pieces: TangramPiece[];
  moves: number;
  hintsUsed: number;
  score: number;
  completed: boolean;
  gaveUp: boolean;
  completedAtMs: number | null;
  elapsedMs: number;
  seed: string;
}

export type TangramAction =
  | RulesAction<'PLACE', { piece: number; x: [number, number]; y: [number, number]; rot: number; flip: boolean }>
  | RulesAction<'LIFT', { piece: number }>
  | RulesAction<'HINT', Record<string, never>>
  | RulesAction<'GIVE_UP', Record<string, never>>;

export interface TangramResult {
  target: string;
  level: TangramLevel;
  tilted: boolean;
  solved: boolean;
  hints: number;
  pieceHints: boolean;
  moves: number;
  completedInSeconds: number;
}

export const TANGRAM_SOLVE_POINTS = 1000;
export const TANGRAM_LEVEL_BONUS: Record<TangramLevel, number> = { easy: 0, medium: 250, hard: 500 };
export const TANGRAM_HINT_COST = 150;

export const tangramTargetsFor = (level: TangramLevel) => TANGRAM_TARGETS.filter((t) => t.level === level);

/** A piece's corners on the board, as numbers. */
export const tangramPiecePolygon = (p: Pick<TangramPiece, 'kind' | 'rot' | 'flip' | 'x' | 'y'>) => tangramPolygon(p.kind, p.rot, p.flip, p.x, p.y);

/** The target's pieces placed on the board at a whole-unit offset. */
function slotsOf(target: TangramTarget, origin: readonly [number, number]): TangramSlot[] {
  return target.pieces.map(([kind, rot, flip, x, y]) => ({ kind, rot, flip, x: [x[0] + 2 * origin[0], x[1]], y: [y[0] + 2 * origin[1], y[1]] }));
}

/** The whole-unit offset that centres a target on the board. */
export function tangramOrigin(target: TangramTarget): [number, number] {
  const pts = slotsOf(target, [0, 0]).flatMap(tangramPiecePolygon);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return [Math.round(TANGRAM_BOARD.width / 2 - cx), Math.round(TANGRAM_BOARD.height / 2 - cy)];
}

/** Sample points for checking coverage: a fine grid over the shape, nudged off every edge line. */
const SAMPLE_STEP = 0.05;
const SAMPLES = new Map<string, { pts: TangramPoint[]; inside: boolean[] }>();
function samplesFor(state: Pick<TangramState, 'targetId' | 'solution'>) {
  const cached = SAMPLES.get(state.targetId);
  if (cached) return cached;
  if (!state.solution.length) return { pts: [], inside: [] }; // a view without the answer
  const polys = state.solution.map(tangramPiecePolygon);
  const all = polys.flat();
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const pts: TangramPoint[] = [];
  for (let x = x0 - 0.5 + 0.0131; x < x1 + 0.5; x += SAMPLE_STEP) for (let y = y0 - 0.5 + 0.0217; y < y1 + 0.5; y += SAMPLE_STEP) pts.push([x, y]);
  const inside = pts.map(([x, y]) => polys.some((poly) => tangramInside(x, y, poly)));
  const out = { pts, inside };
  // Sample points depend only on the target and its fixed board offset, so they can be kept.
  SAMPLES.set(state.targetId, out);
  return out;
}

/** How many placed pieces cover each sample point. */
function coverage(state: Pick<TangramState, 'targetId' | 'solution' | 'pieces'>, stopEarly: boolean): { right: number; total: number; exact: boolean } {
  const { pts, inside } = samplesFor(state);
  const polys = state.pieces.filter((p) => p.placed).map(tangramPiecePolygon);
  let right = 0;
  let total = 0;
  let exact = true;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    let n = 0;
    for (const poly of polys) if (tangramInside(x, y, poly)) n++;
    if (inside[i]) total++;
    if (inside[i] && n === 1) right++;
    else if (n !== (inside[i] ? 1 : 0)) {
      exact = false;
      if (stopEarly) return { right, total, exact };
    }
  }
  return { right, total, exact };
}

/** True when the placed pieces cover the shape exactly once and nothing outside it. */
export function tangramIsSolved(state: Pick<TangramState, 'targetId' | 'solution' | 'pieces'>): boolean {
  return state.pieces.every((p) => p.placed) && coverage(state, true).exact;
}

/** Share of the shape covered exactly once. */
export function tangramCovered(state: Pick<TangramState, 'targetId' | 'solution' | 'pieces'>): number {
  const { right, total } = coverage(state, false);
  return total ? right / total : 0;
}

/** Which answer slot each piece fills exactly, if any. */
export function tangramPiecesInPlace(state: Pick<TangramState, 'solution' | 'pieces'>): boolean[] {
  const slots = state.solution.map(tangramPiecePolygon);
  return state.pieces.map((p) => p.placed && state.solution.some((s, i) => s.kind === p.kind && tangramSameShape(tangramPiecePolygon(p), slots[i])));
}

function withinBoard(poly: readonly TangramPoint[]): boolean {
  return poly.every(([x, y]) => x >= -1e-9 && y >= -1e-9 && x <= TANGRAM_BOARD.width + 1e-9 && y <= TANGRAM_BOARD.height + 1e-9);
}

function scoreOf(s: Pick<TangramState, 'completed' | 'level' | 'hintsUsed'>): number {
  if (!s.completed) return 0;
  return Math.max(100, TANGRAM_SOLVE_POINTS + TANGRAM_LEVEL_BONUS[s.level] - s.hintsUsed * TANGRAM_HINT_COST);
}

function settle(state: TangramState, tMs: number): TangramState {
  const completed = tangramIsSolved(state);
  const next = { ...state, completed, completedAtMs: completed ? tMs : null };
  next.score = scoreOf(next);
  return next;
}

function place(state: TangramState, a: Extract<TangramAction, { type: 'PLACE' }>['payload'], tMs: number): TangramState {
  const piece = state.pieces[a.piece];
  if (!piece) return state;
  const moved: TangramPiece = { ...piece, placed: true, rot: a.rot, flip: a.flip, x: a.x, y: a.y };
  if (!withinBoard(tangramPiecePolygon(moved))) return state;
  const same = piece.placed && piece.rot === moved.rot && piece.flip === moved.flip && piece.x[0] === moved.x[0] && piece.x[1] === moved.x[1] && piece.y[0] === moved.y[0] && piece.y[1] === moved.y[1];
  if (same) return state;
  const pieces = state.pieces.slice();
  pieces[a.piece] = moved;
  return settle({ ...state, pieces, moves: state.moves + 1 }, tMs);
}

/** Put one piece where the answer has it, clearing pieces that lie across that spot. */
function hint(state: TangramState, tMs: number): TangramState {
  const inPlace = tangramPiecesInPlace(state);
  const slotPolys = state.solution.map(tangramPiecePolygon);
  const filled = slotPolys.map((poly, i) => state.pieces.some((p, k) => inPlace[k] && p.kind === state.solution[i].kind && tangramSameShape(tangramPiecePolygon(p), poly)));
  const slot = filled.findIndex((f) => !f);
  if (slot < 0) return state;
  const target = state.solution[slot];
  const candidates = state.pieces.map((p, i) => ({ p, i })).filter(({ p, i }) => p.kind === target.kind && !inPlace[i]);
  const pick = candidates.find(({ p }) => !p.placed) ?? candidates[0];
  if (!pick) return state;
  const poly = slotPolys[slot];
  const centre = (q: readonly TangramPoint[]) => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length] as const;
  const pieces = state.pieces.map((p, i) => {
    if (i === pick.i) return { ...p, placed: true, rot: target.rot, flip: target.flip, x: target.x, y: target.y };
    if (!p.placed || inPlace[i]) return p;
    // A loose piece whose corners or centre fall inside the hinted spot goes back to the tray.
    const q = tangramPiecePolygon(p);
    const [cx, cy] = centre(q);
    const hits = tangramInside(cx, cy, poly) || q.some(([x, y]) => tangramInside(x * 0.999 + cx * 0.001, y * 0.999 + cy * 0.001, poly));
    const [sx, sy] = centre(poly);
    return hits || tangramInside(sx, sy, q) ? { ...p, placed: false } : p;
  });
  return settle({ ...state, pieces, hintsUsed: state.hintsUsed + 1, moves: state.moves + 1 }, tMs);
}

const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && Math.abs(n as number) <= COORD_LIMIT);

export const tangramRules: GameRules<TangramConfig, TangramState, TangramAction, TangramResult> = {
  gameId: TANGRAM_GAME_ID,
  rulesVersion: 1,
  options: [LEVEL_RULES_OPTION, ruleSwitch('pieceHints', 'Show piece hints', false)],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      pieceHints: readBool(config, 'pieceHints', false),
    };
  },

  init(seed, config) {
    const choices = tangramTargetsFor(config.level);
    const target = choices[createRng(seed).fork('tangram-target').int(choices.length)];
    const origin = tangramOrigin(target);
    const solution = slotsOf(target, origin);
    return {
      level: config.level,
      pieceHints: config.pieceHints,
      targetId: target.id,
      targetName: target.name,
      tilted: target.tilted,
      origin,
      outline: tangramOutline(solution.map(tangramPiecePolygon)),
      solution,
      pieces: TANGRAM_KINDS.map((kind) => ({ kind, placed: false, rot: 0, flip: false, x: [0, 0], y: [0, 0] })),
      moves: 0,
      hintsUsed: 0,
      score: 0,
      completed: false,
      gaveUp: false,
      completedAtMs: null,
      elapsedMs: 0,
      seed,
    };
  },

  parseAction(type, payload) {
    if (type === 'HINT' || type === 'GIVE_UP') return { type, payload: {} } as TangramAction;
    if (!isRecord(payload) || !isNonNegativeInt(payload.piece) || payload.piece >= TANGRAM_KINDS.length) return null;
    if (type === 'LIFT') return { type, payload: { piece: payload.piece } };
    if (type !== 'PLACE') return null;
    const { x, y, rot, flip } = payload;
    if (!isPair(x) || !isPair(y) || !isNonNegativeInt(rot) || rot > 7 || typeof flip !== 'boolean') return null;
    return { type, payload: { piece: payload.piece, x: [x[0], x[1]], y: [y[0], y[1]], rot, flip } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action, tMs) {
    if (state.completed || state.gaveUp) return state;
    switch (action.type) {
      case 'PLACE':
        return place(state, action.payload, tMs);
      case 'LIFT': {
        const piece = state.pieces[action.payload.piece];
        if (!piece.placed) return state;
        const pieces = state.pieces.slice();
        pieces[action.payload.piece] = { ...piece, placed: false };
        return settle({ ...state, pieces, moves: state.moves + 1 }, tMs);
      }
      case 'HINT':
        return hint(state, tMs);
      case 'GIVE_UP':
        return { ...state, gaveUp: true, completedAtMs: tMs };
    }
  },

  isOver: (state) => state.completed || state.gaveUp,
  score: (state) => state.score,
  progress: (state) => (state.completed ? 1 : tangramCovered(state)),

  result: (state) => ({
    target: state.targetId,
    level: state.level,
    tilted: state.tilted,
    solved: state.completed,
    hints: state.hintsUsed,
    pieceHints: state.pieceHints,
    moves: state.moves,
    completedInSeconds: Math.floor((state.completedAtMs ?? state.elapsedMs) / 1000),
  }),

  achievements: [
    { id: 'tangram_made', name: 'Shape maker', description: 'Build a shape from all seven pieces', earned: (r) => r.solved },
    { id: 'tangram_unaided', name: 'Unaided', description: 'Build a shape with no hints and the piece lines hidden', earned: (r) => r.solved && r.hints === 0 && !r.pieceHints },
    { id: 'tangram_tilted', name: 'On the diagonal', description: 'Build a tilted shape on the hard level', earned: (r) => r.solved && r.tilted },
    { id: 'tangram_swift', name: 'Swift hands', description: 'Build a shape in under 90 seconds', earned: (r) => r.solved && r.completedInSeconds < 90 },
  ],

  // The answer stays hidden unless piece hints are on or the game is over; the seed would give the shape away early.
  view: (state) => ({ ...state, solution: state.pieceHints || state.completed || state.gaveUp ? state.solution : [], seed: '', elapsedMs: 0 }),
  soloRanked: false,

  dailyConfigs: [{ level: 'easy' }, { level: 'medium' }, { level: 'hard' }],

  limits: {
    maxActions: 3000,
    maxDurationMs: () => 60 * 60 * 1000,
    minActionIntervalMs: 60,
    allowPause: true,
  },

  race: { ranking: 'time_then_score' },
};
