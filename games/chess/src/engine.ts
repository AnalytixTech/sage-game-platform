/**
 * The chess engine shared by the rules and the computer player: a 64-square board with make and
 * unmake, a legal move generator (castling from any back-row start, en passant, promotion),
 * Zobrist keys for repetition, and an alpha-beta search bounded by a node count so it is
 * deterministic and fast.
 *
 * Squares are numbered row by row from a8: index = row * 8 + col, row 0 is rank 8 and col 0 is the
 * a-file. White pieces are positive, black negative: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen,
 * 6 king.
 */

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const rowOf = (sq: number) => sq >> 3;
export const colOf = (sq: number) => sq & 7;
export const squareName = (sq: number) => `${'abcdefgh'[colOf(sq)]}${8 - rowOf(sq)}`;

// ---------------------------------------------------------------- Move encoding

/** Flags in a move: a pawn's double step, en passant, castling on the king's or the queen's side. */
export const FLAG_DOUBLE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE_K = 3;
export const FLAG_CASTLE_Q = 4;

/** A move packed into one number: from, to, promotion piece (0 or 2..5) and flag. */
export const encodeMove = (from: number, to: number, promo = 0, flag = 0) => from | (to << 6) | (promo << 12) | (flag << 15);
export const moveFrom = (m: number) => m & 63;
export const moveTo = (m: number) => (m >> 6) & 63;
export const movePromo = (m: number) => (m >> 12) & 7;
export const moveFlag = (m: number) => (m >> 15) & 7;

// ---------------------------------------------------------------- Geometry

