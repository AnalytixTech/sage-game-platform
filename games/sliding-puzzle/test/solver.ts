import { slidingDistance, slidingSolved } from '@sagegames/game-sliding-puzzle';

/** Binary heap keyed by number (test helper). */
class Heap<T> {
  private items: Array<{ k: number; v: T }> = [];
  get size() {
    return this.items.length;
  }
  push(k: number, v: T) {
    const a = this.items;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].k <= a[i].k) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): T {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].k < a[m].k) m = l;
        if (r < a.length && a[r].k < a[m].k) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.v;
  }
}

/**
 * Weighted A* over gap moves (test helper): returns the cells to tap, one tile at a time, or null
 * after `budget` expansions. Weight 1 gives the shortest solution.
 */
export function solveSliding(start: readonly number[], size: number, weight: number, budget = 400000): number[] | null {
  const key = (t: readonly number[]) => t.join(',');
  const seen = new Map<string, { parent: string | null; cell: number }>();
  const heap = new Heap<{ tiles: number[]; g: number }>();
  seen.set(key(start), { parent: null, cell: -1 });
  heap.push(weight * slidingDistance(start, size), { tiles: start.slice(), g: 0 });
  let expanded = 0;
  while (heap.size) {
    const { tiles, g } = heap.pop();
    const k = key(tiles);
    if (slidingSolved(tiles)) {
      const path: number[] = [];
      for (let at: string | null = k; at; ) {
        const node: { parent: string | null; cell: number } = seen.get(at)!;
        if (node.parent) path.push(node.cell);
        at = node.parent;
      }
      return path.reverse();
    }
    if (++expanded > budget) return null;
    const gap = tiles.indexOf(0);
    const r = Math.floor(gap / size);
    const c = gap % size;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
      const cell = nr * size + nc;
      const next = tiles.slice();
      next[gap] = next[cell];
      next[cell] = 0;
      const nk = key(next);
      if (seen.has(nk)) continue;
      seen.set(nk, { parent: k, cell });
      heap.push(g + 1 + weight * slidingDistance(next, size), { tiles: next, g: g + 1 });
    }
  }
  return null;
}
