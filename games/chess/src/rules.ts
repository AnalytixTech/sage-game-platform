import { GameRules, RulesAction } from '@sagegames/types';
import { asConfigRecord, createRng, flipBy, flipOutcome, isNonNegativeInt, isRecord, LEVEL_RULES_OPTION, readBool, readEnum, ruleSwitch } from '@sagegames/engine';
import {
  backRowFromNumber,
  BISHOP,
  Board,
  castleTargets,
  colOf,
  FLAG_CASTLE_K,
  FLAG_CASTLE_Q,
  KING,
  KNIGHT,
  moveFlag,
  moveFrom,
  movePromo,
  moveTo,
  PAWN,
  QUEEN,
  ROOK,
  rowOf,
  searchBest,
  shallowScores,
  squareName,
  startPosition,
} from './engine';

export const CHESS_GAME_ID = 'game_chess_001';

/**
 * Chess with the full rules: castling, en passant, promotion to the piece you choose, check,
 * checkmate and stalemate, and the draws by the fifty-move rule, threefold repetition and
 * insufficient material (all three end the game at once).
 *
 * Squares are numbered row by row from a8 (0) to h1 (63); White's pieces are positive numbers and
 * Black's negative (1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king). The board is kept from
 * White's side; `you` says which colour the player the state is oriented to has.
 *
 * The "shuffled back row" switch starts from one of the 960 back rows with the bishops on opposite
 * colours and the king between the rooks, the same for both sides. Castling then still puts the king
 * on the g- or c-file and the rook beside it on the f- or d-file; you castle by moving the king onto
 * its own rook.
 */

export type ChessLevel = 'easy' | 'medium' | 'hard';
export type ChessColour = 'white' | 'black';
export type ChessPromo = 'q' | 'r' | 'b' | 'n';
export type ChessEnd = 'checkmate' | 'stalemate' | 'fifty' | 'repetition' | 'material';

export interface ChessConfig {
  level: ChessLevel;
  /** The colour you play against the computer (White moves first). */
  colour: ChessColour;
  /** Start from a shuffled back row (one of 960, chosen by the seed). Off by default. */
  shuffled: boolean;
}

export interface ChessPlayed {
  /** The move in the engine's packed form. */
  move: number;
  from: number;
  /** Where the moving piece (the king, for castling) ends. */
  to: number;
  by: 'you' | 'cpu';
  /** The piece that moved (1..6). */
  piece: number;
  /** The piece taken (0 for none). */
  captured: number;
  /** The piece a pawn became (0 for none). */
  promo: number;
  castle: boolean;
  /** The move in standard algebraic notation ("Nf3", "exd5", "O-O", "e8=Q#"). */
  san: string;
}

export interface ChessState {
  level: ChessLevel;
  shuffled: boolean;
  seed: string;
  /** Which of the 960 back rows the game started from (518 is the usual one). */
  backRow: number;
  board: number[];
  /** The colour to move: 1 White, -1 Black. */
  side: 1 | -1;
  /** Castling rook squares, or -1 once the right is gone: White king side, White queen side, Black king side, Black queen side. */
  castling: number[];
  /** The square a pawn may be taken on en passant, or -1. */
  ep: number;
  /** Plies since the last capture or pawn move (the fifty-move rule ends the game at 100). */
  halfmove: number;
  /** Keys of the positions since the last capture or pawn move, the current one last (for repetition). */
  trail: number[];
  /** The colour of the player this state is oriented to. */
  you: 1 | -1;
  /** Moves made by both sides. */
  plies: number;
  /** Your moves. */
  moves: number;
  lastMoves: ChessPlayed[];
  /** The side to move is in check. */
  check: boolean;
  over: boolean;
  outcome?: 'win' | 'loss' | 'draw';
  endReason?: ChessEnd;
  elapsedMs: number;
}

export interface ChessResult {
  outcome: 'win' | 'loss' | 'draw';
  moves: number;
  level: ChessLevel;
  endReason: ChessEnd | 'unfinished';
  shuffled: boolean;
}

export type ChessAction = RulesAction<'MOVE', { from: number; to: number; promo?: ChessPromo }>;

const PROMO_PIECE: Record<ChessPromo, number> = { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT };
export const CHESS_PROMOS: readonly ChessPromo[] = ['q', 'r', 'b', 'n'];
const STANDARD_ROW = 518;

const LEVEL_MULTIPLIER: Record<ChessLevel, number> = { easy: 1, medium: 1.5, hard: 2 };
const WIN_POINTS = 600;
const DRAW_POINTS = 250;
/** A quick win scores up to this much more: 5 less for each of your moves. */
const SPEED_BONUS = 400;

// ---------------------------------------------------------------- Positions

