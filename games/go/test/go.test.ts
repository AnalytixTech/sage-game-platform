import { describe, expect, it } from 'vitest';
import { versusInit, versusMove, versusView } from '@sagegames/engine';
import { chooseGoMove, flipGo, GoBoard, goCount, GoCell, goGeom, goHash, goLegalPoints, GoLevel, goMargin, goRules as rules, GoState, goStarPoints } from '@sagegames/game-go';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const P = (r: number, c: number, size = 9) => r * size + c;
const move = (s: GoState, point: number) => rules.reduce(s, { type: 'MOVE', payload: { point } }, 0);
const pass = (s: GoState) => rules.reduce(s, { type: 'PASS', payload: {} }, 0);
/** A position from rows of text: X yours, O the other side's, . empty. */
function position(rows: string[], extra: Partial<GoState> = {}): GoState {
  const size = rows.length as 9;
  const board = rows
    .join('')
    .split('')
    .map((ch) => (ch === 'X' ? 1 : ch === 'O' ? -1 : 0)) as GoCell[];
  return { ...rules.init('pos', rules.parseConfig({ size })), board, ...extra };
}

/** Both sides played by the computer's own method: `you` for side 1, the level in the config for the other. */
function playMatch(seed: string, you: GoLevel, cpu: GoLevel, config: Record<string, unknown> = {}) {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, ...config }));
  let slowest = 0;
  while (!s.over) {
    const p = chooseGoMove({ ...s, level: you, seed: `you-${seed}` }, 1);
    const t0 = performance.now();
    s = p < 0 ? pass(s) : move(s, p);
    slowest = Math.max(slowest, performance.now() - t0);
  }
  return { s, slowest };
}

describe('go: setup', () => {
  it('defaults to 9 by 9 with komi and the simple ko', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', size: 9, komi: true, superko: false });
    expect(rules.parseConfig({ size: 19 }).size).toBe(19);
    expect(() => rules.parseConfig({ size: 10 })).toThrow();
    expect(() => rules.parseConfig({ size: '9' })).toThrow();
    const s = rules.init('a', rules.parseConfig({ size: 13 }));
    expect(s.board).toHaveLength(169);
    expect(goLegalPoints(s)).toHaveLength(169);
    expect(goStarPoints(9)).toEqual([20, 24, 40, 56, 60]);
    expect(goStarPoints(19)).toHaveLength(9);
  });

  it('parses moves and passes', () => {
    expect(rules.parseAction('MOVE', { point: 40 })).toEqual({ type: 'MOVE', payload: { point: 40 } });
    expect(rules.parseAction('MOVE', { point: 361 })).toBeNull();
    expect(rules.parseAction('MOVE', { point: -1 })).toBeNull();
    expect(rules.parseAction('PASS', {})).toEqual({ type: 'PASS', payload: {} });
    expect(rules.parseAction('RESIGN', {})).toBeNull();
  });
});

