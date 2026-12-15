import { describe, expect, it } from 'vitest';
import { LUDO_HOME, ludoRules as rules, LudoState } from '@sagegames/game-ludo';
import { defaultLabels, ludoEvents, ludoFrames, ludoGuide, ludoMovable, ludoPlayerName, ludoStatus, ludoText, ludoTokenName } from '@sagegames/react-headless';

const roll = (s: LudoState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const move = (s: LudoState, token: number) => rules.reduce(s, { type: 'MOVE', payload: { token } }, 0);
const text = ludoText(defaultLabels);

/** Roll until you have a token to move. */
function untilMove(s: LudoState): LudoState {
  let out = s;
  for (let i = 0; i < 60 && out.phase !== 'move'; i++) out = roll(out);
  return out;
}

describe('ludo headless', () => {
  it('reports dice, tokens sent back, tokens home and the end', () => {
    const s = rules.init('ev', rules.parseConfig({}));
    expect(ludoEvents(s, s)).toEqual([]);
    const rolled = roll(s);
    expect(ludoEvents(s, rolled)[0]).toEqual({ kind: 'diceRolled', dice: [rolled.die] });
    const next = { ...s, captured: [1, 1] as [number, number], tokens: [[LUDO_HOME, -1, -1, -1], [-1, -1, -1, -1]] };
    expect(ludoEvents(s, next)).toEqual([{ kind: 'piecesCaptured', pieces: 1 }, { kind: 'piecesLost', pieces: 1 }, { kind: 'scored', points: 1 }]);
    expect(ludoEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('says what to do: roll, then pick a token', () => {
    const s = rules.init('st', rules.parseConfig({}));
    expect(ludoStatus(s, defaultLabels)).toBe(text.rollPrompt);
    const m = untilMove(s);
    expect(ludoStatus(m, defaultLabels)).toBe(text.pick.replace('{n}', String(m.die)));
    expect(ludoMovable(m).size).toBeGreaterThan(0);
    expect(ludoMovable(s).size).toBe(0);
    expect(ludoStatus({ ...m, turn: 1, die: 4 }, defaultLabels)).toBe('Computer rolled 4');
    expect(ludoStatus({ ...m, over: true }, defaultLabels)).toBeNull();
  });

  it('names players and tokens', () => {
    const s = rules.init('n', rules.parseConfig({ opponents: 3 }));
    expect(ludoPlayerName(s, 0, defaultLabels)).toBe('You');
    expect(ludoPlayerName(s, 2, defaultLabels)).toBe('Computer 2');
    expect(ludoTokenName(s, 0, 1, -1, defaultLabels)).toBe('Blue token 2, in the yard');
    expect(ludoTokenName(s, 1, 0, 14, defaultLabels)).toBe('Red token 1, 14 squares along');
    expect(ludoTokenName(s, 0, 0, LUDO_HOME, defaultLabels)).toBe('Blue token 1, home');
  });

  it('plays every roll back step by step, ending on the real state', () => {
    let s = untilMove(rules.init('fr', rules.parseConfig({ opponents: 3, level: 'hard' })));
    let checked = 0;
    for (let k = 0; k < 40 && !s.over; k++) {
      const before = s;
      s = s.phase === 'roll' ? roll(s) : move(s, [...ludoMovable(s)][0]);
      if (s.plies === before.plies) continue;
      const frames = ludoFrames(before, s);
      expect(frames).not.toBeNull();
      expect(frames!.at(-1)!.state).toBe(s);
      expect(frames!.slice(0, -1).every((f) => !f.state.over)).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
    // Nothing to replay when no roll was resolved.
    const a = rules.init('x', rules.parseConfig({}));
    expect(ludoFrames(a, a)).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(ludoGuide.switches!).sort()).toEqual(keys.sort());
    expect(ludoGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
