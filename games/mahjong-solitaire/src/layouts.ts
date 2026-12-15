/**
 * Our own stacked layouts, two for each level. Positions are in half-tile units: a tile at (x, y)
 * covers x..x+2 across and y..y+2 down, so a tile can sit half a tile over from its neighbours.
 * z is the layer, 0 at the bottom.
 */

export interface MahjongSlot {
  x: number;
  y: number;
  z: number;
}

export interface MahjongLayout {
  id: string;
  name: string;
  level: 'easy' | 'medium' | 'hard';
  slots: MahjongSlot[];
}

/** A block of whole tiles: `cols` × `rows` tiles from tile (tx, ty), on layer z; tx and ty may be halves. */
function block(z: number, tx: number, ty: number, cols: number, rows: number): MahjongSlot[] {
  const out: MahjongSlot[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push({ x: Math.round(2 * (tx + i)), y: Math.round(2 * (ty + j)), z });
  return out;
}

function layout(id: string, name: string, level: MahjongLayout['level'], parts: MahjongSlot[][]): MahjongLayout {
  const slots = parts.flat().sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  return { id, name, level, slots };
}

export const MAHJONG_LAYOUTS: readonly MahjongLayout[] = [
  // 48 tiles: a low terrace with a small mound in the middle.
  layout('garden', 'Garden', 'easy', [block(0, 0, 0, 8, 4), block(1, 1, 1, 6, 2), block(2, 3, 1, 2, 2)]),
  // 52 tiles: the second layer sits half a tile over, like stepping stones.
  layout('steps', 'Stepping Stones', 'easy', [block(0, 0, 0, 6, 5), block(1, 0.5, 0.5, 5, 4), block(2, 2, 2, 2, 1)]),
  // 84 tiles: a long four-layer ridge.
  layout('ridge', 'Ridge', 'medium', [block(0, 0, 0, 10, 5), block(1, 1, 1, 8, 3), block(2, 3, 1, 4, 2), block(3, 4, 1, 2, 1)]),
  // 88 tiles: two hills with a valley between them.
  layout('twin-hills', 'Twin Hills', 'medium', [
    block(0, 0, 0, 5, 6),
    block(0, 6, 0, 5, 6),
    block(1, 1, 1, 3, 4),
    block(1, 7, 1, 3, 4),
    block(2, 2, 2, 1, 2),
    block(2, 8, 2, 1, 2),
  ]),
  // 144 tiles: a broad, four-storey keep.
  layout('fortress', 'Fortress', 'hard', [block(0, 0, 0, 12, 6), block(1, 1, 1, 10, 4), block(2, 3, 1, 6, 4), block(3, 4, 2, 4, 2)]),
  // 144 tiles: a tall lantern with a handle on each side and a cap of two tiles.
  layout('lantern', 'Lantern', 'hard', [
    block(0, 1, 0, 10, 7),
    block(0, 0, 2, 1, 3),
    block(0, 11, 2, 1, 3),
    block(1, 2, 1, 8, 5),
    block(2, 3, 2, 6, 3),
    block(3, 4, 2, 4, 2),
    block(4, 5, 2.5, 2, 1),
  ]),
];

export const mahjongLayoutsFor = (level: MahjongLayout['level']) => MAHJONG_LAYOUTS.filter((l) => l.level === level);

export function mahjongLayoutById(id: string): MahjongLayout | undefined {
  return MAHJONG_LAYOUTS.find((l) => l.id === id);
}

/** Which slots touch which: covering from above, and the neighbours on each side in the same layer. */
export interface MahjongLinks {
  above: number[][];
  below: number[][];
  left: number[][];
  right: number[][];
}

const linkCache = new Map<string, MahjongLinks>();

export function mahjongLinks(layoutId: string, slots: readonly MahjongSlot[]): MahjongLinks {
  const cached = linkCache.get(layoutId);
  if (cached && cached.above.length === slots.length) return cached;
  const n = slots.length;
  const links: MahjongLinks = { above: [], below: [], left: [], right: [] };
  for (let i = 0; i < n; i++) {
    links.above.push([]);
    links.below.push([]);
    links.left.push([]);
    links.right.push([]);
  }
  for (let i = 0; i < n; i++) {
    const a = slots[i];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const b = slots[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dy) >= 2) continue;
      if (b.z === a.z + 1 && Math.abs(dx) < 2) links.above[i].push(j);
      if (b.z === a.z - 1 && Math.abs(dx) < 2) links.below[i].push(j);
      if (b.z === a.z && dx === -2) links.left[i].push(j);
      if (b.z === a.z && dx === 2) links.right[i].push(j);
    }
  }
  linkCache.set(layoutId, links);
  return links;
}