const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
function targets(offsets: ReadonlyArray<readonly [number, number]>): number[][] {
  return Array.from({ length: 64 }, (_, sq) => {
    const out: number[] = [];
    for (const [dr, dc] of offsets) if (inside(rowOf(sq) + dr, colOf(sq) + dc)) out.push((rowOf(sq) + dr) * 8 + colOf(sq) + dc);
    return out;
  });
}
const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]] as const;
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;
/** Directions 0..3 run along ranks and files, 4..7 along diagonals. */
const DIRECTIONS = [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [-1, -1], [1, 1], [1, -1]] as const;
export const KNIGHT_TARGETS = targets(KNIGHT_STEPS);
export const KING_TARGETS = targets(KING_STEPS);
/** RAYS[sq][dir]: the squares from `sq` outwards in one direction, nearest first. */
export const RAYS: number[][][] = Array.from({ length: 64 }, (_, sq) =>
  DIRECTIONS.map(([dr, dc]) => {
    const out: number[] = [];
    for (let r = rowOf(sq) + dr, c = colOf(sq) + dc; inside(r, c); r += dr, c += dc) out.push(r * 8 + c);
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
const next32 = stream(0x5eed_c4e5);
const fill = (n: number) => Uint32Array.from({ length: n }, () => next32());
const Z_PIECE_LO = fill(13 * 64);
const Z_PIECE_HI = fill(13 * 64);
const Z_CASTLE_LO = fill(4);
const Z_CASTLE_HI = fill(4);
const Z_EP_LO = fill(8);
const Z_EP_HI = fill(8);
const Z_SIDE_LO = next32();
const Z_SIDE_HI = next32();
const zi = (piece: number, sq: number) => (piece + 6) * 64 + sq;

// ---------------------------------------------------------------- Position

export interface PositionData {
  board: readonly number[];
  /** 1 when White is to move, -1 for Black. */
  side: 1 | -1;
  /** Castling rook squares, or -1 once the right is gone: [White king side, White queen side, Black king side, Black queen side]. */
  castling: readonly number[];
  /** The square a pawn may be taken on en passant, or -1. */
  ep: number;
  /** Plies since the last capture or pawn move. */
  halfmove: number;
}

/** Index into the castling rights for a side and wing. */
const rightIndex = (side: number, kingSide: boolean) => (side === 1 ? 0 : 2) + (kingSide ? 0 : 1);
/** Where the king and the rook end after castling: the g- and f-files, or the c- and d-files. */
export const castleTargets = (side: number, kingSide: boolean) => {
  const back = side === 1 ? 56 : 0;
  return { king: back + (kingSide ? 6 : 2), rook: back + (kingSide ? 5 : 3) };
};

export class Board {
  b = new Int8Array(64);
  side: 1 | -1 = 1;
  castle = new Int8Array([-1, -1, -1, -1]);
  ep = -1;
  half = 0;
  kings = [0, 0];
  lo = 0;
  hi = 0;
  /** Keys of the positions since the last capture or pawn move, newest last (the current one included). */
  trail: number[] = [];
  private undo: number[] = [];

  constructor(data: PositionData, history: readonly number[] = []) {
    for (let sq = 0; sq < 64; sq++) {
      this.b[sq] = data.board[sq];
      if (data.board[sq] === KING) this.kings[0] = sq;
      if (data.board[sq] === -KING) this.kings[1] = sq;
    }
    this.side = data.side;
    for (let i = 0; i < 4; i++) this.castle[i] = data.castling[i];
    this.half = data.halfmove;
    this.ep = data.ep >= 0 && this.epCapturable(data.ep) ? data.ep : -1;
    this.rehash();
    this.trail = history.length ? history.slice() : [this.key()];
  }

  data(): PositionData {
    return { board: Array.from(this.b), side: this.side, castling: Array.from(this.castle), ep: this.ep, halfmove: this.half };
  }

  /** The position's key: 53 bits of its Zobrist hash (pieces, side to move, castling rights, en passant). */
  key(): number {
    return (this.lo >>> 0) * 2097152 + (this.hi >>> 11);
  }

  private rehash() {
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < 64; sq++) {
      if (!this.b[sq]) continue;
      lo ^= Z_PIECE_LO[zi(this.b[sq], sq)];
      hi ^= Z_PIECE_HI[zi(this.b[sq], sq)];
    }
    for (let i = 0; i < 4; i++) {
      if (this.castle[i] < 0) continue;
      lo ^= Z_CASTLE_LO[i];
      hi ^= Z_CASTLE_HI[i];
    }
    if (this.ep >= 0) {
      lo ^= Z_EP_LO[colOf(this.ep)];
      hi ^= Z_EP_HI[colOf(this.ep)];
    }
    if (this.side === -1) {
      lo ^= Z_SIDE_LO;
      hi ^= Z_SIDE_HI;
    }
    this.lo = lo;
    this.hi = hi;
  }

  /** An en passant square counts only when a pawn of the side to move stands ready to take on it. */
  private epCapturable(ep: number): boolean {
    const pawnRow = this.side === 1 ? rowOf(ep) + 1 : rowOf(ep) - 1;
    for (const dc of [-1, 1]) {
      const c = colOf(ep) + dc;
      if (c >= 0 && c < 8 && this.b[pawnRow * 8 + c] === PAWN * this.side) return true;
    }
    return false;
  }

  private put(sq: number, piece: number) {
    this.b[sq] = piece;
    this.lo ^= Z_PIECE_LO[zi(piece, sq)];
    this.hi ^= Z_PIECE_HI[zi(piece, sq)];
  }

  private lift(sq: number) {
    const piece = this.b[sq];
    this.b[sq] = 0;
    this.lo ^= Z_PIECE_LO[zi(piece, sq)];
    this.hi ^= Z_PIECE_HI[zi(piece, sq)];
  }

  private dropRight(i: number) {
    if (this.castle[i] < 0) return;
    this.castle[i] = -1;
    this.lo ^= Z_CASTLE_LO[i];
    this.hi ^= Z_CASTLE_HI[i];
  }

  kingSquare(side: number) {
    return this.kings[side === 1 ? 0 : 1];
  }

  /** True when `by` attacks `sq`. */
  attacked(sq: number, by: number): boolean {
    const b = this.b;
    const c = colOf(sq);
    // Pawns: a white pawn takes upwards, a black pawn downwards.
    if (by === 1) {
      if (c > 0 && sq + 7 < 64 && b[sq + 7] === PAWN) return true;
      if (c < 7 && sq + 9 < 64 && b[sq + 9] === PAWN) return true;
    } else {
      if (c < 7 && sq - 7 >= 0 && b[sq - 7] === -PAWN) return true;
      if (c > 0 && sq - 9 >= 0 && b[sq - 9] === -PAWN) return true;
    }
    const knight = KNIGHT * by;
    for (const t of KNIGHT_TARGETS[sq]) if (b[t] === knight) return true;
    const king = KING * by;
    for (const t of KING_TARGETS[sq]) if (b[t] === king) return true;
    const rays = RAYS[sq];
    for (let d = 0; d < 8; d++) {
      const straight = d < 4;
      for (const t of rays[d]) {
        const p = b[t];
        if (!p) continue;
        if (p * by > 0) {
          const kind = p * by;
          if (kind === QUEEN || (straight ? kind === ROOK : kind === BISHOP)) return true;
        }
        break;
      }
    }
    return false;
  }

  inCheck(side: number = this.side): boolean {
    return this.attacked(this.kingSquare(side), -side);
  }

  /** Pseudo-legal moves for the side to move (the mover's king may be left in check), appended to `out`. */
  generate(out: number[], capturesOnly = false): number[] {
    const b = this.b;
    const side = this.side;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq] * side;
      if (p <= 0) continue;
      if (p === PAWN) this.pawnMoves(sq, out, capturesOnly);
      else if (p === KNIGHT || p === KING) {
        for (const t of p === KNIGHT ? KNIGHT_TARGETS[sq] : KING_TARGETS[sq]) {
          const q = b[t] * side;
          if (q > 0 || (capturesOnly && q === 0)) continue;
          out.push(encodeMove(sq, t));
        }
      } else {
        const from = p === ROOK ? 0 : p === BISHOP ? 4 : 0;
        const to = p === ROOK ? 4 : 8;
        const rays = RAYS[sq];
        for (let d = from; d < to; d++) {
          for (const t of rays[d]) {
            const q = b[t] * side;
            if (q > 0) break;
            if (q < 0) {
              out.push(encodeMove(sq, t));
              break;
            }
            if (!capturesOnly) out.push(encodeMove(sq, t));
          }
        }
      }
    }
    if (!capturesOnly) this.castleMoves(out);
    return out;
  }

  private pawnMoves(sq: number, out: number[], capturesOnly: boolean) {
    const b = this.b;
    const side = this.side;
    const step = side === 1 ? -8 : 8;
    const lastRow = side === 1 ? 0 : 7;
    const startRow = side === 1 ? 6 : 1;
    const one = sq + step;
    const promotes = rowOf(one) === lastRow;
    const push = (to: number, flag = 0) => {
      if (promotes) for (let promo = QUEEN; promo >= KNIGHT; promo--) out.push(encodeMove(sq, to, promo, flag));
      else out.push(encodeMove(sq, to, 0, flag));
    };
    if (b[one] === 0 && (!capturesOnly || promotes)) {
      push(one);
      if (!capturesOnly && rowOf(sq) === startRow && b[one + step] === 0) out.push(encodeMove(sq, one + step, 0, FLAG_DOUBLE));
    }
    const c = colOf(sq);
    for (const dc of [-1, 1]) {
      if (c + dc < 0 || c + dc > 7) continue;
      const t = one + dc;
      if (b[t] * side < 0) push(t);
      else if (t === this.ep) out.push(encodeMove(sq, t, 0, FLAG_EP));
    }
  }

  /** Castling from any back-row start: the squares both pieces cross must be empty but for them, and the king may not pass through check. */
  private castleMoves(out: number[]) {
    const side = this.side;
    const k = this.kingSquare(side);
    for (const kingSide of [true, false]) {
      const rook = this.castle[rightIndex(side, kingSide)];
      if (rook < 0 || this.b[rook] !== ROOK * side) continue;
      const end = castleTargets(side, kingSide);
      const lo = Math.min(k, rook, end.king, end.rook);
      const hi = Math.max(k, rook, end.king, end.rook);
      let clear = true;
      for (let s = lo; s <= hi && clear; s++) if (s !== k && s !== rook && this.b[s] !== 0) clear = false;
      if (!clear || this.inCheck(side)) continue;
      const dir = end.king > k ? 1 : -1;
      let safe = true;
      for (let s = k + dir; end.king !== k && safe; s += dir) {
        if (this.attacked(s, -side)) safe = false;
        if (s === end.king) break;
      }
      if (safe) out.push(encodeMove(k, end.king, 0, kingSide ? FLAG_CASTLE_K : FLAG_CASTLE_Q));
    }
  }

  /** The rook a castling move uses. */
  castleRook(m: number): number {
    return this.castle[rightIndex(this.side, moveFlag(m) === FLAG_CASTLE_K)];
  }

  make(m: number) {
    const from = moveFrom(m);
    const to = moveTo(m);
    const flag = moveFlag(m);
    const promo = movePromo(m);
    const side = this.side;
    const piece = this.b[from];
    let captured = 0;
    this.undo.push(this.castle[0], this.castle[1], this.castle[2], this.castle[3], this.ep, this.half, this.lo, this.hi);
    if (this.ep >= 0) {
      this.lo ^= Z_EP_LO[colOf(this.ep)];
      this.hi ^= Z_EP_HI[colOf(this.ep)];
    }
    this.ep = -1;
    if (flag === FLAG_CASTLE_K || flag === FLAG_CASTLE_Q) {
      const kingSide = flag === FLAG_CASTLE_K;
      const rook = this.castle[rightIndex(side, kingSide)];
      const end = castleTargets(side, kingSide);
      this.lift(from);
      this.lift(rook);
      this.put(end.king, KING * side);
      this.put(end.rook, ROOK * side);
      this.kings[side === 1 ? 0 : 1] = end.king;
      this.dropRight(rightIndex(side, true));
      this.dropRight(rightIndex(side, false));
      this.half += 1;
      this.undo.push(rook);
    } else {
      if (flag === FLAG_EP) {
        const taken = to - (side === 1 ? -8 : 8);
        captured = this.b[taken];
        this.lift(taken);
      } else if (this.b[to]) {
        captured = this.b[to];
        this.lift(to);
      }
      this.lift(from);
      this.put(to, promo ? promo * side : piece);
      if (piece * side === KING) {
        this.kings[side === 1 ? 0 : 1] = to;
        this.dropRight(rightIndex(side, true));
        this.dropRight(rightIndex(side, false));
      }
      for (let i = 0; i < 4; i++) if (this.castle[i] === from || this.castle[i] === to) this.dropRight(i);
      this.half = captured || piece * side === PAWN ? 0 : this.half + 1;
      if (flag === FLAG_DOUBLE) {
        const ep = (from + to) >> 1;
        this.side = -side as 1 | -1;
        if (this.epCapturable(ep)) {
          this.ep = ep;
          this.lo ^= Z_EP_LO[colOf(ep)];
          this.hi ^= Z_EP_HI[colOf(ep)];
        }
        this.side = side;
      }
      this.undo.push(captured);
    }
    this.side = -side as 1 | -1;
    this.lo ^= Z_SIDE_LO;
    this.hi ^= Z_SIDE_HI;
    this.trail.push(this.key());
  }

  unmake(m: number) {
    const from = moveFrom(m);
    const to = moveTo(m);
    const flag = moveFlag(m);
    this.trail.pop();
    this.side = -this.side as 1 | -1;
    const side = this.side;
    const extra = this.undo.pop() as number;
    if (flag === FLAG_CASTLE_K || flag === FLAG_CASTLE_Q) {
      const end = castleTargets(side, flag === FLAG_CASTLE_K);
      this.b[end.king] = 0;
      this.b[end.rook] = 0;
      this.b[extra] = ROOK * side;
      this.b[from] = KING * side;
      this.kings[side === 1 ? 0 : 1] = from;
    } else {
      const moved = this.b[to];
      this.b[from] = movePromo(m) ? PAWN * side : moved;
      this.b[to] = 0;
      if (flag === FLAG_EP) this.b[to - (side === 1 ? -8 : 8)] = extra;
      else this.b[to] = extra;
      if (moved * side === KING) this.kings[side === 1 ? 0 : 1] = from;
    }
    this.hi = this.undo.pop() as number;
    this.lo = this.undo.pop() as number;
    this.half = this.undo.pop() as number;
    this.ep = this.undo.pop() as number;
    for (let i = 3; i >= 0; i--) this.castle[i] = this.undo.pop() as number;
  }

  /** The piece a move takes (0 for none). */
  capturedBy(m: number): number {
    const flag = moveFlag(m);
    if (flag === FLAG_CASTLE_K || flag === FLAG_CASTLE_Q) return 0;
    if (flag === FLAG_EP) return -PAWN * this.side;
    return this.b[moveTo(m)];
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

  /** Times the current position has stood on the board, counting back to the last capture or pawn move. */
  repeats(): number {
    const key = this.trail[this.trail.length - 1];
    let n = 0;
    for (let i = this.trail.length - 1; i >= 0; i -= 2) if (this.trail[i] === key) n++;
    return n;
  }

  /** Neither side can ever mate: kings alone, or with one minor piece, or bishops all on one colour. */
  deadPosition(): boolean {
    let minors = 0;
    let knights = 0;
    let light = 0;
    let dark = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = Math.abs(this.b[sq]);
      if (!p || p === KING) continue;
      if (p === PAWN || p === ROOK || p === QUEEN) return false;
      minors++;
      if (p === KNIGHT) knights++;
      else if ((rowOf(sq) + colOf(sq)) % 2 === 0) light++;
      else dark++;
    }
    if (minors <= 1) return true;
    return knights === 0 && (light === 0 || dark === 0);
  }
}

