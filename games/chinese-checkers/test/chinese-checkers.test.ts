import { describe, expect, it } from 'vitest';
import {
  CC_COORDS,
  CC_HOME,
  CC_MAX_PLIES,
  CC_NEIGHBOURS,
  CC_ZONE,
  CcCell,
  ccHasWon,
  ccInGoalCount,
  ccMovesFrom,
  ccPlayerMoves,
  ccPointAt,
  ChineseCheckersState,
  chineseCheckersRules as rules,
  chooseCcMove,
  flipChineseCheckers,
} from '../src';

const P = ccPointAt;
const move = (s: ChineseCheckersState, from: number, to: number) => rules.reduce(s, { type: 'MOVE', payload: { from, to } }, 0);

/** A position with only the pieces given: [q, r, side]. */
function position(pieces: Array<[number, number, CcCell]>, config: Record<string, unknown> = {}): ChineseCheckersState {
  const cells = Array(121).fill(0) as CcCell[];
  for (const [q, r, side] of pieces) cells[P(q, r)] = side;
  return { ...rules.init('pos', rules.parseConfig(config)), cells };
}

/** A whole game: side 1 picks with `you`, the computer plays inside reduce. */
function playOut(seed: string, you: 'easy' | 'medium' | 'hard', cpu: 'easy' | 'medium' | 'hard', longJumps = false) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, longJumps }));
  let worst = 0;
  while (!s.over) {
    const m = chooseCcMove({ ...s, level: you }, 1)!;
    const t = performance.now();
    s = move(s, m.from, m.to);
    worst = Math.max(worst, performance.now() - t);
  }
  return { s, worst };
}

describe('chinese checkers board', () => {
  it('is a star of 121 points: a hexagon of 61 and six triangles of 10', () => {
    expect(CC_COORDS.length).toBe(121);
    expect(CC_ZONE.filter((z) => z === 0).length).toBe(61);
    expect(CC_ZONE.filter((z) => z === 2).length).toBe(40);
    expect(CC_HOME[1].length).toBe(10);
    expect(CC_HOME[-1].length).toBe(10);
    expect(CC_NEIGHBOURS[P(0, 0)].length).toBe(6);
    expect(CC_NEIGHBOURS[P(-4, 8)].length).toBe(2);
    // Half a turn maps point i to 120 - i.
    CC_COORDS.forEach(([q, r], i) => expect(P(-q, -r)).toBe(120 - i));
    expect(CC_HOME[1].every((p) => CC_COORDS[p][1] >= 5)).toBe(true);
  });
});

