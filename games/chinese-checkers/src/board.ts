/**
 * The Chinese Checkers star: 121 points on a triangular grid, a hexagon of 61 points with a
 * triangle of 10 on each of its six sides.
 *
 * Points use axial coordinates (q, r) with s = -q - r; the star is every point where all three
 * coordinates are at least -4, or all three are at most 4. They are numbered row by row from the
 * top (r = -8) and left to right, so turning the board half way round maps point i to 120 - i.
 * Your home is the bottom triangle (r >= 5) and your goal the top one (r <= -5); the other side
 * starts at the top and heads down.
 */

export const CC_POINT_COUNT = 121;
/** The six directions on the grid, as (dq, dr). */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

const onStar = (q: number, r: number) => {
  const s = -q - r;
  return (q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4);
};

/** Each point's (q, r). */
export const CC_COORDS: ReadonlyArray<readonly [number, number]> = (() => {
  const out: Array<[number, number]> = [];
  for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) if (onStar(q, r)) out.push([q, r]);
  return out;
})();

const INDEX = new Map<string, number>(CC_COORDS.map(([q, r], i) => [`${q},${r}`, i]));
/** The point at (q, r), or -1 off the board. */
export const ccPointAt = (q: number, r: number) => INDEX.get(`${q},${r}`) ?? -1;

/** RAYS[p][d]: the points from p outwards in direction d, until the edge of the board. */
export const CC_RAYS: ReadonlyArray<ReadonlyArray<readonly number[]>> = CC_COORDS.map(([q, r]) =>
  DIRS.map(([dq, dr]) => {
    const ray: number[] = [];
    for (let k = 1; ; k++) {
      const p = ccPointAt(q + dq * k, r + dr * k);
      if (p < 0) break;
      ray.push(p);
    }
    return ray;
  })
);

/** Each point's neighbours along the lines. */
export const CC_NEIGHBOURS: ReadonlyArray<readonly number[]> = CC_RAYS.map((rays) => rays.filter((ray) => ray.length > 0).map((ray) => ray[0]));

/** Which triangle a point is in: 1 the bottom one (your home), -1 the top one (your goal), 2 one of the four side triangles, 0 the middle hexagon. */
export const CC_ZONE: readonly number[] = CC_COORDS.map(([q, r]) => {
  const s = -q - r;
  if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= 4) return 0;
  return r >= 5 ? 1 : r <= -5 ? -1 : 2;
});

/** Home triangles: side 1 starts at the bottom, side -1 at the top. */
export const CC_HOME: Record<1 | -1, readonly number[]> = {
  1: CC_ZONE.flatMap((z, p) => (z === 1 ? [p] : [])),
  '-1': CC_ZONE.flatMap((z, p) => (z === -1 ? [p] : [])),
} as Record<1 | -1, readonly number[]>;

/** A side's goal is the other side's home. */
export const ccGoal = (side: 1 | -1) => CC_HOME[-side as 1 | -1];
/** Is point p in side's goal triangle? */
export const ccInGoal = (side: 1 | -1, p: number) => CC_ZONE[p] === -side;

/**
 * Steps from p to the far tip of side's goal triangle (its distance along the grid). Inside the
 * triangle this is just the rows still to go; the ten goal points are the ten nearest the tip,
 * so the sum over a side's pieces is lowest (20) exactly when its goal is full.
 */
export const CC_DIST: Record<1 | -1, readonly number[]> = (() => {
  const to = (tq: number, tr: number) => CC_COORDS.map(([q, r]) => Math.max(Math.abs(q - tq), Math.abs(r - tr), Math.abs(-q - r - (-tq - tr))));
  return { 1: to(4, -8), '-1': to(-4, 8) } as Record<1 | -1, readonly number[]>;
})();

/** The least total distance a side can have: all ten in the goal. */
export const CC_DIST_HOME = 20;

/** A move for one piece: its destination and the points it passes (from first, to last). */
export interface CcMove {
  from: number;
  to: number;
  path: number[];
  jump: boolean;
}

/**
 * Where the piece on `from` can go: a step to an empty neighbour, or a chain of jumps, each over
 * one piece (of either side) to the empty point straight beyond. With long jumps, a jump may also
 * cross empty points to reach the piece it jumps over, as long as it lands just as far beyond it
 * with every point between empty. A move may not end in one of the four side triangles (jumps
 * may pass through them), and a piece already in its goal may not leave it.
 */
export function ccPieceMoves(cells: ArrayLike<number>, from: number, longJumps: boolean): CcMove[] {
  const side = cells[from] as 1 | -1;
  const settled = ccInGoal(side, from);
  const ends = (p: number) => CC_ZONE[p] !== 2 && (!settled || ccInGoal(side, p));
  const out: CcMove[] = [];
  for (const n of CC_NEIGHBOURS[from]) if (cells[n] === 0 && ends(n)) out.push({ from, to: n, path: [from, n], jump: false });
  // Jumps: a search from `from`, with the moving piece lifted off its point.
  const parent = new Int16Array(CC_POINT_COUNT).fill(-1);
  parent[from] = from;
  const queue = [from];
  const empty = (p: number) => p === from || cells[p] === 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    for (const ray of CC_RAYS[at]) {
      // The first piece along the ray (only the next point without long jumps).
      let k = 0;
      while (k < ray.length && empty(ray[k])) k++;
      if (k >= ray.length || (k > 0 && !longJumps)) continue;
      const land = 2 * k + 1;
      if (land >= ray.length) continue;
      let clear = true;
      for (let j = k + 1; j <= land; j++)
        if (!empty(ray[j])) {
          clear = false;
          break;
        }
      const dest = ray[land];
      if (!clear || parent[dest] >= 0) continue;
      parent[dest] = at;
      queue.push(dest);
    }
  }
  for (let i = 1; i < queue.length; i++) {
    const to = queue[i];
    // A chain that comes back next to the start is just a step.
    if (!ends(to) || (cells[to] === 0 && CC_NEIGHBOURS[from].includes(to))) continue;
    const path = [to];
    for (let p = to; p !== from; p = parent[p]) path.push(parent[p]);
    out.push({ from, to, path: path.reverse(), jump: true });
  }
  return out;
}

/** Every move for side `side`. */
export function ccMoves(cells: ArrayLike<number>, side: 1 | -1, longJumps: boolean): CcMove[] {
  const out: CcMove[] = [];
  for (let p = 0; p < CC_POINT_COUNT; p++) if (cells[p] === side) for (const m of ccPieceMoves(cells, p, longJumps)) out.push(m);
  return out;
}

/** Has side won: its goal triangle full, with at least one of its own pieces there? */
export function ccHasWon(cells: ArrayLike<number>, side: 1 | -1): boolean {
  let own = 0;
  for (const p of ccGoal(side)) {
    if (cells[p] === 0) return false;
    if (cells[p] === side) own++;
  }
  return own > 0;
}

/** A side's pieces inside its goal. */
export const ccInGoalCount = (cells: ArrayLike<number>, side: 1 | -1) => ccGoal(side).filter((p) => cells[p] === side).length;

/** A side's total distance to its goal. */
export function ccTotalDist(cells: ArrayLike<number>, side: 1 | -1): number {
  let d = 0;
  const dist = CC_DIST[side];
  for (let p = 0; p < CC_POINT_COUNT; p++) if (cells[p] === side) d += dist[p];
  return d;
}
