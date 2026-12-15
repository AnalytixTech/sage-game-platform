import { describe, expect, it } from 'vitest';
import { versusInit, versusMove, VersusMatch } from '@sagegames/engine';
import {
  Board,
  CHARIOT,
  chooseXiangqiMove,
  flipXiangqi,
  fromFen,
  GENERAL,
  HORSE,
  playXiangqiMove,
  XIANGQI_GAME_ID,
  xiangqiCaptured,
  XiangqiLevel,
  xiangqiPlayerMoves,
  xiangqiPointName,
  xiangqiRules as rules,
  XiangqiState,
} from '@sagegames/game-xiangqi';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

/** A point by name: files a to i from Red's left, ranks 1 to 10 from Red's side. */
const pt = (name: string) => (10 - Number(name.slice(1))) * 9 + (name.charCodeAt(0) - 97);
const move = (s: XiangqiState, from: string, to: string) => rules.reduce(s, { type: 'MOVE', payload: { from: pt(from), to: pt(to) } }, 0);
const targets = (s: XiangqiState, from: string) =>
  xiangqiPlayerMoves(s)
    .filter(([f]) => f === pt(from))
    .map(([, t]) => xiangqiPointName(t))
    .sort();

function fromPosition(fen: string, extra: Partial<XiangqiState> = {}): XiangqiState {
  const data = fromFen(fen);
  const board = new Board(data);
  return { ...rules.init('pos', rules.parseConfig({})), board: data.board.slice(), side: data.side, trail: [board.key()], checks: [board.inCheck()], check: board.inCheck(), ...extra };
}

/** A move for whichever side is to move, through the two-person rules (null when illegal). */
function ply(s: XiangqiState, from: string, to: string): XiangqiState | null {
  const mine = s.side === s.you;
  const played = rules.versus!.ply(mine ? s : flipXiangqi(s), { type: 'MOVE', payload: { from: pt(from), to: pt(to) } });
  if (!played) return null;
  return mine ? played.state : flipXiangqi(played.state);
}

describe('xiangqi: setup', () => {
  it('defaults to medium with you playing Red from the usual start', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', colour: 'red' });
    expect(() => rules.parseConfig({ level: 'master' })).toThrow();
    expect(() => rules.parseConfig({ colour: 'white' })).toThrow();
    const s = rules.init('a', rules.parseConfig({}));
    expect(s.board[pt('e1')]).toBe(GENERAL);
    expect(s.board[pt('e10')]).toBe(-GENERAL);
    expect(s.board[pt('a1')]).toBe(CHARIOT);
    expect(xiangqiPlayerMoves(s)).toHaveLength(44);
    expect(XIANGQI_GAME_ID).toBe('game_xiangqi_001');
  });

  it('playing Black, the computer opens', () => {
    const s = rules.init('b', rules.parseConfig({ colour: 'black' }));
    expect(s.you).toBe(-1);
    expect(s.side).toBe(-1);
    expect(s.lastMoves[0].by).toBe('cpu');
    expect(xiangqiPlayerMoves(s).length).toBeGreaterThan(30);
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { from: 82, to: 63 })).toEqual({ type: 'MOVE', payload: { from: 82, to: 63 } });
    expect(rules.parseAction('MOVE', { from: 90, to: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', { from: 1.5, to: 0 })).toBeNull();
    expect(rules.parseAction('MOVE', {})).toBeNull();
    expect(rules.parseAction('JUMP', { from: 1, to: 2 })).toBeNull();
  });
});