/** The engine's board for a state. */
export function chessBoard(state: Pick<ChessState, 'board' | 'side' | 'castling' | 'ep' | 'halfmove' | 'trail'>): Board {
  return new Board({ board: state.board, side: state.side, castling: state.castling, ep: state.ep, halfmove: state.halfmove }, state.trail);
}

const LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];

/** A move in standard algebraic notation; `board` is the position before it, `legal` its legal moves. */
export function sanOf(board: Board, m: number, legal: readonly number[] = board.legal()): string {
  const flag = moveFlag(m);
  let san: string;
  if (flag === FLAG_CASTLE_K || flag === FLAG_CASTLE_Q) san = flag === FLAG_CASTLE_K ? 'O-O' : 'O-O-O';
  else {
    const from = moveFrom(m);
    const to = moveTo(m);
    const kind = Math.abs(board.b[from]);
    const takes = board.capturedBy(m) !== 0;
    if (kind === PAWN) {
      san = `${takes ? `${'abcdefgh'[colOf(from)]}x` : ''}${squareName(to)}`;
      if (movePromo(m)) san += `=${LETTER[movePromo(m)]}`;
    } else {
      const rivals = legal.filter((o) => o !== m && moveTo(o) === to && moveFrom(o) !== from && Math.abs(board.b[moveFrom(o)]) === kind && moveFlag(o) < FLAG_CASTLE_K);
      let which = '';
      if (rivals.length) {
        const sameCol = rivals.some((o) => colOf(moveFrom(o)) === colOf(from));
        const sameRow = rivals.some((o) => rowOf(moveFrom(o)) === rowOf(from));
        if (!sameCol) which = 'abcdefgh'[colOf(from)];
        else if (!sameRow) which = String(8 - rowOf(from));
        else which = squareName(from);
      }
      san = `${LETTER[kind]}${which}${takes ? 'x' : ''}${squareName(to)}`;
    }
  }
  board.make(m);
  if (board.inCheck()) san += board.hasLegal() ? '+' : '#';
  board.unmake(m);
  return san;
}

/** The square you tap to finish a move: castling is the king onto its rook in the shuffled game, and onto its g- or c-file square otherwise. */
export function chessMoveTarget(board: Board, m: number, shuffled: boolean): number {
  const flag = moveFlag(m);
  if (flag !== FLAG_CASTLE_K && flag !== FLAG_CASTLE_Q) return moveTo(m);
  return shuffled ? board.castleRook(m) : moveTo(m);
}

/** The legal move an action names, or 0. A castle may name the king's end square (when no plain king move goes there) or its own rook. */
export function findChessMove(board: Board, from: number, to: number, promo?: ChessPromo): number {
  if (from === to) return 0;
  const legal = board.legal();
  const want = promo ? PROMO_PIECE[promo] : 0;
  for (const m of legal) {
    if (moveFlag(m) >= FLAG_CASTLE_K) continue;
    if (moveFrom(m) === from && moveTo(m) === to && movePromo(m) === want) return m;
  }
  if (promo) return 0;
  for (const m of legal) {
    if (moveFlag(m) < FLAG_CASTLE_K || moveFrom(m) !== from) continue;
    if (to === board.castleRook(m) || to === moveTo(m)) return m;
  }
  return 0;
}

// ---------------------------------------------------------------- Computer player

/** How the computer plays at each level: search depth and size, and how often it settles for a move that only looks nearly as good. */
const PLAN: Record<ChessLevel, { depth: number; nodes: number; slip: number; margin: number }> = {
  easy: { depth: 2, nodes: 1500, slip: 0.45, margin: 260 },
  medium: { depth: 3, nodes: 9000, slip: 0.15, margin: 50 },
  hard: { depth: 40, nodes: 40000, slip: 0, margin: 0 },
};

/** The node budget of each level's search (for tests). */
export const CHESS_NODE_BUDGET: Record<ChessLevel, number> = { easy: PLAN.easy.nodes, medium: PLAN.medium.nodes, hard: PLAN.hard.nodes };

/** The computer's move for the side to move. Deterministic for a seed and ply, so the server's replay matches. */
export function chooseChessMove(state: ChessState, level: ChessLevel = state.level, seed: string = state.seed): number {
  const board = chessBoard(state);
  const legal = board.legal();
  if (legal.length <= 1) return legal[0] ?? 0;
  const rng = createRng(`${seed}|${state.plies}`).fork('chess-cpu');
  const plan = PLAN[level];
  // A shuffled order gives each game its own openings; the search keeps the first of equal moves.
  const order = rng.shuffle(legal);
  if (plan.slip > 0 && rng.int(1000) < plan.slip * 1000) {
    const scores = shallowScores(board, order);
    const best = Math.max(...scores);
    const near = order.filter((_, i) => scores[i] >= best - plan.margin);
    return near[rng.int(near.length)];
  }
  return searchBest(board, { maxDepth: plan.depth, nodes: plan.nodes }, order).move;
}

