import { describe, expect, it } from 'vitest';
import { Board, fromFen, perft, searchBest, xiangqiStart } from '@sagegames/game-xiangqi';

describe('xiangqi engine: move generator', () => {
  it('counts the known move trees from the start', () => {
    const b = new Board(xiangqiStart());
    expect([1, 2, 3].map((d) => perft(b, d))).toEqual([44, 1920, 79666]);
    expect(perft(b, 4)).toBe(3290240);
  });
});
