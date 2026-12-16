/**
 * Tangram geometry. The seven pieces in units where the small triangle's legs are 1: two large
 * triangles, one medium triangle, a square, a parallelogram and two small triangles (total area 8).
 * A piece is placed by its kind, a turn of 0–7 eighths of a full turn, a flip (mirror before
 * turning) and the board point its first corner sits on. Board coordinates are exact pairs
 * [a, b] = a / 2 + b × √2 / 4, turned into numbers only to draw and to test coverage.
 */
export type TangramLevel = 'easy' | 'medium' | 'hard';
export type TangramKind = 'large' | 'medium' | 'square' | 'parallelogram' | 'small';
export type TangramCoord = readonly [number, number];
export type TangramPoint = readonly [number, number];

/** The seven pieces, in the order every state keeps them. */
export const TANGRAM_KINDS: readonly TangramKind[] = ['large', 'large', 'medium', 'square', 'parallelogram', 'small', 'small'];

/** Each kind's corners before turning, with its first corner at the origin (y points down). */
export const TANGRAM_SHAPES: Record<TangramKind, readonly (readonly [number, number])[]> = {
  large: [[0, 0], [2, 0], [0, 2]],
  medium: [[0, 0], [2, 0], [1, 1]],
  square: [[0, 0], [1, 0], [1, 1], [0, 1]],
  parallelogram: [[0, 0], [1, 0], [2, 1], [1, 1]],
  small: [[0, 0], [1, 0], [0, 1]],
};

export const TANGRAM_AREAS: Record<TangramKind, number> = { large: 2, medium: 1, square: 1, parallelogram: 1, small: 0.5 };

const ROOT_QUARTER = Math.SQRT2 / 4;

/** A coordinate pair as a number. */
export const tangramValue = (c: TangramCoord) => c[0] / 2 + c[1] * ROOT_QUARTER;

/** A corner's offset from the piece's first corner, as exact x and y pairs. */
export function tangramOffset(kind: TangramKind, rot: number, flip: boolean, corner: number): [TangramCoord, TangramCoord] {
  let [u, v] = TANGRAM_SHAPES[kind][corner];
  if (flip) u = -u;
  for (let i = 0; i < Math.floor(rot / 2); i++) [u, v] = [-v, u];
  // Even turns stay on the square grid; odd turns add an eighth turn: (u, v) → ((u − v), (u + v)) × √2/2.
  if (rot % 2 === 0) return [[2 * u, 0], [2 * v, 0]];
  return [[0, 2 * (u - v)], [0, 2 * (u + v)]];
}

/** The piece's corners as exact pairs. */
export function tangramCorners(kind: TangramKind, rot: number, flip: boolean, x: TangramCoord, y: TangramCoord): [TangramCoord, TangramCoord][] {
  return TANGRAM_SHAPES[kind].map((_, i) => {
    const [dx, dy] = tangramOffset(kind, rot, flip, i);
    return [[x[0] + dx[0], x[1] + dx[1]], [y[0] + dy[0], y[1] + dy[1]]];
  });
}

/** The piece's corners as numbers, for drawing and coverage. */
export function tangramPolygon(kind: TangramKind, rot: number, flip: boolean, x: TangramCoord, y: TangramCoord): TangramPoint[] {
  return tangramCorners(kind, rot, flip, x, y).map(([cx, cy]) => [tangramValue(cx), tangramValue(cy)] as const);
}

/** Whether a point lies inside a polygon (points exactly on an edge may go either way). */
export function tangramInside(px: number, py: number, poly: readonly TangramPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The centre (mean of the corners) of a polygon. */
export function tangramCentre(poly: readonly TangramPoint[]): TangramPoint {
  const n = poly.length;
  return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
}

const key = (p: TangramPoint) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;

/** True when two polygons have the same corners (in any order). */
export function tangramSameShape(a: readonly TangramPoint[], b: readonly TangramPoint[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a.map(key));
  return b.every((p) => set.has(key(p)));
}

/**
 * The outline of a set of pieces that meet edge to edge without overlapping: the edges (split
 * where another corner touches them) that belong to just one piece, joined into closed loops.
 * Draw with the even-odd rule.
 */
export function tangramOutline(polys: readonly (readonly TangramPoint[])[]): TangramPoint[][] {
  const corners = polys.flat();
  const onSegment = (p: TangramPoint, a: TangramPoint, b: TangramPoint) => {
    const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(cross) > 1e-9) return false;
    const dot = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
    const len = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    return dot > 1e-9 && dot < len - 1e-9;
  };
  const pieces: [TangramPoint, TangramPoint][] = [];
  for (const poly of polys) {
    // Every piece runs the same way round, so a shared edge appears once in each direction.
    const area = poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0);
    const ring = area < 0 ? poly.slice().reverse() : poly.slice();
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const cuts = corners.filter((p) => onSegment(p, a, b));
      cuts.sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]));
      const stops = [a, ...cuts, b];
      for (let k = 0; k + 1 < stops.length; k++) if (key(stops[k]) !== key(stops[k + 1])) pieces.push([stops[k], stops[k + 1]]);
    });
  }
  const count = new Map<string, number>();
  for (const [a, b] of pieces) count.set(`${key(b)}>${key(a)}`, (count.get(`${key(b)}>${key(a)}`) ?? 0) + 1);
  const edges = pieces.filter(([a, b]) => !count.get(`${key(a)}>${key(b)}`));
  const used = new Array<boolean>(edges.length).fill(false);
  const loops: TangramPoint[][] = [];
  for (let start = 0; start < edges.length; start++) {
    if (used[start]) continue;
    const loop: TangramPoint[] = [];
    let at = start;
    while (!used[at]) {
      used[at] = true;
      loop.push(edges[at][0]);
      const end = key(edges[at][1]);
      const next = edges.findIndex((e, i) => !used[i] && key(e[0]) === end);
      if (next < 0) break;
      at = next;
    }
    // Drop corners where the outline runs straight on.
    const simple = loop.filter((p, i) => {
      const a = loop[(i + loop.length - 1) % loop.length];
      const b = loop[(i + 1) % loop.length];
      return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9;
    });
    loops.push(simple);
  }
  return loops;
}