// ---------------------------------------------------------------- Game

/** Play a legal move for the side to move and settle check, mate and the draws. */
export function playChessMove(state: ChessState, m: number): ChessState {
  const board = chessBoard(state);
  const legal = board.legal();
  const from = moveFrom(m);
  const flag = moveFlag(m);
  const castle = flag === FLAG_CASTLE_K || flag === FLAG_CASTLE_Q;
  const played: ChessPlayed = {
    move: m,
    from,
    to: castle ? castleTargets(state.side, flag === FLAG_CASTLE_K).king : moveTo(m),
    by: state.side === state.you ? 'you' : 'cpu',
    piece: Math.abs(board.b[from]),
    captured: Math.abs(board.capturedBy(m)),
    promo: movePromo(m),
    castle,
    san: sanOf(board, m, legal),
  };
  board.make(m);
  const data = board.data();
  const trail = board.trail.slice(Math.max(0, board.trail.length - 1 - data.halfmove));
  const next: ChessState = {
    ...state,
    board: data.board as number[],
    side: data.side,
    castling: data.castling as number[],
    ep: data.ep,
    halfmove: data.halfmove,
    trail,
    plies: state.plies + 1,
    moves: state.moves + (played.by === 'you' ? 1 : 0),
    lastMoves: [...state.lastMoves, played].slice(-6),
    check: board.inCheck(),
  };
  const mover = played.by === 'you' ? 'win' : 'loss';
  if (!board.hasLegal()) return next.check ? { ...next, over: true, outcome: mover, endReason: 'checkmate' } : { ...next, over: true, outcome: 'draw', endReason: 'stalemate' };
  if (board.deadPosition()) return { ...next, over: true, outcome: 'draw', endReason: 'material' };
  if (board.repeats() >= 3) return { ...next, over: true, outcome: 'draw', endReason: 'repetition' };
  if (data.halfmove >= 100) return { ...next, over: true, outcome: 'draw', endReason: 'fifty' };
  return next;
}

/** Your move from an action, or 0 when it isn't legal or isn't your turn. */
function actionMove(state: ChessState, action: ChessAction): number {
  if (state.over || state.side !== state.you) return 0;
  return findChessMove(chessBoard(state), action.payload.from, action.payload.to, action.payload.promo);
}