// ---------------------------------------------------------------- Starting positions

const STANDARD_BACK = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];

/**
 * A back row from a number 0..959: bishops on opposite colours, the king between the rooks. 518 is
 * the usual row (R N B Q K B N R).
 */
export function backRowFromNumber(n: number): number[] {
  const row: number[] = new Array(8).fill(0);
  const free = () => row.map((p, i) => (p === 0 ? i : -1)).filter((i) => i >= 0);
  let k = n;
  row[(k % 4) * 2 + 1] = BISHOP; // a light square of White's back row (b, d, f, h)
  k = Math.floor(k / 4);
  row[(k % 4) * 2] = BISHOP; // a dark square (a, c, e, g)
  k = Math.floor(k / 4);
  row[free()[k % 6]] = QUEEN;
  k = Math.floor(k / 6);
  const KNIGHT_PAIRS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
  const [a, b] = KNIGHT_PAIRS[k];
  const f = free();
  row[f[a]] = KNIGHT;
  row[f[b]] = KNIGHT;
  const rest = free();
  row[rest[0]] = ROOK;
  row[rest[1]] = KING;
  row[rest[2]] = ROOK;
  return row;
}

/** The starting position for a back row (White's, mirrored for Black). */
export function startPosition(back: readonly number[] = STANDARD_BACK): PositionData {
  const board: number[] = new Array(64).fill(0);
  for (let c = 0; c < 8; c++) {
    board[c] = -back[c];
    board[8 + c] = -PAWN;
    board[48 + c] = PAWN;
    board[56 + c] = back[c];
  }
  const king = back.indexOf(KING);
  const rooks = back.map((p, i) => (p === ROOK ? i : -1)).filter((i) => i >= 0);
  const qRook = rooks.find((c) => c < king) as number;
  const kRook = rooks.find((c) => c > king) as number;
  return { board, side: 1, castling: [56 + kRook, 56 + qRook, kRook, qRook], ep: -1, halfmove: 0 };
}

