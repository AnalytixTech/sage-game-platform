/**
 * The xiangqi engine shared by the rules and the computer player: a 90-point board with make and
 * unmake, a legal move generator (palace, river, blocked horses and elephants, cannon screens, the
 * flying-general rule), Zobrist keys for repetition, and an alpha-beta search bounded by a node
 * count so it is deterministic and fast.
 *
 * Points are numbered row by row from the top left: index = row * 9 + col, row 0 is Black's back
 * row and row 9 Red's. Red pieces are positive, Black negative: 1 soldier, 2 advisor, 3 elephant,
 * 4 horse, 5 cannon, 6 chariot, 7 general.
 */

export const SOLDIER = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const CANNON = 5;
export const CHARIOT = 6;
export const GENERAL = 7;

export const COLS = 9;
export const ROWS = 10;
export const POINTS = 90;

export const rowOf = (p: number) => Math.floor(p / COLS);
export const colOf = (p: number) => p % COLS;
const at = (r: number, c: number) => r * COLS + c;
const inside = (r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
/** True for a point on Red's half of the board (rows 5 to 9). */
export const redHalf = (p: number) => rowOf(p) >= 5;
const inPalace = (r: number, c: number) => c >= 3 && c <= 5 && ((r >= 0 && r <= 2) || (r >= 7 && r <= 9));

// ---------------------------------------------------------------- Move encoding

export const encodeMove = (from: number, to: number) => from | (to << 7);
export const moveFrom = (m: number) => m & 127;
export const moveTo = (m: number) => (m >> 7) & 127;

// ---------------------------------------------------------------- Geometry

const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

/** The general's steps: one point along a line, inside the palace. */
const GENERAL_STEPS: number[][] = Array.from({ length: POINTS }, (_, p) =>
  inPalace(rowOf(p), colOf(p)) ? ORTHO.filter(([dr, dc]) => inPalace(rowOf(p) + dr, colOf(p) + dc)).map(([dr, dc]) => at(rowOf(p) + dr, colOf(p) + dc)) : []
);
/** The advisor's steps: one point diagonally, inside the palace. */
const ADVISOR_STEPS: number[][] = Array.from({ length: POINTS }, (_, p) =>
  inPalace(rowOf(p), colOf(p)) ? DIAG.filter(([dr, dc]) => inPalace(rowOf(p) + dr, colOf(p) + dc)).map(([dr, dc]) => at(rowOf(p) + dr, colOf(p) + dc)) : []
);
/** The elephant's moves as [to, eye]: two points diagonally, never over the river, blocked by a piece on the eye between. */
const ELEPHANT_STEPS: Array<Array<[number, number]>> = Array.from({ length: POINTS }, (_, p) => {
  const out: Array<[number, number]> = [];
  for (const [dr, dc] of DIAG) {
    const r = rowOf(p) + 2 * dr;
    const c = colOf(p) + 2 * dc;
    if (!inside(r, c) || redHalf(at(r, c)) !== redHalf(p)) continue;
    out.push([at(r, c), at(rowOf(p) + dr, colOf(p) + dc)]);
  }
  return out;
});
/** The horse's moves as [to, leg]: one point along a line then one diagonally outwards, blocked by a piece on the leg. */
const HORSE_STEPS: Array<Array<[number, number]>> = Array.from({ length: POINTS }, (_, p) => {
  const out: Array<[number, number]> = [];
  const r = rowOf(p);
  const c = colOf(p);
  for (const [dr, dc] of ORTHO) {
    if (!inside(r + dr, c + dc)) continue;
    const leg = at(r + dr, c + dc);
    const sides = dr === 0 ? [[-1, 2 * dc], [1, 2 * dc]] : [[2 * dr, -1], [2 * dr, 1]];
    for (const [sr, sc] of sides) if (inside(r + sr, c + sc)) out.push([at(r + sr, c + sc), leg]);
  }
  return out;
});
/** The reverse: for each point, the [horse, leg] pairs from which a horse reaches it. */
const HORSE_FROM: Array<Array<[number, number]>> = Array.from({ length: POINTS }, () => []);
HORSE_STEPS.forEach((steps, h) => steps.forEach(([to, leg]) => HORSE_FROM[to].push([h, leg])));
/** RAYS[p][dir]: the points from p outwards along a line (up, down, left, right), nearest first. */
const RAYS: number[][][] = Array.from({ length: POINTS }, (_, p) =>
  ORTHO.map(([dr, dc]) => {
    const out: number[] = [];
    for (let r = rowOf(p) + dr, c = colOf(p) + dc; inside(r, c); r += dr, c += dc) out.push(at(r, c));
    return out;
  })
);

// ---------------------------------------------------------------- Zobrist keys

/** A fixed pseudo-random stream (mulberry32), so keys are the same on every device and server. */
function stream(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}
const next32 = stream(0x9a11_7e5a);
const fill = (n: number) => Uint32Array.from({ length: n }, () => next32());
const Z_LO = fill(15 * POINTS);
const Z_HI = fill(15 * POINTS);
const Z_SIDE_LO = next32();
const Z_SIDE_HI = next32();
const zi = (piece: number, p: number) => (piece + 7) * POINTS + p;

// ---------------------------------------------------------------- Position

export interface XiangqiPosition {
  board: readonly number[];
  /** 1 when Red is to move, -1 for Black. */
  side: 1 | -1;
}

/** The usual starting position. */
export function xiangqiStart(): XiangqiPosition {
  const board: number[] = new Array(POINTS).fill(0);
  const back = [CHARIOT, HORSE, ELEPHANT, ADVISOR, GENERAL, ADVISOR, ELEPHANT, HORSE, CHARIOT];
  back.forEach((piece, c) => {
    board[at(9, c)] = piece;
    board[at(0, c)] = -piece;
  });
  for (const c of [1, 7]) {
    board[at(7, c)] = CANNON;
    board[at(2, c)] = -CANNON;
  }
  for (const c of [0, 2, 4, 6, 8]) {
    board[at(6, c)] = SOLDIER;
    board[at(3, c)] = -SOLDIER;
  }
  return { board, side: 1 };
}

export class Board {
  b = new Int8Array(POINTS);
  side: 1 | -1 = 1;
  generals = [0, 0];
  lo = 0;
  hi = 0;
  /** Keys of the positions so far (the current one last). */
  trail: number[] = [];
  private undo: number[] = [];

  constructor(data: XiangqiPosition, history: readonly number[] = []) {
    for (let p = 0; p < POINTS; p++) {
      this.b[p] = data.board[p];
      if (data.board[p] === GENERAL) this.generals[0] = p;
      if (data.board[p] === -GENERAL) this.generals[1] = p;
    }
    this.side = data.side;
    this.rehash();
    this.trail = history.length ? history.slice() : [this.key()];
  }

  board(): number[] {
    return Array.from(this.b);
  }

  /** The position's key: 53 bits of its Zobrist hash (pieces and side to move). */
  key(): number {
    return (this.lo >>> 0) * 2097152 + (this.hi >>> 11);
  }

  private rehash() {
    let lo = 0;
    let hi = 0;
    for (let p = 0; p < POINTS; p++) {
      if (!this.b[p]) continue;
      lo ^= Z_LO[zi(this.b[p], p)];
      hi ^= Z_HI[zi(this.b[p], p)];
    }
    if (this.side === -1) {
      lo ^= Z_SIDE_LO;
      hi ^= Z_SIDE_HI;
    }
    this.lo = lo;
    this.hi = hi;
  }

  generalAt(side: number) {
    return this.generals[side === 1 ? 0 : 1];
  }

  /**
   * True when `by` attacks point p. Advisors and elephants are left out: they can never reach the
   * other side's palace, and this is only asked about generals. The other general counts along an
   * open file (the generals may never face each other).
   */
  attacked(p: number, by: number): boolean {
    const b = this.b;
    const rays = RAYS[p];
    for (let d = 0; d < 4; d++) {
      const ray = rays[d];
      let i = 0;
      for (; i < ray.length; i++) {
        const q = b[ray[i]];
        if (!q) continue;
        if (q === CHARIOT * by || (d < 2 && q === GENERAL * by)) return true;
        break;
      }
      // Past the first piece (the screen), the next piece is hit by a cannon.
      for (i++; i < ray.length; i++) {
        const q = b[ray[i]];
        if (!q) continue;
        if (q === CANNON * by) return true;
        break;
      }
    }
    const horse = HORSE * by;
    for (const [h, leg] of HORSE_FROM[p]) if (b[h] === horse && b[leg] === 0) return true;
    const soldier = SOLDIER * by;
    const r = rowOf(p);
    const c = colOf(p);
    if (by === 1) {
      // Red soldiers move up the board; across the river they also step sideways.
      if (r < 9 && b[p + COLS] === soldier) return true;
      if (r <= 4 && ((c > 0 && b[p - 1] === soldier) || (c < 8 && b[p + 1] === soldier))) return true;
    } else {
      if (r > 0 && b[p - COLS] === soldier) return true;
      if (r >= 5 && ((c > 0 && b[p - 1] === soldier) || (c < 8 && b[p + 1] === soldier))) return true;
    }
    return false;
  }

  inCheck(side: number = this.side): boolean {
    return this.attacked(this.generalAt(side), -side);
  }

  /** Pseudo-legal moves for the side to move (its general may be left in check), appended to `out`. */
  generate(out: number[], capturesOnly = false): number[] {
    const b = this.b;
    const side = this.side;
    const add = (from: number, to: number) => {
      const q = b[to] * side;
      if (q > 0 || (capturesOnly && q === 0)) return;
      out.push(encodeMove(from, to));
    };
    for (let p = 0; p < POINTS; p++) {
      const kind = b[p] * side;
      if (kind <= 0) continue;
      switch (kind) {
        case GENERAL:
          for (const t of GENERAL_STEPS[p]) add(p, t);
          break;
        case ADVISOR:
          for (const t of ADVISOR_STEPS[p]) add(p, t);
          break;
        case ELEPHANT:
          for (const [t, eye] of ELEPHANT_STEPS[p]) if (b[eye] === 0) add(p, t);
          break;
        case HORSE:
          for (const [t, leg] of HORSE_STEPS[p]) if (b[leg] === 0) add(p, t);
          break;
        case CHARIOT:
          for (const ray of RAYS[p])
            for (const t of ray) {
              if (b[t] === 0) {
                if (!capturesOnly) out.push(encodeMove(p, t));
                continue;
              }
              if (b[t] * side < 0) out.push(encodeMove(p, t));
              break;
            }
          break;
        case CANNON:
          for (const ray of RAYS[p]) {
            let i = 0;
            for (; i < ray.length; i++) {
              if (b[ray[i]] !== 0) break;
              if (!capturesOnly) out.push(encodeMove(p, ray[i]));
            }
            for (i++; i < ray.length; i++) {
              const q = b[ray[i]];
              if (!q) continue;
              if (q * side < 0) out.push(encodeMove(p, ray[i]));
              break;
            }
          }
          break;
        case SOLDIER: {
          const r = rowOf(p);
          const c = colOf(p);
          const fwd = r - side;
          if (fwd >= 0 && fwd < ROWS) add(p, at(fwd, c));
          const crossed = side === 1 ? r <= 4 : r >= 5;
          if (crossed) {
            if (c > 0) add(p, p - 1);
            if (c < 8) add(p, p + 1);
          }
          break;
        }
      }
    }
    return out;
  }

  make(m: number) {
    const from = moveFrom(m);
    const to = moveTo(m);
    const piece = this.b[from];
    const captured = this.b[to];
    this.undo.push(captured, this.lo, this.hi);
    if (captured) {
      this.lo ^= Z_LO[zi(captured, to)];
      this.hi ^= Z_HI[zi(captured, to)];
    }
    this.lo ^= Z_LO[zi(piece, from)] ^ Z_LO[zi(piece, to)];
    this.hi ^= Z_HI[zi(piece, from)] ^ Z_HI[zi(piece, to)];
    this.b[to] = piece;
    this.b[from] = 0;
    if (piece === GENERAL) this.generals[0] = to;
    else if (piece === -GENERAL) this.generals[1] = to;
    this.side = -this.side as 1 | -1;
    this.lo ^= Z_SIDE_LO;
    this.hi ^= Z_SIDE_HI;
    this.trail.push(this.key());
  }

  unmake(m: number) {
    const from = moveFrom(m);
    const to = moveTo(m);
    this.trail.pop();
    this.side = -this.side as 1 | -1;
    this.hi = this.undo.pop() as number;
    this.lo = this.undo.pop() as number;
    const captured = this.undo.pop() as number;
    const piece = this.b[to];
    this.b[from] = piece;
    this.b[to] = captured;
    if (piece === GENERAL) this.generals[0] = from;
    else if (piece === -GENERAL) this.generals[1] = from;
  }

  /** Every legal move for the side to move. */
  legal(): number[] {
    const out: number[] = [];
    for (const m of this.generate([])) {
      this.make(m);
      if (!this.inCheck(-this.side)) out.push(m);
      this.unmake(m);
    }
    return out;
  }

  /** True when the side to move has at least one legal move. */
  hasLegal(): boolean {
    for (const m of this.generate([])) {
      this.make(m);
      const ok = !this.inCheck(-this.side);
      this.unmake(m);
      if (ok) return true;
    }
    return false;
  }

  /** Neither side has a piece that can cross the river (chariot, horse, cannon or soldier), so no one can ever be mated. */
  deadPosition(): boolean {
    for (let p = 0; p < POINTS; p++) {
      const k = Math.abs(this.b[p]);
      if (k === SOLDIER || k === HORSE || k === CANNON || k === CHARIOT) return false;
    }
    return true;
  }
}

// ---------------------------------------------------------------- Evaluation

export const PIECE_VALUE = [0, 100, 200, 200, 400, 450, 900, 0];

/** Placement bonuses from Red's side (Black reads them upside down), built from simple rules. */
const PST: number[][] = Array.from({ length: 8 }, (_, kind) =>
  Array.from({ length: POINTS }, (_, p) => {
    const r = rowOf(p);
    const c = colOf(p);
    const centre = 4 - Math.abs(c - 4);
    switch (kind) {
      case SOLDIER:
        // Across the river a soldier is worth much more, most of all near the palace, least on the far row.
        if (r >= 5) return r === 5 || r === 6 ? (c === 4 ? 10 : 0) : 0;
        if (r === 0) return 40;
        return 70 + (c >= 3 && c <= 5 ? 30 : 10) + (r <= 2 ? 20 : 0);
      case HORSE:
        return 6 * centre + (r <= 4 ? 30 - 5 * Math.abs(r - 2) : 0) + (r === 9 ? -15 : 0) + (c === 0 || c === 8 ? -10 : 0);
      case CANNON:
        return (c === 4 ? 15 : 0) + (r === 7 ? 5 : 0) + (r <= 2 ? 6 : 0);
      case CHARIOT:
        return 4 * centre + (r <= 4 ? 20 : 0) + (r === 9 && (c === 0 || c === 8) ? -10 : 0);
      case GENERAL:
        return -8 * Math.abs(c - 4) - 6 * (9 - r);
      case ADVISOR:
      case ELEPHANT:
        return c === 4 ? 5 : 0;
      default:
        return 0;
    }
  })
);

/** The position's value for the side to move. */
export function evaluate(board: Board): number {
  const b = board.b;
  let score = 0;
  let redAdvisors = 0;
  let blackAdvisors = 0;
  let redAttack = 0;
  let blackAttack = 0;
  for (let p = 0; p < POINTS; p++) {
    const q = b[p];
    if (!q) continue;
    if (q > 0) {
      score += PIECE_VALUE[q] + PST[q][p];
      if (q === ADVISOR) redAdvisors++;
      else if (q >= HORSE && q <= CHARIOT) redAttack += q === CHARIOT ? 2 : 1;
    } else {
      const k = -q;
      // Black reads the tables turned round: row r becomes 9 - r.
      score -= PIECE_VALUE[k] + PST[k][POINTS - 1 - p];
      if (k === ADVISOR) blackAdvisors++;
      else if (k >= HORSE && k <= CHARIOT) blackAttack += k === CHARIOT ? 2 : 1;
    }
  }
  // Missing advisors matter more while the other side still has attackers.
  score -= (2 - redAdvisors) * 8 * blackAttack;
  score += (2 - blackAdvisors) * 8 * redAttack;
  return board.side === 1 ? score : -score;
}

// ---------------------------------------------------------------- Search

export const MATE = 30000;
const INF = 1_000_000;
const TT_SIZE = 1 << 14;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

export interface SearchOptions {
  maxDepth: number;
  /** Most positions to visit; the search stops there and keeps the best move so far. */
  nodes: number;
}

export interface SearchResult {
  move: number;
  score: number;
  depth: number;
  nodes: number;
}

class Searcher {
  nodes = 0;
  aborted = false;
  private ttKey = new Float64Array(TT_SIZE);
  private ttMove = new Int32Array(TT_SIZE);
  private ttDepth = new Int8Array(TT_SIZE);
  private ttFlag = new Int8Array(TT_SIZE);
  private ttScore = new Int32Array(TT_SIZE);
  private killers = new Int32Array(256);
  private history = new Int32Array(128 * 128);
  private lists: number[][] = Array.from({ length: 96 }, () => []);
  private scores: number[][] = Array.from({ length: 96 }, () => []);

  constructor(private board: Board, public budget: number) {}

  private order(moves: number[], scores: number[], ply: number, ttMove: number) {
    const b = this.board.b;
    scores.length = moves.length;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      let s: number;
      if (m === ttMove) s = 1_000_000;
      else {
        const victim = Math.abs(b[moveTo(m)]);
        if (victim) s = 100_000 + PIECE_VALUE[victim === GENERAL ? 6 : victim] * 4 - Math.abs(b[moveFrom(m)]);
        else if (m === this.killers[ply * 2]) s = 80_000;
        else if (m === this.killers[ply * 2 + 1]) s = 79_000;
        else s = this.history[moveFrom(m) * 128 + moveTo(m)];
      }
      scores[i] = s;
    }
  }

  private pick(moves: number[], scores: number[], i: number) {
    let best = i;
    for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[best]) best = j;
    if (best !== i) {
      const m = moves[i];
      moves[i] = moves[best];
      moves[best] = m;
      const s = scores[i];
      scores[i] = scores[best];
      scores[best] = s;
    }
  }

  private tick(): boolean {
    this.nodes++;
    if (this.nodes >= this.budget) this.aborted = true;
    return this.aborted;
  }

  quiesce(alpha: number, beta: number, ply: number): number {
    if (this.tick()) return 0;
    const stand = evaluate(this.board);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply >= 90) return stand;
    const moves = this.lists[ply];
    moves.length = 0;
    this.board.generate(moves, true);
    const scores = this.scores[ply];
    this.order(moves, scores, ply, 0);
    for (let i = 0; i < moves.length; i++) {
      this.pick(moves, scores, i);
      const m = moves[i];
      const gain = PIECE_VALUE[Math.abs(this.board.b[moveTo(m)])];
      if (stand + gain + 200 < alpha) continue;
      this.board.make(m);
      if (this.board.inCheck(-this.board.side)) {
        this.board.unmake(m);
        continue;
      }
      const v = -this.quiesce(-beta, -alpha, ply + 1);
      this.board.unmake(m);
      if (this.aborted) return 0;
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  negamax(depth: number, alpha: number, beta: number, ply: number): number {
    const board = this.board;
    const key = board.trail[board.trail.length - 1];
    if (ply > 0) {
      // A repetition inside the search, or of a position from the game, is scored as a draw.
      for (let i = board.trail.length - 3, back = 2; i >= 0 && back <= 120; i -= 2, back += 2) if (board.trail[i] === key) return 0;
    }
    const check = board.inCheck();
    if (check && ply < 60) depth += 1;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    if (this.tick()) return 0;

    const slot = key % TT_SIZE;
    let ttMove = 0;
    if (this.ttKey[slot] === key) {
      ttMove = this.ttMove[slot];
      if (ply > 0 && this.ttDepth[slot] >= depth) {
        let s = this.ttScore[slot];
        if (s > MATE - 1000) s -= ply;
        else if (s < -MATE + 1000) s += ply;
        const flag = this.ttFlag[slot];
        if (flag === EXACT || (flag === LOWER && s >= beta) || (flag === UPPER && s <= alpha)) return s;
      }
    }

    const list = board.generate([]);
    const listScores: number[] = [];
    this.order(list, listScores, ply, ttMove);
    const startAlpha = alpha;
    let best = -INF;
    let bestMove = 0;
    let legal = 0;
    for (let i = 0; i < list.length; i++) {
      this.pick(list, listScores, i);
      const m = list[i];
      const quiet = board.b[moveTo(m)] === 0;
      board.make(m);
      if (board.inCheck(-board.side)) {
        board.unmake(m);
        continue;
      }
      legal++;
      const v = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      board.unmake(m);
      if (this.aborted) return 0;
      if (v > best) {
        best = v;
        bestMove = m;
        if (v > alpha) {
          alpha = v;
          if (alpha >= beta) {
            if (quiet) {
              if (this.killers[ply * 2] !== m) {
                this.killers[ply * 2 + 1] = this.killers[ply * 2];
                this.killers[ply * 2] = m;
              }
              this.history[moveFrom(m) * 128 + moveTo(m)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    // With no legal move the side to move has lost, in check or not.
    if (legal === 0) return -MATE + ply;
    let stored = best;
    if (stored > MATE - 1000) stored += ply;
    else if (stored < -MATE + 1000) stored -= ply;
    this.ttKey[slot] = key;
    this.ttMove[slot] = bestMove;
    this.ttDepth[slot] = depth;
    this.ttScore[slot] = stored;
    this.ttFlag[slot] = best <= startAlpha ? UPPER : best >= beta ? LOWER : EXACT;
    return best;
  }

  /** Iterative deepening over the root moves, in the order given (the first is kept on ties). */
  root(rootMoves: number[], options: SearchOptions): SearchResult {
    const board = this.board;
    let order = rootMoves.slice();
    let bestMove = order[0];
    let bestScore = 0;
    let reached = 0;
    for (let depth = 1; depth <= options.maxDepth; depth++) {
      let iterBest = 0;
      let iterScore = -INF;
      let alpha = -INF;
      for (const m of order) {
        board.make(m);
        const v = -this.negamax(depth - 1, -INF, -alpha, 1);
        board.unmake(m);
        if (this.aborted) break;
        if (v > iterScore) {
          iterScore = v;
          iterBest = m;
        }
        if (v > alpha) alpha = v;
      }
      if (this.aborted) {
        // Part of a deeper search still counts when it found a move better than the last answer.
        if (iterBest && iterScore > bestScore) {
          bestMove = iterBest;
          bestScore = iterScore;
        }
        break;
      }
      bestMove = iterBest;
      bestScore = iterScore;
      reached = depth;
      order = [iterBest, ...order.filter((m) => m !== iterBest)];
      if (Math.abs(iterScore) > MATE - 100) break;
    }
    return { move: bestMove, score: bestScore, depth: reached, nodes: this.nodes };
  }
}

/**
 * The best move for the side to move, searched to `maxDepth` plies or until `nodes` positions have
 * been visited. `rootMoves` sets the order ties are broken in (all legal moves when left out).
 */
export function searchBest(board: Board, options: SearchOptions, rootMoves?: number[]): SearchResult {
  const moves = rootMoves ?? board.legal();
  if (moves.length <= 1) return { move: moves[0] ?? 0, score: 0, depth: 0, nodes: 0 };
  return new Searcher(board, options.nodes).root(moves, options);
}

/** A quick look at each move: the position after it with the captures that follow played out (from the mover's side). */
export function shallowScores(board: Board, moves: readonly number[], nodesEach = 300): number[] {
  const searcher = new Searcher(board, nodesEach);
  return moves.map((m) => {
    board.make(m);
    searcher.nodes = 0;
    searcher.aborted = false;
    const deep = board.hasLegal() ? -searcher.quiesce(-INF, INF, 1) : MATE;
    const v = searcher.aborted ? -evaluate(board) : deep;
    board.unmake(m);
    return v;
  });
}

/** Leaf counts for checking the move generator against known positions. */
export function perft(board: Board, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of board.generate([])) {
    board.make(m);
    if (!board.inCheck(-board.side)) n += depth === 1 ? 1 : perft(board, depth - 1);
    board.unmake(m);
  }
  return n;
}

/**
 * A position from the usual FEN-like notation for xiangqi: rows from Black's back row, letters
 * k a b n r c p (general, advisor, elephant, horse, chariot, cannon, soldier), Red in capitals.
 */
export function fromFen(fen: string): XiangqiPosition {
  const [placement, side] = fen.split(' ');
  const board: number[] = new Array(POINTS).fill(0);
  const kinds: Record<string, number> = { p: SOLDIER, a: ADVISOR, b: ELEPHANT, e: ELEPHANT, n: HORSE, h: HORSE, c: CANNON, r: CHARIOT, k: GENERAL };
  placement.split('/').forEach((rowText, r) => {
    let c = 0;
    for (const ch of rowText) {
      if (/\d/.test(ch)) {
        c += Number(ch);
        continue;
      }
      const kind = kinds[ch.toLowerCase()];
      board[at(r, c++)] = ch === ch.toLowerCase() ? -kind : kind;
    }
  });
  return { board, side: side === 'b' ? -1 : 1 };
}