export const chessRules: GameRules<ChessConfig, ChessState, ChessAction, ChessResult> = {
  gameId: CHESS_GAME_ID,
  rulesVersion: 1,
  options: [
    LEVEL_RULES_OPTION,
    {
      key: 'colour',
      label: 'Your colour',
      choices: [
        { value: 'white', label: 'White' },
        { value: 'black', label: 'Black' },
      ],
    },
    ruleSwitch('shuffled', 'Shuffled back row', false),
  ],

  parseConfig(input) {
    const config = asConfigRecord(input);
    return {
      level: readEnum(config, 'level', ['easy', 'medium', 'hard'] as const, 'medium'),
      colour: readEnum(config, 'colour', ['white', 'black'] as const, 'white'),
      shuffled: readBool(config, 'shuffled', false),
    };
  },

  init(seed, config) {
    const backRow = config.shuffled ? createRng(seed).fork('chess-row').int(960) : STANDARD_ROW;
    const start = startPosition(backRowFromNumber(backRow));
    const board = new Board(start);
    const state: ChessState = {
      level: config.level,
      shuffled: config.shuffled,
      seed,
      backRow,
      board: start.board as number[],
      side: 1,
      castling: start.castling as number[],
      ep: -1,
      halfmove: 0,
      trail: [board.key()],
      you: config.colour === 'black' ? -1 : 1,
      plies: 0,
      moves: 0,
      lastMoves: [],
      check: false,
      over: false,
      elapsedMs: 0,
    };
    // Playing Black, the computer opens.
    return state.you === -1 ? playChessMove(state, chooseChessMove(state)) : state;
  },

  parseAction(type, payload) {
    if (type !== 'MOVE' || !isRecord(payload)) return null;
    const { from, to, promo } = payload;
    if (!isNonNegativeInt(from) || from >= 64 || !isNonNegativeInt(to) || to >= 64) return null;
    if (promo !== undefined && !(CHESS_PROMOS as readonly unknown[]).includes(promo)) return null;
    return { type: 'MOVE', payload: promo === undefined ? { from, to } : { from, to, promo: promo as ChessPromo } };
  },

  advance: (state, tMs) => (tMs > state.elapsedMs ? { ...state, elapsedMs: tMs } : state),

  reduce(state, action) {
    const m = actionMove(state, action);
    if (!m) return state;
    const next = playChessMove(state, m);
    if (next.over) return next;
    // The computer answers straight away, inside the same deterministic step.
    return playChessMove(next, chooseChessMove(next));
  },

  isOver: (state) => state.over,

  score(state) {
    if (!state.over) return 0;
    const points = state.outcome === 'win' ? WIN_POINTS + Math.max(0, SPEED_BONUS - 5 * state.moves) : state.outcome === 'draw' ? DRAW_POINTS : Math.min(150, 3 * state.moves);
    return Math.round(points * LEVEL_MULTIPLIER[state.level]);
  },

  progress: (state) => (state.over ? 1 : Math.min(0.95, state.plies / 80)),

  achievements: [
    { id: 'chess_first_win', name: 'Checkmate!', description: 'Win a game of chess', earned: (r) => r.outcome === 'win' },
    { id: 'chess_hard_win', name: 'Grand plan', description: 'Beat the computer on Hard', earned: (r) => r.outcome === 'win' && r.level === 'hard' },
    { id: 'chess_quick', name: 'Short and sharp', description: 'Win in 25 moves or fewer', earned: (r) => r.outcome === 'win' && r.moves <= 25 },
    { id: 'chess_shuffled', name: 'Any start will do', description: 'Win from a shuffled back row', earned: (r) => r.outcome === 'win' && r.shuffled },
  ],

  result: (state) => ({ outcome: state.outcome ?? 'draw', moves: state.moves, level: state.level, endReason: state.endReason ?? 'unfinished', shuffled: state.shuffled }),

  limits: { maxActions: 600, maxDurationMs: () => 3 * 60 * 60 * 1000, minActionIntervalMs: 200, allowPause: true },

  race: { ranking: 'score_then_time' },

  // Nothing is hidden, but the seed would let a battle opponent predict the computer, and the clock changes every tick.
  view: (state) => ({ ...state, seed: '', elapsedMs: 0 }),

  versus: {
    ply(state, action) {
      const m = actionMove(state, action);
      if (!m) return null;
      return { state: playChessMove(state, m), turnOver: true };
    },
    flip: flipChess,
    outcome: (state) => (state.over ? state.outcome ?? 'draw' : null),
    // Seat 0 moves first, so it plays White.
    config: { colour: 'white' },
  },
};

/** The game from the other player's side: the colours swap seats. */
export function flipChess(state: ChessState): ChessState {
  return {
    ...state,
    you: -state.you as 1 | -1,
    lastMoves: state.lastMoves.map((m) => ({ ...m, by: flipBy(m.by) })),
    outcome: flipOutcome(state.outcome),
  };
}

export interface ChessMoveChoice {
  move: number;
  from: number;
  /** The square to tap to finish the move. */
  target: number;
  /** The piece a pawn becomes (0 for none). */
  promo: number;
}

/** Your legal moves now (empty when it isn't your turn or the game is over). */
export function chessPlayerMoves(state: ChessState): ChessMoveChoice[] {
  if (state.over || state.side !== state.you) return [];
  const board = chessBoard(state);
  return board.legal().map((move) => ({ move, from: moveFrom(move), target: chessMoveTarget(board, move, state.shuffled), promo: movePromo(move) }));
}

/** The action payload for a move from chessPlayerMoves. */
export function chessMovePayload(choice: ChessMoveChoice): { from: number; to: number; promo?: ChessPromo } {
  return choice.promo ? { from: choice.from, to: choice.target, promo: CHESS_PROMOS[[QUEEN, ROOK, BISHOP, KNIGHT].indexOf(choice.promo)] } : { from: choice.from, to: choice.target };
}

/** The pieces each side has lost so far (kinds 1..5, most valuable first), from the starting set. */
export function chessCaptured(state: Pick<ChessState, 'board'>): { white: number[]; black: number[] } {
  const full = [0, 8, 2, 2, 2, 1];
  const count = (side: number) => {
    const have = [0, 0, 0, 0, 0, 0];
    for (const p of state.board) if (p * side > 0 && Math.abs(p) < KING) have[Math.abs(p)]++;
    // A promoted piece stands in for the pawn it was.
    for (let k = KNIGHT; k <= QUEEN; k++) if (have[k] > full[k]) have[PAWN] += have[k] - full[k];
    const lost: number[] = [];
    for (let k = QUEEN; k >= PAWN; k--) for (let i = have[k]; i < full[k]; i++) lost.push(k);
    return lost;
  };
  return { white: count(1), black: count(-1) };
}
