import { describe, expect, it } from 'vitest';
import {
  applyLudoMove,
  chooseLudoMove,
  LUDO_HOME,
  LUDO_HOME_CELLS,
  LUDO_SAFE,
  LUDO_TRACK_CELLS,
  LUDO_YARD,
  ludoCaptures,
  ludoCellOf,
  ludoMoves,
  ludoPlayerMoves,
  ludoRules as rules,
  ludoSquare,
  LudoLevel,
  LudoState,
} from '@sagegames/game-ludo';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const roll = (s: LudoState) => rules.reduce(s, { type: 'ROLL', payload: {} }, 0);
const move = (s: LudoState, token: number) => rules.reduce(s, { type: 'MOVE', payload: { token } }, 0);
const base = (cfg: Record<string, unknown> = {}) => rules.init('base', rules.parseConfig(cfg));
/** A position with given tokens and you to pick a token for `die`. */
const at = (tokens: number[][], die: number, cfg: Record<string, unknown> = {}): LudoState => ({ ...base({ opponents: tokens.length - 1, ...cfg }), tokens, die, phase: 'move' });

/** Play a whole game: you pick with `mine`, the computers play at `level`. */
function playGame(seed: string, cfg: Record<string, unknown>, mine: (s: LudoState) => number) {
  let s = rules.init(seed, rules.parseConfig(cfg));
  let worst = 0;
  for (let i = 0; i < 3000 && !s.over; i++) {
    const t0 = performance.now();
    s = s.phase === 'roll' ? roll(s) : move(s, mine(s));
    worst = Math.max(worst, performance.now() - t0);
  }
  return { s, worst };
}

describe('ludo: setup', () => {
  it('reads the options and rejects bad ones', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', opponents: 1, sixToLeave: true, sixAgain: true, safeSquares: true, exactFinish: true, captureBonus: true });
    expect(() => rules.parseConfig({ opponents: 4 })).toThrow();
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ safeSquares: 'no' })).toThrow();
  });

  it('seats one computer opposite you, and up to three round the board', () => {
    expect(base({ opponents: 1 }).colours).toEqual([0, 2]);
    expect(base({ opponents: 3 }).colours).toEqual([0, 1, 2, 3]);
    const s = base({ opponents: 3 });
    expect(s.tokens).toEqual([[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]]);
  });

  it('has a 52-square track, four home columns and eight safe squares', () => {
    expect(LUDO_TRACK_CELLS).toHaveLength(52);
    expect(new Set(LUDO_TRACK_CELLS.map(([r, c]) => `${r},${c}`)).size).toBe(52);
    // Neighbouring squares touch (across the corners of the cross, diagonally).
    LUDO_TRACK_CELLS.forEach(([r, c], i) => {
      const [r2, c2] = LUDO_TRACK_CELLS[(i + 1) % 52];
      expect(Math.max(Math.abs(r - r2), Math.abs(c - c2))).toBe(1);
    });
    expect(LUDO_SAFE.size).toBe(8);
    // Each colour's last track square sits next to its first home square.
    for (let colour = 0; colour < 4; colour++) {
      const [r, c] = LUDO_TRACK_CELLS[ludoSquare(colour, 50)];
      const [hr, hc] = LUDO_HOME_CELLS[colour][0];
      expect(Math.abs(r - hr) + Math.abs(c - hc)).toBe(1);
    }
    expect(ludoCellOf(0, 0, LUDO_YARD)).toEqual([11, 2]);
  });

  it('parses actions', () => {
    expect(rules.parseAction('ROLL', undefined)).toEqual({ type: 'ROLL', payload: {} });
    expect(rules.parseAction('MOVE', { token: 3 })).toEqual({ type: 'MOVE', payload: { token: 3 } });
    expect(rules.parseAction('MOVE', { token: 4 })).toBeNull();
    expect(rules.parseAction('MOVE', {})).toBeNull();
    expect(rules.parseAction('JUMP', {})).toBeNull();
  });
});