// ---------------------------------------------------------------- Evaluation

export const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 0];

// Piece-square tables from White's side, a8 first (Black reads them mirrored).
// prettier-ignore
const PST: number[][] = [
  [],
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
// prettier-ignore
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
// In the endgame a pawn's worth grows as it nears promotion (by rows advanced).
const PASSED_PUSH = [0, 5, 10, 20, 35, 60, 0, 0];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

const centreDistance = (sq: number) => Math.max(3 - rowOf(sq), rowOf(sq) - 4) + Math.max(3 - colOf(sq), colOf(sq) - 4);
const distance = (a: number, b: number) => Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)));

/** The position's value for the side to move, in centipawns. */
export function evaluate(board: Board): number {
  const b = board.b;
  let mid = 0;
  let phase = 0;
  const material = [0, 0];
  const bishops = [0, 0];
  const pawnsOf = [0, 0];
  let endPawns = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p) continue;
    const white = p > 0;
    const kind = white ? p : -p;
    const idx = white ? sq : sq ^ 56;
    if (kind === KING) continue;
    const v = PIECE_VALUE[kind] + PST[kind][idx];
    phase += PHASE[kind];
    const s = white ? 0 : 1;
    if (kind !== PAWN) material[s] += PIECE_VALUE[kind];
    else {
      pawnsOf[s]++;
      endPawns += white ? PASSED_PUSH[6 - rowOf(sq)] : -PASSED_PUSH[rowOf(sq) - 1];
    }
    if (kind === BISHOP) bishops[s]++;
    mid += white ? v : -v;
  }
  if (phase > 24) phase = 24;
  const wk = board.kings[0];
  const bk = board.kings[1];
  const kingMid = PST[KING][wk] - PST[KING][bk ^ 56];
  const kingEnd = KING_END[wk] - KING_END[bk ^ 56];
  let score = mid + Math.round((kingMid * phase + (kingEnd + endPawns) * (24 - phase)) / 24);
  if (bishops[0] >= 2) score += 30;
  if (bishops[1] >= 2) score -= 30;
  // Mopping up: with a clear lead and few pieces left, drive the lone king to the edge and close in.
  const lead = material[0] + pawnsOf[0] * 100 - material[1] - pawnsOf[1] * 100;
  if (phase <= 8 && Math.abs(lead) >= 300) {
    const strong = lead > 0 ? 1 : -1;
    const weakKing = strong === 1 ? bk : wk;
    const strongKing = strong === 1 ? wk : bk;
    score += strong * (12 * centreDistance(weakKing) + 6 * (14 - distance(weakKing, strongKing) * 2));
  }
  return board.side === 1 ? score : -score;
}