describe('xiangqi: how the pieces move', () => {
  it('plays your move, writes it down, and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 'b1', 'c3');
    expect(s.board[pt('c3')]).toBe(HORSE);
    expect(s.lastMoves[0].notation).toBe('Hb1-c3');
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
    expect(s.side).toBe(1);
  });

  it('ignores illegal moves, the other side’s pieces and moves after the end', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(move(s, 'b1', 'd2')).toBe(s); // the elephant blocks the horse's leg
    expect(move(s, 'a4', 'a6')).toBe(s);
    expect(move(s, 'a7', 'a6')).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, 'b1', 'c3')).toBe(done);
  });

  it('horses are blocked at the leg', () => {
    const s = rules.init('a', rules.parseConfig({}));
    expect(targets(s, 'b1')).toEqual(['a3', 'c3']);
    const open = fromPosition('3k5/9/9/9/9/9/9/9/9/1N2K4 w');
    expect(targets(open, 'b1')).toEqual(['a3', 'c3', 'd2']);
  });

  it('elephants step two diagonally, never over the river or past a piece on the eye', () => {
    const s = fromPosition('3k5/9/9/9/9/2B6/9/9/9/4K4 w');
    expect(targets(s, 'c5')).toEqual(['a3', 'e3']);
    const blocked = fromPosition('3k5/9/9/9/9/2B6/3P5/9/9/4K4 w');
    expect(targets(blocked, 'c5')).toEqual(['a3']);
  });

  it('advisors and the general stay in the palace', () => {
    const s = fromPosition('3k5/9/9/9/9/9/9/9/9/3AK4 w');
    expect(targets(s, 'd1')).toEqual(['e2']);
    expect(targets(s, 'e1')).toEqual(['e2', 'f1']);
  });

  it('cannons move like chariots but capture only by jumping one piece', () => {
    const s = fromPosition('3k5/9/9/9/4r4/9/4P4/9/9/4C1K2 w');
    // Up the file the soldier on e4 is the screen: e2 and e3 are free, the chariot on e6 can be taken.
    const up = targets(s, 'e1').filter((n) => n[0] === 'e');
    expect(up).toEqual(['e2', 'e3', 'e6']);
    expect(ply(s, 'e1', 'e6')!.lastMoves[0].notation).toBe('Ce1xe6');
  });

  it('soldiers step forward, and sideways too once across the river', () => {
    const s = fromPosition('3k5/9/9/9/4P4/9/2P6/9/9/5K3 w');
    expect(targets(s, 'c4')).toEqual(['c5']);
    expect(targets(s, 'e6')).toEqual(['d6', 'e7', 'f6']);
  });

  it('the generals may never face each other on an open file', () => {
    const s = fromPosition('4k4/9/9/9/9/9/9/9/4R4/3K5 w');
    // The chariot on e2 stands between the generals, so the general may step onto the e-file.
    expect(targets(s, 'd1')).toContain('e1');
    const facing = fromPosition('4k4/9/9/9/9/9/9/9/4R4/4K4 w');
    // Moving the chariot off the file would leave the generals facing.
    expect(targets(facing, 'e2').every((n) => n[0] === 'e')).toBe(true);
    const open = fromPosition('4k4/9/9/9/9/9/9/9/9/3K5 w');
    expect(targets(open, 'd1')).not.toContain('e1');
  });
});

describe('xiangqi: the end of the game', () => {
  it('checkmate wins, with the score', () => {
    const s = fromPosition('3k5/8R/9/9/R8/9/9/9/9/4K4 w', { level: 'easy', moves: 9 });
    const won = move(s, 'a6', 'a10');
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.endReason).toBe('checkmate');
    expect(won.lastMoves.at(-1)!.notation).toBe('Ra6-a10#');
    expect(rules.score(won)).toBe(950);
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 10, level: 'easy', endReason: 'checkmate' });
    expect(rules.achievements!.filter((a) => a.earned(rules.result(won), 950)).map((a) => a.id)).toEqual(['xiangqi_first_win', 'xiangqi_quick']);
  });

  it('a player left with no legal move loses even when not in check', () => {
    const s = fromPosition('3k5/9/8R/9/9/9/9/9/9/4K4 w');
    const won = move(s, 'i8', 'i9');
    expect(won.check).toBe(false);
    expect(won.endReason).toBe('stalemate');
    expect(won.outcome).toBe('win');
  });

  it('perpetual check loses when the position stands for the third time', () => {
    let s: XiangqiState | null = fromPosition('3k5/7R1/9/9/9/9/9/9/9/5K3 w');
    const cycle = [['h9', 'h10'], ['d10', 'd9'], ['h10', 'h9'], ['d9', 'd10']];
    for (let round = 0; round < 2; round++)
      for (const [from, to] of cycle) {
        expect(s!.over).toBe(false);
        s = ply(s!, from, to);
      }
    expect(s!.over).toBe(true);
    expect(s!.endReason).toBe('perpetual');
    // You played Red and gave every check, so you lose.
    expect(s!.outcome).toBe('loss');
  });

  it('a repetition without perpetual check is a draw', () => {
    let s: XiangqiState | null = fromPosition('3k5/9/9/9/9/9/9/9/9/R4K3 w');
    const cycle = [['f1', 'f2'], ['d10', 'd9'], ['f2', 'f1'], ['d9', 'd10']];
    for (let round = 0; round < 2; round++) for (const [from, to] of cycle) s = ply(s!, from, to);
    expect(s!.endReason).toBe('repetition');
    expect(s!.outcome).toBe('draw');
  });

  it('sixty moves each with no capture is a draw', () => {
    const s = fromPosition('3k5/9/9/9/9/9/9/9/9/R4K3 w', { quiet: 119 });
    expect(move(s, 'a1', 'a2').endReason).toBe('sixty');
    expect(move({ ...s, quiet: 20 }, 'a1', 'a2').over).toBe(false);
  });

  it('when no piece left can cross the river, it’s a draw', () => {
    const s = fromPosition('3k5/9/9/9/9/9/9/n8/9/2B1K4 w');
    const drawn = move(s, 'c1', 'a3');
    expect(drawn.endReason).toBe('material');
    expect(drawn.outcome).toBe('draw');
  });

  it('counts the pieces each side has lost', () => {
    const s = fromPosition('3k5/9/9/9/9/9/9/n8/9/2B1K4 w');
    expect(xiangqiCaptured(s).black).toEqual([6, 6, 5, 5, 4, 3, 3, 2, 2, 1, 1, 1, 1, 1]);
    expect(xiangqiCaptured(rules.init('x', rules.parseConfig({})))).toEqual({ red: [], black: [] });
  });
});

