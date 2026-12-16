import { describe, expect, it } from 'vitest';
import { MoraCell, moraMoves, moraSwitches, morabarabaRules as rules, moraTargets } from '@sagegames/game-morabaraba';

const at = (board: string): MoraCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as MoraCell[];
const keys = (paths: number[][]) => paths.map((p) => p.join('-')).sort();

describe('morabaraba: rule switches', () => {
  it('with mills not safe, a piece in a mill can be shot', () => {
    const b = at('xx...... ooo..... ......o.');
    expect(moraTargets(b, 1)).toEqual([22]);
    expect(moraTargets(b, 1, false).sort((a, c) => a - c)).toEqual([8, 9, 10, 22]);
    expect(keys(moraMoves(b, [2, 4], 1, { millsSafe: false }))).toContain('2-8');
  });

  it('with flying off, three pieces still step along the lines', () => {
    const b = at('x.....xx o....... .....ooo');
    const steps = moraMoves(b, [12, 12], 1, { flying: false });
    expect(keys(steps)).not.toContain('0-20');
    expect(steps.length).toBeLessThan(moraMoves(b, [12, 12], 1).length);
  });

  it('keeps the switches for the game and reads missing ones as on', () => {
    const s = rules.init('s', rules.parseConfig({ flying: false, millsSafe: false }));
    expect(moraSwitches(s)).toEqual({ flying: false, millsSafe: false });
    expect(moraSwitches({ flying: undefined as unknown as boolean })).toEqual({ flying: true, millsSafe: true });
  });
});