// ---------------------------------------------------------------- Search

export const MATE = 30000;
const INF = 1_000_000;
const TT_BITS = 14;
const TT_SIZE = 1 << TT_BITS;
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
  private killers = new Int32Array(128);
  private history = new Int32Array(64 * 64);
  private lists: number[][] = Array.from({ length: 64 }, () => []);
  private scores: number[][] = Array.from({ length: 64 }, () => []);

  constructor(private board: Board, public budget: number) {}

  private slot(key: number) {
    return key % TT_SIZE;
  }

  private order(moves: number[], scores: number[], ply: number, ttMove: number) {
    const b = this.board.b;
    scores.length = moves.length;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      let s = 0;
      if (m === ttMove) s = 1_000_000;
      else {
        const victim = Math.abs(this.board.capturedBy(m));
        if (victim) s = 100_000 + victim * 16 - Math.abs(b[moveFrom(m)]);
        else if (movePromo(m)) s = 90_000 + movePromo(m);
        else if (m === this.killers[ply * 2]) s = 80_000;
        else if (m === this.killers[ply * 2 + 1]) s = 79_000;
        else s = this.history[moveFrom(m) * 64 + moveTo(m)];
      }
      scores[i] = s;
    }
  }

  /** Move the best-scored remaining move to position i. */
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
    if (ply >= 60) return stand;
    const moves = this.lists[ply];
    moves.length = 0;
    this.board.generate(moves, true);
    const scores = this.scores[ply];
    this.order(moves, scores, ply, 0);
    for (let i = 0; i < moves.length; i++) {
      this.pick(moves, scores, i);
      const m = moves[i];
      // Skip captures that can't lift the score near alpha even if the piece comes free.
      const gain = PIECE_VALUE[Math.abs(this.board.capturedBy(m))] + (movePromo(m) ? PIECE_VALUE[QUEEN] : 0);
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
    if (ply > 0) {
      if (board.half >= 100) return 0;
      // Any repetition inside the search, or of a position from the game, is scored as a draw.
      const key = board.trail[board.trail.length - 1];
      for (let i = board.trail.length - 3, back = 2; i >= 0 && back <= board.half; i -= 2, back += 2) if (board.trail[i] === key) return 0;
    }
    const check = board.inCheck();
    if (check && ply < 40) depth += 1;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    if (this.tick()) return 0;

    const key = board.trail[board.trail.length - 1];
    const slot = this.slot(key);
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
            if (!board.capturedBy(m) && !movePromo(m)) {
              if (this.killers[ply * 2] !== m) {
                this.killers[ply * 2 + 1] = this.killers[ply * 2];
                this.killers[ply * 2] = m;
              }
              this.history[moveFrom(m) * 64 + moveTo(m)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return check ? -MATE + ply : 0;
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
      let firstDone = false;
      const scored: Array<[number, number]> = [];
      let alpha = -INF;
      for (const m of order) {
        board.make(m);
        const v = -this.negamax(depth - 1, -INF, -alpha, 1);
        board.unmake(m);
        if (this.aborted) break;
        firstDone = true;
        scored.push([m, v]);
        if (v > iterScore) {
          iterScore = v;
          iterBest = m;
        }
        if (v > alpha) alpha = v;
      }
      if (this.aborted) {
        // Part of a deeper search still counts when it found a move better than the last answer.
        if (firstDone && iterBest && iterScore > bestScore) {
          bestMove = iterBest;
          bestScore = iterScore;
        }
        break;
      }
      bestMove = iterBest;
      bestScore = iterScore;
      reached = depth;
      // Best first next time; the rest keep their order.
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

/**
 * A quick look at each move: the position after it, with the captures that follow played out
 * (from the mover's side, in centipawns). The weaker levels pick among the moves that look nearly
 * as good as the best.
 */
export function shallowScores(board: Board, moves: readonly number[], nodesEach = 300): number[] {
  const searcher = new Searcher(board, nodesEach);
  return moves.map((m) => {
    board.make(m);
    searcher.nodes = 0;
    searcher.aborted = false;
    const deep = -searcher.quiesce(-INF, INF, 1);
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

/** A position from Forsyth-Edwards notation (standard castling letters, or file letters for any back row). */
export function fromFen(fen: string): PositionData {
  const [placement, side, castling, ep, half] = fen.split(' ');
  const board: number[] = new Array(64).fill(0);
  let sq = 0;
  for (const ch of placement) {
    if (ch === '/') continue;
    if (/\d/.test(ch)) {
      sq += Number(ch);
      continue;
    }
    const kind = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1;
    board[sq++] = ch === ch.toLowerCase() ? -kind : kind;
  }
  const rights = [-1, -1, -1, -1];
  const kingCol = (s: number) => board.findIndex((p, i) => p === KING * s && rowOf(i) === (s === 1 ? 7 : 0)) & 7;
  for (const ch of castling === '-' ? '' : castling) {
    const s = ch === ch.toUpperCase() ? 1 : -1;
    const back = s === 1 ? 56 : 0;
    const k = kingCol(s);
    const lower = ch.toLowerCase();
    let col = -1;
    if (lower === 'k') for (let c = 7; c > k; c--) if (board[back + c] === ROOK * s) { col = c; break; }
    if (lower === 'q') for (let c = 0; c < k; c++) if (board[back + c] === ROOK * s) { col = c; break; }
    if (lower >= 'a' && lower <= 'h') col = lower.charCodeAt(0) - 97;
    if (col < 0) continue;
    rights[rightIndex(s, col > k)] = back + col;
  }
  const epSq = ep && ep !== '-' ? (8 - Number(ep[1])) * 8 + (ep.charCodeAt(0) - 97) : -1;
  return { board, side: side === 'b' ? -1 : 1, castling: rights, ep: epSq, halfmove: Number(half ?? 0) || 0 };
}
