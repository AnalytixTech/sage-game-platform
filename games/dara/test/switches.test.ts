import { describe, expect, it } from 'vitest';
import { DaraCell, daraMoves, daraRules as rules, daraSwitches } from '@sagegames/game-dara';

const at = (board: string): DaraCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as DaraCell[];
const sorted = (paths: number[][]) => paths.map((p) => p.join('-')).sort();

describe('dara: rule switches', () => {
  it('with rows while placing on, a placement may make three', () => {
    const b = at('xx.... ...... ...... ...... ......');
    expect(daraMoves(b, [2, 0], 1).map((m) => m[0])).not.toContain(2);
    expect(daraMoves(b, [2, 0], 1, { placeRows: true }).map((m) => m[0])).toContain(2);
  });

  it('with rows of four off, no move makes four in a line', () => {
    const b = at(`
      xxx.x.
      ......
      ......
      ......
      o....o`);
    expect(sorted(daraMoves(b, [12, 12], 1))).toContain('4-3');
    expect(sorted(daraMoves(b, [12, 12], 1, { rowsOfFour: false }))).not.toContain('4-3');
    const placing = at('xxx... ...... ...... ...... ......');
    expect(daraMoves(placing, [3, 0], 1, { placeRows: true, rowsOfFour: false }).map((m) => m[0])).not.toContain(3);
  });

  it('keeps the switches for the game: rows while placing off and rows of four on when missing', () => {
    expect(daraSwitches(rules.init('s', rules.parseConfig({ placeRows: true, rowsOfFour: false })))).toEqual({ placeRows: true, rowsOfFour: false });
    expect(daraSwitches({ placeRows: undefined as unknown as boolean })).toEqual({ placeRows: false, rowsOfFour: true });
  });
});
