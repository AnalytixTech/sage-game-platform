/**
 * The tile set: 42 faces of our own design. Three numbered suits of nine (pebbles, reeds and
 * stars), four arrows, three gems, and two groups of four (blossoms and moons) whose tiles all
 * match each other. Numbered suits, arrows and gems come four of a kind; each group tile is unique.
 */

export type MahjongSuit = 'pebbles' | 'reeds' | 'stars' | 'arrows' | 'gems' | 'blossoms' | 'moons';

export interface MahjongFace {
  suit: MahjongSuit;
  /** 1..9 for the numbered suits, 1..4 for arrows (north, east, south, west), 1..3 for gems, 1..4 for blossoms and moons. */
  rank: number;
}

export const MAHJONG_FACE_COUNT = 42;
const BLOSSOM_START = 34;
const MOON_START = 38;

export function mahjongFace(face: number): MahjongFace {
  if (face < 9) return { suit: 'pebbles', rank: face + 1 };
  if (face < 18) return { suit: 'reeds', rank: face - 8 };
  if (face < 27) return { suit: 'stars', rank: face - 17 };
  if (face < 31) return { suit: 'arrows', rank: face - 26 };
  if (face < 34) return { suit: 'gems', rank: face - 30 };
  if (face < 38) return { suit: 'blossoms', rank: face - 33 };
  return { suit: 'moons', rank: face - 37 };
}

/** Faces with the same key match: the face itself, or its group for blossoms and moons. */
export function mahjongMatchKey(face: number): number {
  if (face >= MOON_START) return MOON_START;
  if (face >= BLOSSOM_START) return BLOSSOM_START;
  return face;
}

export const mahjongFacesMatch = (a: number, b: number) => a >= 0 && b >= 0 && mahjongMatchKey(a) === mahjongMatchKey(b);

/**
 * All 72 pairs of a full set: two pairs of each of the 34 ordinary faces, and two pairs from each
 * group (blossom with blossom, moon with moon).
 */
export function mahjongAllPairs(): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  for (let f = 0; f < BLOSSOM_START; f++) pairs.push([f, f], [f, f]);
  pairs.push([BLOSSOM_START, BLOSSOM_START + 1], [BLOSSOM_START + 2, BLOSSOM_START + 3]);
  pairs.push([MOON_START, MOON_START + 1], [MOON_START + 2, MOON_START + 3]);
  return pairs;
}