/** You play at `you` with the computer's own search, against the computer at `cpu`. */
function playMatch(seed: string, you: XiangqiLevel, cpu: XiangqiLevel, colour: 'red' | 'black' = 'red') {
  let s = rules.init(seed, rules.parseConfig({ level: cpu, colour }));
  let slowest = 0;
  while (!s.over && s.plies < 400) {
    const m = chooseXiangqiMove(s, you, `you-${seed}`);
    const before = s;
    const t0 = performance.now();
    s = rules.reduce(s, { type: 'MOVE', payload: { from: m & 127, to: (m >> 7) & 127 } }, 0);
    slowest = Math.max(slowest, performance.now() - t0);
    expect(s).not.toBe(before);
  }
  return { s, slowest };
}

describe('xiangqi: computer strength and speed', () => {
  it('plays legal full games at every level, and hard beats easy', () => {
    chooseXiangqiMove(rules.init('warm', rules.parseConfig({ level: 'hard' })));
    let slowestHard = 0;
    for (let g = 0; g < 3; g++) {
      const hardCpu = playMatch(`e${g}`, 'easy', 'hard', g % 2 ? 'black' : 'red');
      expect(hardCpu.s.outcome).toBe('loss');
      slowestHard = Math.max(slowestHard, hardCpu.slowest);
      const easyCpu = playMatch(`h${g}`, 'hard', 'easy');
      expect(easyCpu.s.outcome).toBe('win');
    }
    const medium = playMatch('m0', 'medium', 'medium');
    expect(medium.s.plies).toBeGreaterThan(10);
    expect(slowestHard).toBeLessThan(200);
  }, 120_000);

  it('the computer takes a free chariot and wins at once when it can', () => {
    const free = fromPosition('3k5/9/9/9/4R4/9/9/9/4r4/5K3 b');
    for (const level of ['medium', 'hard'] as const) {
      const m = chooseXiangqiMove({ ...free, level });
      expect([m & 127, (m >> 7) & 127]).toEqual([pt('e2'), pt('e6')]);
    }
    const mate = fromPosition('4k4/9/9/9/9/9/9/9/r8/3K5 b');
    // Re2 leaves Red's general no legal move: a win for Black, though it isn't check.
    const won = playXiangqiMove(mate, chooseXiangqiMove({ ...mate, level: 'hard' }));
    expect(won.lastMoves[0].notation).toBe('Ra2-e2#');
    expect(won.outcome).toBe('loss');
  });
});

describe('xiangqi: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'hard' });
    for (let k = 0; k < 10 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(800);
      const open = xiangqiPlayerMoves(runtime.getSnapshot().state);
      const [from, to] = open[(k * 7) % open.length];
      runtime.dispatch('MOVE', { from, to });
    }
    expectReplayMatches(runtime, 'replay', config);
    const a = move(rules.init('same', rules.parseConfig({})), 'h3', 'e3');
    expect(move(rules.init('same', rules.parseConfig({})), 'h3', 'e3')).toEqual(a);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 'b1', 'c3');
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, seat 0 playing Red, until one is mated', () => {
    let m = versusInit(rules, 'vs', rules.parseConfig({ colour: 'black', ...rules.versus!.config }));
    const at = (from: string, to: string) => ['MOVE', { from: pt(from), to: pt(to) }] as [string, unknown];
    expect((m.s as XiangqiState).you).toBe(1);
    m = versusMove(rules, m, { seat: 0, action: at('h3', 'e3') })!;
    expect(versusMove(rules, m, { seat: 0, action: at('b3', 'e3') })).toBeNull();
    m = versusMove(rules, m, { seat: 1, action: at('h10', 'g8') })!;
    expect(m.turn).toBe(0);
    const s = m.s as XiangqiState;
    expect(flipXiangqi(flipXiangqi(s))).toEqual(s);
    const mating: VersusMatch = { s: fromPosition('3k5/8R/9/9/R8/9/9/9/9/4K4 w'), turn: 0, plies: 0, winner: null };
    expect(versusMove(rules, mating, { seat: 0, action: at('a6', 'a10') })!.winner).toBe(0);
  });
});
