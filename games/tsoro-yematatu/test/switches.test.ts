import { describe, expect, it } from 'vitest';
import { TsoroCell, tsoroMoves, tsoroYematatuRules as rules } from '@sagegames/game-tsoro-yematatu';

const at = (board: string): TsoroCell[] => board.split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as TsoroCell[];

describe('tsoro yematatu: rule switches', () => {
  it('with jumping off, pieces only step to the next point', () => {
    const all = tsoroMoves(at('.xo.xxo'), [3, 3], 1).map((m) => m.join('-')).sort();
    const steps = tsoroMoves(at('.xo.xxo'), [3, 3], 1, false).map((m) => m.join('-')).sort();
    expect(steps.length).toBeLessThan(all.length);
    expect(steps.every((m) => all.includes(m))).toBe(true);
  });

  it('keeps the switch for the game', () => {
    expect(rules.init('s', rules.parseConfig({ jumping: false })).jumping).toBe(false);
  });
});
