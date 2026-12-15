import { describe, expect, it } from 'vitest';
import {
  chooseComputerMove,
  DRAUGHTS_RULES,
  DraughtsPiece,
  draughtsPlayerMoves,
  draughtsRules,
  draughtsSpec,
  DraughtsState,
  flipDraughts,
  legalMoves,
} from '@sagegames/game-draughts';
import { createRng, versusInit, versusMove } from '@sagegames/engine';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const blank = () => new Array(64).fill(0) as DraughtsPiece[];
const sq = (r: number, c: number) => r * 8 + c;
const landings = (moves: { path: number[] }[]) => moves.map((m) => m.path[m.path.length - 1]).sort((a, b) => a - b);
const english = DRAUGHTS_RULES.english;

describe('draughts: English Checkers', () => {
  it('is offered as a rule set and sets up twelve pieces a side on 8x8', () => {
    expect(draughtsRules.options?.find((o) => o.key === 'rules')?.choices.map((c) => c.value)).toContain('english');
    const s = draughtsRules.init('e', draughtsRules.parseConfig({ rules: 'english' }));
    expect(s.size).toBe(8);
    expect(s.board.filter((p) => p === 1)).toHaveLength(12);
    expect(s.board.filter((p) => p === -1)).toHaveLength(12);
    expect(draughtsPlayerMoves(s)).toHaveLength(7);
  });

  it('men capture forwards only', () => {
    const b = blank();
    b[sq(4, 3)] = 1;
    b[sq(5, 4)] = -1; // behind the man
    b[sq(3, 2)] = -1; // in front
    const moves = legalMoves(b, 8, 1, english);
    expect(moves.every((m) => m.captured.length > 0)).toBe(true);
    expect(landings(moves)).toEqual([sq(2, 1)]);
  });

  it('captures are compulsory and any sequence may be chosen', () => {
    const b = blank();
    b[sq(5, 2)] = 1;
    b[sq(4, 1)] = -1; // takes one
    b[sq(4, 3)] = -1; // takes two in a row
    b[sq(2, 5)] = -1;
    b[sq(7, 0)] = 1;
    const moves = legalMoves(b, 8, 1, english);
    expect(moves.every((m) => m.captured.length > 0)).toBe(true);
    expect(moves.map((m) => m.captured.length).sort()).toEqual([1, 2]);
  });

  it('kings step and jump one square, forwards or backwards', () => {
    const b = blank();
    b[sq(4, 3)] = 2;
    expect(landings(legalMoves(b, 8, 1, english))).toEqual([sq(3, 2), sq(3, 4), sq(5, 2), sq(5, 4)].sort((a, c) => a - c));
    b[sq(5, 4)] = -1;
    b[sq(6, 5)] = 0;
    const jumps = legalMoves(b, 8, 1, english);
    expect(landings(jumps)).toEqual([sq(6, 5)]);
    // A king two squares away from a piece can't take it.
    const far = blank();
    far[sq(2, 1)] = 2;
    far[sq(4, 3)] = -1;
    expect(legalMoves(far, 8, 1, english).every((m) => m.captured.length === 0)).toBe(true);
  });

  it('keeps kings short even with the switches changed', () => {
    const s = draughtsRules.init('e', draughtsRules.parseConfig({ rules: 'english', mustCapture: false, flyingKings: true }));
    expect(draughtsSpec(s)).toMatchObject({ flyingKings: false, mustCapture: false });
    expect(draughtsSpec({ rules: 'english', mustCapture: true, flyingKings: true })).toBe(english);
  });

  it('must capture off lets a plain move stand beside the capture', () => {
    const b = blank();
    b[sq(5, 2)] = 1;
    b[sq(4, 3)] = -1;
    b[sq(6, 7)] = 1;
    const moves = legalMoves(b, 8, 1, { ...english, mustCapture: false });
    expect(moves.some((m) => m.captured.length === 0)).toBe(true);
    expect(moves.some((m) => m.captured.length > 0)).toBe(true);
  });

  it('a man crowned during a capture stops there', () => {
    const b = blank();
    b[sq(2, 3)] = 1;
    b[sq(1, 2)] = -1;
    b[sq(1, 0)] = -1; // a king could go on to take this one, a newly crowned man may not
    const moves = legalMoves(b, 8, 1, english);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ path: [sq(0, 1)], captured: [sq(1, 2)], crowned: true });
  });

  it('the computer plays full games at every level, quickly, and hard beats easy', () => {
    const seen: Record<string, number> = { win: 0, loss: 0, draw: 0 };
    let slowest = 0;
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let s = draughtsRules.init(`en-${level}`, draughtsRules.parseConfig({ rules: 'english', level }));
      const rng = createRng(`en-random-${level}`);
      let guard = 0;
      while (!s.over && guard++ < 200) {
        const moves = draughtsPlayerMoves(s);
        const m = moves[rng.int(moves.length)];
        const t = performance.now();
        s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: m.from, path: m.path } }, 0);
        slowest = Math.max(slowest, performance.now() - t);
      }
      seen[s.outcome ?? 'draw'] += 1;
    }
    expect(seen.win).toBe(0);
    expect(slowest).toBeLessThan(250);
    // Hard (as the computer) against easy, both sides searched by the same engine.
    let hardWins = 0;
    let easyWins = 0;
    for (let g = 0; g < 3; g++) {
      let s: DraughtsState = draughtsRules.init(`hve-${g}`, draughtsRules.parseConfig({ rules: 'english', level: 'hard' }));
      let guard = 0;
      while (!s.over && guard++ < 150) {
        // You play the easy computer's choice, seen from your side.
        const flipped = flipDraughts(s);
        const pick = chooseComputerMove(flipped.board, 8, english, 'easy', `hve-${g}`, s.plies);
        const last = 63;
        s = draughtsRules.reduce(s, { type: 'MOVE', payload: { from: last - pick.from, path: pick.path.map((p) => last - p) } }, 0);
      }
      if (s.outcome === 'loss') hardWins += 1;
      if (s.outcome === 'win') easyWins += 1;
    }
    expect(hardWins).toBeGreaterThan(easyWins);
  });

  it('two people can play each other', () => {
    let match = versusInit(draughtsRules, 'pvp', { rules: 'english' });
    for (let i = 0; i < 12 && match.winner === null; i++) {
      const seat = match.turn;
      const view = seat === 0 ? (match.s as DraughtsState) : flipDraughts(match.s as DraughtsState);
      const m = draughtsPlayerMoves(view)[0];
      const next = versusMove(draughtsRules, match, { seat, action: ['MOVE', { from: m.from, path: m.path }] });
      expect(next).not.toBeNull();
      match = next!;
    }
    expect(match.plies).toBeGreaterThan(0);
  });

  it('a full game replays identically on the server', () => {
    const { runtime, clock, config } = startGame(draughtsRules, 'english-full', { rules: 'english', level: 'medium' });
    let guard = 0;
    while (!runtime.getSnapshot().over && guard++ < 250) {
      const moves = draughtsPlayerMoves(runtime.getSnapshot().state);
      const m = moves[guard % moves.length];
      clock.wait(400);
      runtime.dispatch('MOVE', { from: m.from, path: m.path });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    expectReplayMatches(runtime, 'english-full', config);
  });
});