describe('ludo: moves', () => {
  it('needs a six to leave the yard', () => {
    const s = at([[-1, -1, 10, LUDO_HOME], [-1, -1, -1, -1]], 3);
    expect(ludoMoves(s, 0, 3).map((m) => m.token)).toEqual([2]);
    expect(ludoMoves(s, 0, 6).map((m) => [m.token, m.to])).toEqual([[0, 0], [1, 0], [2, 16]]);
  });

  it('needs an exact roll to reach the centre', () => {
    const s = at([[53, -1, -1, -1], [-1, -1, -1, -1]], 4);
    expect(ludoMoves(s, 0, 4)).toEqual([]);
    expect(ludoMoves(s, 0, 3)).toEqual([{ token: 0, from: 53, to: LUDO_HOME }]);
  });

  it('sends a token it lands on back to the yard, but not on a safe square', () => {
    const s = at([[5, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], 3, { opponents: 3 });
    // Colour 1 starts 13 squares after colour 0: its progress 46 is your progress 7, and 47 your 8, a safe star.
    const hit = { ...s, tokens: [[5, -1, -1, -1], [46, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] };
    expect(ludoSquare(1, 46)).toBe(ludoSquare(0, 5 + 2));
    expect(ludoCaptures(hit, 0, 7)).toEqual([[1, 0, 46]]);
    const after = applyLudoMove(hit, 0, 0, 7);
    expect(after.tokens[1][0]).toBe(LUDO_YARD);
    expect(LUDO_SAFE.has(ludoSquare(0, 8))).toBe(true);
    expect(ludoCaptures({ ...s, tokens: [[5, -1, -1, -1], [47, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] }, 0, 8)).toEqual([]);
  });

  it('a capture counts for you, earns another roll and the computer token goes home', () => {
    const s = at([[5, -1, -1, -1], [46, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], 2, { opponents: 3 });
    const next = move(s, 0);
    expect(next.captured[0]).toBe(1);
    expect(next.tokens[1][0]).toBe(LUDO_YARD);
    expect(next.turn).toBe(0);
    expect(next.phase).toBe('roll');
    expect(next.log.at(-1)).toMatchObject({ by: 0, roll: 2, token: 0, from: 5, to: 7, captured: [[1, 0, 46]] });
  });

  it('ignores a move that is not legal and a roll out of turn', () => {
    const s = at([[-1, -1, 10, -1], [-1, -1, -1, -1]], 3);
    expect(move(s, 0)).toBe(s);
    expect(roll(s)).toBe(s);
    const r = base();
    expect(move(r, 0)).toBe(r);
  });

  it('after your roll with no move, the computers play and it is your roll again', () => {
    let s = base({ opponents: 3 });
    for (let i = 0; i < 20; i++) {
      s = roll(s);
      if (s.phase === 'move') break;
      expect(s.turn).toBe(0);
      expect(s.phase).toBe('roll');
    }
    expect(s.rolls).toBeGreaterThan(1);
    expect(s.log.some((e) => e.by !== 0)).toBe(true);
  });

  it('three sixes in a row lose the turn', () => {
    let found = false;
    for (let g = 0; g < 400 && !found; g++) {
      const r = playGame(`six${g}`, { level: 'easy' }, (s) => ludoPlayerMoves(s)[0].token);
      found = r.s.log.some((e) => e.note === 'threeSixes');
    }
    expect(found).toBe(true);
  });

  it('the first to bring all four home wins', () => {
    const s = at([[LUDO_HOME, LUDO_HOME, LUDO_HOME, 54], [-1, -1, -1, -1]], 2, { level: 'easy' });
    const next = move(s, 3);
    expect(next.over).toBe(true);
    expect(next.outcome).toBe('win');
    expect(next.winner).toBe(0);
    expect(rules.result(next)).toMatchObject({ outcome: 'win', home: 4, opponents: 1, level: 'easy' });
    // 600 + 150 + (300 - 3) + 4 × 60, on easy
    expect(rules.score(next)).toBe(600 + 150 + 297 + 240);
    expect(rules.reduce(next, { type: 'ROLL', payload: {} }, 0)).toBe(next);
  });
});

describe('ludo: computer', () => {
  it('takes a token when it can, on medium and hard', () => {
    for (const level of ['medium', 'hard'] as LudoLevel[]) {
      const s: LudoState = { ...at([[10, -1, -1, -1], [30, 46, -1, -1]], 4), turn: 1, level, seed: 'cap' };
      // Computer (colour 2) progress 46 is square (14 + 46) % 52 = 8: your progress 20 is 60 % 52 = 8.
      const target: LudoState = { ...s, tokens: [[20, -1, -1, -1], [30, 42, -1, -1]] };
      const m = chooseLudoMove(target, 1, 4, level);
      expect(m.token).toBe(1);
    }
  });

  it('plays full games at every level, fast', () => {
    for (const level of ['easy', 'medium', 'hard'] as LudoLevel[]) {
      for (const opponents of [1, 3]) {
        const { s, worst } = playGame(`full-${level}-${opponents}`, { level, opponents }, (st) => ludoPlayerMoves(st)[0].token);
        expect(s.over).toBe(true);
        expect(worst).toBeLessThan(100);
      }
    }
  });

  it('hard beats easy far more often than easy beats hard', () => {
    let hardWins = 0;
    let easyWins = 0;
    for (let g = 0; g < 12; g++) {
      if (playGame(`lvl${g}`, { level: 'easy' }, (s) => chooseLudoMove(s, 0, s.die!, 'hard').token).s.outcome === 'win') hardWins++;
      if (playGame(`lvl${g}`, { level: 'hard' }, (s) => chooseLudoMove(s, 0, s.die!, 'easy').token).s.outcome === 'win') easyWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(8);
    expect(easyWins).toBeLessThanOrEqual(4);
  });
});

describe('ludo: switches', () => {
  it('six to leave off: any roll brings a token out', () => {
    const s = at([[-1, -1, -1, -1], [-1, -1, -1, -1]], 3, { sixToLeave: false });
    expect(ludoMoves(s, 0, 3)).toHaveLength(4);
    expect(ludoMoves({ ...s, sixToLeave: true }, 0, 3)).toHaveLength(0);
  });

  it('another roll on a six off: the turn passes after a six', () => {
    const on = at([[10, -1, -1, -1], [-1, -1, -1, -1]], 6);
    expect(move(on, 0).log.filter((e) => e.by !== 0)).toHaveLength(0);
    const off = at([[10, -1, -1, -1], [-1, -1, -1, -1]], 6, { sixAgain: false });
    expect(move(off, 0).log.filter((e) => e.by !== 0).length).toBeGreaterThan(0);
  });

  it('safe squares off: a token on a start square can be taken', () => {
    const s = at([[5, -1, -1, -1], [-1, 0, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], 3, { opponents: 3 });
    // Colour 1's start square is your progress 13.
    const there = { ...s, tokens: [[10, -1, -1, -1], [-1, 0, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] };
    expect(ludoCaptures(there, 0, 13)).toEqual([]);
    expect(ludoCaptures({ ...there, safeSquares: false }, 0, 13)).toEqual([[1, 1, 0]]);
  });

  it('exact roll off: an overshoot still finishes', () => {
    const s = at([[53, -1, -1, -1], [-1, -1, -1, -1]], 6, { exactFinish: false });
    expect(ludoMoves(s, 0, 6)[0]).toEqual({ token: 0, from: 53, to: LUDO_HOME });
    expect(ludoMoves({ ...s, exactFinish: true }, 0, 6).some((m) => m.token === 0)).toBe(false);
  });

  it('capture bonus off: the turn passes after a capture', () => {
    const tokens = [[5, -1, -1, -1], [46, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
    const off = move(at(tokens, 2, { opponents: 3, captureBonus: false }), 0);
    expect(off.captured[0]).toBe(1);
    expect(off.log.some((e) => e.by !== 0)).toBe(true);
  });
});

describe('ludo: replay and view', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard', opponents: 3 });
    for (let k = 0; k < 120 && !runtime.getSnapshot().state.over; k++) {
      const s = runtime.getSnapshot().state;
      clock.wait(300);
      if (s.phase === 'roll') runtime.dispatch('ROLL', {});
      else {
        const ms = ludoPlayerMoves(s);
        runtime.dispatch('MOVE', { token: ms[k % ms.length].token });
      }
    }
    expectReplayMatches(runtime, 'replay', config);
    const a = playGame('same', { level: 'medium' }, (s) => ludoPlayerMoves(s)[0].token).s;
    const b = playGame('same', { level: 'medium' }, (s) => ludoPlayerMoves(s)[0].token).s;
    expect(a).toEqual(b);
  });

  it('the view hides the seed (the dice to come) and the clock', () => {
    const s = roll(base());
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
    expect(rules.soloRanked).toBe(false);
  });

  it('progress grows as your tokens advance', () => {
    const s = base();
    expect(rules.progress(s)).toBe(0);
    expect(rules.progress({ ...s, tokens: [[20, 30, -1, -1], [-1, -1, -1, -1]] })).toBeGreaterThan(0.2);
  });
});