describe('chinese checkers rules', () => {
  it('sets up ten pieces each in opposite points', () => {
    const s = rules.init('x', rules.parseConfig({}));
    expect(s.cells.filter((v) => v === 1).length).toBe(10);
    expect(CC_HOME[1].every((p) => s.cells[p] === 1)).toBe(true);
    expect(CC_HOME[-1].every((p) => s.cells[p] === -1)).toBe(true);
    expect(rules.parseConfig({})).toEqual({ level: 'medium', longJumps: false });
    expect(rules.parseConfig({ level: 'hard', longJumps: true })).toEqual({ level: 'hard', longJumps: true });
    expect(rules.options!.map((o) => o.key)).toEqual(['level', 'longJumps']);
    // From the start only the front row can step, and the second row can hop over it.
    const moves = ccPlayerMoves(s);
    expect(moves.length).toBe(14);
    expect(moves.filter((m) => m.jump).length).toBe(6);
  });

  it('reads actions', () => {
    expect(rules.parseAction('MOVE', { from: 3, to: 9 })).toEqual({ type: 'MOVE', payload: { from: 3, to: 9 } });
    expect(rules.parseAction('MOVE', { from: 3 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 3, to: 121 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: -1, to: 5 })).toBeNull();
    expect(rules.parseAction('JUMP', { from: 3, to: 5 })).toBeNull();
  });

  it('steps, and jumps in chains over any piece', () => {
    const s = position([
      [0, 2, 1],
      [0, 1, -1],
      [0, -1, 1],
      [-4, -4, -1],
    ]);
    const moves = ccMovesFrom(s, P(0, 2));
    const to = (q: number, r: number) => moves.find((m) => m.to === P(q, r));
    expect(to(0, 0)?.path).toEqual([P(0, 2), P(0, 0)]);
    expect(to(0, -2)?.path).toEqual([P(0, 2), P(0, 0), P(0, -2)]);
    expect(to(0, -2)?.jump).toBe(true);
    expect(to(1, 2)?.jump).toBe(false);
    expect(to(0, 3)).toBeTruthy();
    expect(moves.length).toBe(7);
  });

  it('allows long jumps across a gap only with the switch', () => {
    const pieces: Array<[number, number, CcCell]> = [
      [0, 2, 1],
      [0, 0, -1],
    ];
    expect(ccMovesFrom(position(pieces), P(0, 2)).some((m) => m.to === P(0, -2))).toBe(false);
    const long = ccMovesFrom(position(pieces, { longJumps: true }), P(0, 2));
    expect(long.find((m) => m.to === P(0, -2))?.path).toEqual([P(0, 2), P(0, -2)]);
    // Not when the far side is blocked.
    expect(ccMovesFrom(position([...pieces, [0, -1, 1]], { longJumps: true }), P(0, 2)).some((m) => m.to === P(0, -2))).toBe(false);
  });

  it('passes through the side triangles but never stops there', () => {
    const s = position([
      [3, -2, 1],
      [4, -2, -1],
      [4, -1, -1],
    ]);
    const moves = ccMovesFrom(s, P(3, -2));
    expect(CC_ZONE[P(5, -2)]).toBe(2);
    expect(moves.some((m) => m.to === P(5, -2))).toBe(false);
    expect(moves.find((m) => m.to === P(3, 0))?.path).toEqual([P(3, -2), P(5, -2), P(3, 0)]);
    expect(moves.every((m) => CC_ZONE[m.to] !== 2)).toBe(true);
  });

  it('keeps a piece in once it reaches its goal', () => {
    const s = position([[1, -5, 1]]);
    expect(
      ccMovesFrom(s, P(1, -5))
        .map((m) => m.to)
        .sort((a, b) => a - b)
    ).toEqual([P(2, -6), P(2, -5)].sort((a, b) => a - b));
  });

  it('ignores moves that are not allowed', () => {
    const s = rules.init('i', rules.parseConfig({}));
    expect(move(s, CC_HOME[1][0], P(0, 0))).toBe(s);
    expect(move(s, CC_HOME[-1][0], P(0, -4))).toBe(s);
    expect(move(s, P(0, 0), P(0, 1))).toBe(s);
  });

  it('answers each move with the computer’s, the same way every time', () => {
    const s = rules.init('same', rules.parseConfig({ level: 'hard' }));
    const m = ccPlayerMoves(s)[0];
    const a = move(s, m.from, m.to);
    expect(a.plies).toBe(2);
    expect(a.moves).toBe(1);
    expect(a.lastMoves.map((x) => x.by)).toEqual(['you', 'cpu']);
    expect(a.cells.filter((v) => v === -1).length).toBe(10);
    expect(move(s, m.from, m.to)).toEqual(a);
    expect(rules.progress(a)).toBeGreaterThan(0);
  });

  it('wins when the goal fills, even with a piece of theirs left in it', () => {
    const goal = CC_HOME[-1];
    // Theirs stays on the goal's tip; yours fill the rest but one, with the last piece next to it.
    const tip = P(4, -8);
    const hole = P(1, -5);
    const pieces: Array<[number, number, CcCell]> = goal.filter((p) => p !== tip && p !== hole).map((p) => [...CC_COORDS[p], 1] as [number, number, CcCell]);
    pieces.push([4, -8, -1], [1, -4, 1], [0, 0, -1], [-1, 1, -1]);
    const s = position(pieces, { level: 'easy' });
    expect(ccHasWon(s.cells, 1)).toBe(false);
    const won = move(s, P(1, -4), hole);
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.endReason).toBe('home');
    expect(ccInGoalCount(won.cells, 1)).toBe(9);
    expect(rules.score(won)).toBe(Math.round((600 + 40 * 10) * 1));
    expect(rules.achievements!.filter((a) => a.earned(rules.result(won))).map((a) => a.id)).toEqual(['cc_first_win', 'cc_clear_win', 'cc_quick']);
  });

  it('stops at the move limit and judges by pieces home, then distance', () => {
    const s = { ...rules.init('lim', rules.parseConfig({ level: 'easy' })), plies: CC_MAX_PLIES - 1 };
    const m = ccPlayerMoves(s).find((x) => x.jump)!;
    const end = move(s, m.from, m.to);
    expect(end.over).toBe(true);
    expect(end.endReason).toBe('move_limit');
    // No one is home, and your hop forward leaves you nearer.
    expect(end.outcome).toBe('win');
    expect(end.plies).toBe(CC_MAX_PLIES);
  });

  it('gets stronger with the level, and moves quickly', () => {
    let worst = 0;
    for (const seed of ['a', 'b', 'c']) {
      const hardVsEasy = playOut(seed, 'hard', 'easy');
      expect(hardVsEasy.s.outcome).toBe('win');
      const easyVsHard = playOut(seed, 'easy', 'hard');
      expect(easyVsHard.s.outcome).toBe('loss');
      worst = Math.max(worst, hardVsEasy.worst, easyVsHard.worst);
    }
    const medVsHard = playOut('m', 'medium', 'hard');
    expect(medVsHard.s.outcome).toBe('loss');
    expect(medVsHard.s.moves).toBeLessThan(80);
    const long = playOut('long', 'medium', 'hard', true);
    expect(long.s.over).toBe(true);
    expect(Math.max(worst, medVsHard.worst, long.worst)).toBeLessThan(100);
  }, 60000);

  it('plays two people: each sees their own pieces at the bottom', () => {
    const v = rules.versus!;
    let s = rules.init('vs', rules.parseConfig({}));
    expect(flipChineseCheckers(s).cells).toEqual(s.cells);
    expect(v.ply(s, { type: 'MOVE', payload: { from: P(0, 0), to: P(0, 1) } })).toBeNull();
    let turns = 0;
    while (!s.over && turns < CC_MAX_PLIES) {
      const m = chooseCcMove({ ...s, level: 'medium' }, 1)!;
      const r = v.ply(s, { type: 'MOVE', payload: { from: m.from, to: m.to } })!;
      expect(r.turnOver).toBe(true);
      expect(flipChineseCheckers(flipChineseCheckers(r.state))).toEqual(r.state);
      s = r.state.over ? r.state : flipChineseCheckers(r.state);
      turns++;
    }
    expect(s.over).toBe(true);
    expect(v.outcome(s)).toBe('win');
    expect(v.outcome(flipChineseCheckers(s))).toBe('loss');
    const view = rules.view!(s) as ChineseCheckersState;
    expect(view.seed).toBe('');
  });
});