describe('go: the rules', () => {
  it('places a stone and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 40);
    expect(s.board[40]).toBe(1);
    expect(s.board.filter((v) => v === -1)).toHaveLength(1);
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(move(s, 40)).toBe(s);
    expect(move(s, 81)).toBe(s);
  });

  it('captures a chain with no liberties left', () => {
    const g = goGeom(9);
    const b = new GoBoard(g);
    b.play(P(0, 1), 1);
    b.play(P(1, 0), 1);
    b.play(P(0, 0), -1); // suicide is refused…
    expect(b.b[P(0, 0)]).toBe(0);
    b.play(P(4, 4), -1);
    for (const p of [P(3, 4), P(5, 4), P(4, 3)]) b.play(p, 1);
    expect(b.play(P(4, 5), 1)).toBe(true);
    expect(b.taken).toEqual([P(4, 4)]);
    expect(b.b[P(4, 4)]).toBe(0);
  });

  it('refuses suicide but allows a move that captures', () => {
    const s = position(['.X.......', 'X........', '.........', '.........', '.........', '.........', '.........', '.........', '.........']);
    const flipped = flipGo(s);
    expect(goLegalPoints(flipped)).not.toContain(0);
    const take = flipGo(position(['.XO......', 'XO.......', '.........', '.........', '.........', '.........', '.........', '.........', '.........']));
    expect(goLegalPoints(take)).toContain(0);
    const b = new GoBoard(goGeom(9), take.board);
    expect(b.play(0, 1)).toBe(true);
    expect(b.taken).toEqual([1]);
  });

  it('forbids taking a ko straight back', () => {
    // X takes the stone at d4 by playing e4; O may not retake at d4 at once.
    const g = new GoBoard(goGeom(9), position(['.........', '.........', '...XO....', '..XO.O...', '...XO....', '.........', '.........', '.........', '.........']).board);
    expect(g.play(P(3, 4), 1)).toBe(true);
    expect(g.taken).toEqual([P(3, 3)]);
    expect(g.ko).toBe(P(3, 3));
    expect(g.play(P(3, 3), -1)).toBe(false);
    // In the game: after the capture the other side can't retake at once.
    const st = position(['.........', '.........', '...XO....', '..XO.O...', '...XO....', '.........', '.........', '.........', '.........'], { level: 'hard' });
    const next = move(st, P(3, 4));
    expect(next.captured[0]).toBe(1);
    expect(next.lastMoves[1].point).not.toBe(P(3, 3));
  });

  it('superko forbids any repeated position', () => {
    const s = position(['.........', '.........', '.........', '.........', '....X....', '.........', '.........', '.........', '.........'], { superko: true });
    const withHistory = {
      ...s,
      history: [
        goHash(
          s.board.map((v, p) => (p === 41 ? 1 : v)),
          true
        ),
      ],
    };
    expect(goLegalPoints(withHistory)).not.toContain(41);
    expect(goLegalPoints({ ...withHistory, superko: false })).toContain(41);
  });

  it('ends on two passes and counts area with komi', () => {
    let s = rules.init('end', rules.parseConfig({}));
    s = pass(s);
    // The computer, already ahead by komi on an empty board, passes too.
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('passes');
    expect(s.count).toMatchObject({ you: 0, cpu: 0, komi: -7.5 });
    expect(s.outcome).toBe('loss');
    expect(rules.result(s).margin).toBe(-7.5);
    expect(pass(s)).toBe(s);
    // Without komi the empty board is a draw, so the computer plays on instead.
    let noKomi = pass(rules.init('end', rules.parseConfig({ komi: false })));
    expect(noKomi.over).toBe(false);
    noKomi = pass(noKomi);
    expect(noKomi.over).toBe(true);
    expect(noKomi.count!.komi).toBe(0);
    expect(noKomi.outcome).toBe('loss');
  });

  it('counts territory and takes off dead stones', () => {
    const s = position(['...X.XO..', '.O.X.XO..', '...XXO...', 'XXXXO.O..', 'OOOOO..O.', '..O...O..', 'XO.O.....', '.XO......', '..O......']);
    const count = goCount(s, 1);
    expect(count.dead).toEqual([P(1, 1), P(6, 0), P(7, 1)]);
    expect(count.owners[P(1, 1)]).toBe(1);
    expect(count.owners[P(6, 0)]).toBe(-1);
    expect(count.owners[P(0, 4)]).toBe(1);
    expect(count.you).toBe(21);
    expect(count.cpu).toBe(60);
    expect(goMargin(count)).toBe(21 - 7.5 - 60);
    // Without the playouts' doubt: every point is owned or neutral, and the totals add up.
    expect(count.owners.filter((o) => o === 0).length).toBe(81 - 21 - 60);
  });

  it('is deterministic and replays on the server', () => {
    const a = playMatch('det', 'medium', 'easy').s;
    const b = playMatch('det', 'medium', 'easy').s;
    expect(a).toEqual(b);
    const { runtime, config } = startGame(rules, 'replay', { level: 'hard' });
    for (const p of [40, 30, 50, 22, 58]) runtime.dispatch('MOVE', { point: p });
    runtime.dispatch('PASS', {});
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('go: the computer', () => {
  it('plays whole 9 by 9 games at every level, a hard move in about 100 ms', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const { s, slowest } = playMatch(`lvl-${level}`, 'easy', level);
      expect(s.over).toBe(true);
      expect(s.count).toBeDefined();
      // The work per move is a fixed number of playout steps (about 90 ms alone on 9 by 9); the
      // bound is loose because the clock runs slow while the whole suite shares the machine.
      if (level === 'hard') expect(slowest).toBeLessThan(400);
      expect(rules.score(s)).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps bigger boards quick', () => {
    for (const size of [13, 19] as const) {
      let s = rules.init(`big${size}`, rules.parseConfig({ level: 'hard', size }));
      let slowest = 0;
      for (let k = 0; k < 12 && !s.over; k++) {
        const p = chooseGoMove({ ...s, level: 'easy', seed: 'y' }, 1);
        const t0 = performance.now();
        s = p < 0 ? pass(s) : move(s, p);
        slowest = Math.max(slowest, performance.now() - t0);
      }
      expect(slowest).toBeLessThan(400);
    }
  });

  it('captures a chain in atari', () => {
    const s = position(['.........', '..XXXX...', '.XOOOO...', '..XXXX...', '.........', '.........', '.........', '.........', '.........']);
    // Side 1 (as the computer would play it) takes the four stones.
    expect(chooseGoMove({ ...s, level: 'hard' }, 1)).toBe(P(2, 6));
    expect(chooseGoMove({ ...s, level: 'medium', seed: 'other' }, 1)).toBe(P(2, 6));
  });

  it('easy loses to hard', () => {
    let hardWins = 0;
    for (let k = 0; k < 3; k++) if (playMatch(`match${k}`, 'easy', 'hard').s.outcome === 'loss') hardWins++;
    expect(hardWins).toBe(3);
  });
});

describe('go: two players', () => {
  it('plays a game between two people, each seeing their own side', () => {
    let m = versusInit(rules, 'vs', rules.parseConfig({}));
    const go = (seat: 0 | 1, action: [string, unknown?]) => versusMove(rules, m, { seat, action });
    expect(go(1, ['MOVE', { point: 0 }])).toBeNull();
    m = go(0, ['MOVE', { point: 40 }])!;
    expect(m.turn).toBe(1);
    expect(go(1, ['MOVE', { point: 40 }])).toBeNull();
    m = go(1, ['MOVE', { point: 41 }])!;
    const s = m.s as GoState;
    expect(s.board[40]).toBe(1);
    expect(s.board[41]).toBe(-1);
    const seat1 = versusView(rules, m, 1) as GoState;
    expect(seat1.board[41]).toBe(1);
    expect(seat1.black).toBe(false);
    expect(seat1.seed).toBe('');
    m = go(0, ['PASS'])!;
    m = go(1, ['PASS'])!;
    expect(m.winner).not.toBeNull();
    const end = m.s as GoState;
    expect(end.over).toBe(true);
    expect(flipGo(flipGo(end))).toEqual(end);
    // White (seat 1) has komi: equal stones, so White wins.
    expect(m.winner).toBe(1);
  });
});
