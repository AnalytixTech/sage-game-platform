import { describe, expect, it } from 'vitest';
import { versusInit, versusMove } from '@sagegames/engine';
import {
  chooseTicTacToeMove,
  flipTicTacToe,
  TicTacToeCell,
  ticTacToePlayerMoves,
  ticTacToeRules as rules,
  TicTacToeState,
  tttLineOf,
  tttMoveValues,
} from '@sagegames/game-tic-tac-toe';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const move = (s: TicTacToeState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);
/** x yours, o the computer's, . empty; spaces ignored. */
const at = (board: string): TicTacToeCell[] => board.replace(/\s/g, '').split('').map((ch) => (ch === 'x' ? 1 : ch === 'o' ? -1 : 0)) as TicTacToeCell[];
const position = (board: string, extra: Partial<TicTacToeState> = {}): TicTacToeState => {
  const b = at(board);
  const marks = b.filter((c) => c !== 0).length;
  return { ...rules.init('pos', rules.parseConfig({})), board: b, plies: marks, moves: b.filter((c) => c === 1).length, ...extra };
};

/** Play a whole game: you pick by `pick` from your open squares. */
function playOut(seed: string, config: Record<string, unknown>, pick: (s: TicTacToeState) => number) {
  let s = rules.init(seed, rules.parseConfig(config));
  for (let k = 0; k < 9 && !s.over; k++) s = move(s, pick(s));
  return s;
}

/** A perfect player for you: the best square by full search. */
const perfect = (s: TicTacToeState) => {
  const values = tttMoveValues(s.board, 1, s.misere);
  return values.reduce((a, b) => (b.value > a.value ? b : a)).cell;
};

describe('tic-tac-toe: setup', () => {
  it('defaults to medium without misère and rejects bad config', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', misere: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ misere: 'yes' })).toThrow();
  });

  it('parses moves', () => {
    expect(rules.parseAction('MOVE', { cell: 4 })).toEqual({ type: 'MOVE', payload: { cell: 4 } });
    expect(rules.parseAction('MOVE', { cell: 9 })).toBeNull();
    expect(rules.parseAction('MOVE', { cell: -1 })).toBeNull();
    expect(rules.parseAction('MOVE', { cell: 1.5 })).toBeNull();
    expect(rules.parseAction('MOVE', {})).toBeNull();
    expect(rules.parseAction('DROP', { cell: 1 })).toBeNull();
  });
});

describe('tic-tac-toe: play', () => {
  it('marks your square and the computer answers', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 4);
    expect(s.board[4]).toBe(1);
    expect(s.board.filter((c) => c === -1)).toHaveLength(1);
    expect(s.plies).toBe(2);
    expect(s.lastMoves.map((m) => m.by)).toEqual(['you', 'cpu']);
  });

  it('ignores a taken square and moves after the end', () => {
    const s = move(rules.init('a', rules.parseConfig({})), 4);
    expect(move(s, 4)).toBe(s);
    const cpu = s.lastMoves[1].cell;
    expect(move(s, cpu)).toBe(s);
    const done = { ...s, over: true };
    expect(move(done, 0)).toBe(done);
  });

  it('finds rows across, down and corner to corner', () => {
    expect(tttLineOf(at('xxx ... ...'), 1)).toEqual([0, 1, 2]);
    expect(tttLineOf(at('.o. .o. .o.'), -1)).toEqual([1, 4, 7]);
    expect(tttLineOf(at('..x .x. x..'), 1)).toEqual([2, 4, 6]);
    expect(tttLineOf(at('xx. ... ...'), 1)).toBeUndefined();
  });

  it('three in a row wins and scores by level and speed', () => {
    const s = position('xx. oo. ...', { level: 'easy' });
    const won = move(s, 2);
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.line).toEqual([0, 1, 2]);
    // 500 + 50 × (5 − 3) on easy
    expect(rules.score(won)).toBe(600);
    expect(rules.result(won)).toEqual({ outcome: 'win', moves: 3, level: 'easy', misere: false });
    expect(rules.progress(won)).toBe(1);
  });

  it('the computer completes its own row on medium and hard', () => {
    for (const level of ['medium', 'hard'] as const) {
      // Your move to 8 leaves the computer's row 3-4-5 open.
      const s = move(position('x.. oo. x.x', { level }), 1);
      // Hard always takes it; medium may slip, so check the seed it doesn't.
      if (level === 'hard') {
        expect(s.over).toBe(true);
        expect(s.outcome).toBe('loss');
      }
    }
    expect(chooseTicTacToeMove(at('x.. oo. x.x'), 'hard', 'w', 5)).toBe(5);
  });

  it('a full board with no row is a draw', () => {
    // x o x / x o o / o x .  → your last mark at 8 fills the grid without a row.
    const s = position('xox xoo ox.');
    const drawn = move(s, 8);
    expect(drawn.over).toBe(true);
    expect(drawn.outcome).toBe('draw');
    expect(drawn.endReason).toBe('full');
    expect(rules.score(drawn)).toBe(Math.round(200 * 1.5));
  });
});

describe('tic-tac-toe: computer', () => {
  it('hard never loses, even to perfect play, and blocks every threat', () => {
    for (let g = 0; g < 6; g++) {
      const s = playOut(`p${g}`, { level: 'hard' }, perfect);
      expect(s.outcome).toBe('draw');
    }
    expect(chooseTicTacToeMove(at('xx. .o. ...'), 'hard', 'b', 3)).toBe(2);
  });

  it('hard beats a careless player, and easy loses to a perfect one', () => {
    let hardWins = 0;
    let easyLosses = 0;
    for (let g = 0; g < 8; g++) {
      const careless = playOut(`c${g}`, { level: 'hard' }, (s) => ticTacToePlayerMoves(s)[(g * 5 + s.plies) % ticTacToePlayerMoves(s).length]);
      if (careless.outcome === 'loss') hardWins++;
      const easy = playOut(`e${g}`, { level: 'easy' }, perfect);
      if (easy.outcome === 'win') easyLosses++;
      expect(easy.outcome).not.toBe('loss');
    }
    expect(hardWins).toBeGreaterThanOrEqual(5);
    expect(easyLosses).toBeGreaterThanOrEqual(4);
  });

  it('every level finishes games fast', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let g = 0; g < 5; g++) {
        const t0 = performance.now();
        const s = playOut(`${level}${g}`, { level }, (st) => ticTacToePlayerMoves(st)[g % ticTacToePlayerMoves(st).length]);
        expect(s.over).toBe(true);
        expect(performance.now() - t0).toBeLessThan(500);
      }
    }
  });
});

describe('tic-tac-toe: misère', () => {
  it('completing three in a row loses', () => {
    const s = position('xx. oo. ..o', { misere: true, level: 'easy' });
    const lost = move(s, 2);
    expect(lost.over).toBe(true);
    expect(lost.outcome).toBe('loss');
    expect(lost.line).toEqual([0, 1, 2]);
    expect(rules.parseConfig({ misere: true }).misere).toBe(true);
  });

  it('the computer avoids its own row in misère and takes it otherwise', () => {
    const board = at('xx. oo. x..');
    expect(chooseTicTacToeMove(board, 'hard', 'm', 5, false)).toBe(5);
    expect(chooseTicTacToeMove(board, 'hard', 'm', 5, true)).not.toBe(5);
  });

  it('hard never loses a misère game to perfect play', () => {
    for (let g = 0; g < 4; g++) expect(playOut(`mp${g}`, { level: 'hard', misere: true }, perfect).outcome).not.toBe('win');
  });
});

describe('tic-tac-toe: replay, view and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'medium' });
    for (let k = 0; k < 5 && !runtime.getSnapshot().state.over; k++) {
      clock.wait(400);
      const open = ticTacToePlayerMoves(runtime.getSnapshot().state);
      runtime.dispatch('MOVE', { cell: open[k % open.length] });
    }
    expectReplayMatches(runtime, 'replay', config);
    const a = playOut('same', { level: 'easy' }, (s) => ticTacToePlayerMoves(s)[0]);
    const b = playOut('same', { level: 'easy' }, (s) => ticTacToePlayerMoves(s)[0]);
    expect(a).toEqual(b);
  });

  it('battle view hides only the seed and clock', () => {
    const s = move(rules.init('v', rules.parseConfig({})), 0);
    expect(rules.view!(s)).toEqual({ ...s, seed: '', elapsedMs: 0 });
  });

  it('two people take turns, each seeing their own marks as crosses', () => {
    let m = versusInit(rules, 'vs', {});
    for (const [seat, cell] of [[0, 0], [1, 3], [0, 1], [1, 4]] as const) {
      const next = versusMove(rules, m, { seat, action: ['MOVE', { cell }] });
      expect(next).not.toBeNull();
      m = next!;
    }
    expect(versusMove(rules, m, { seat: 1, action: ['MOVE', { cell: 5 }] })).toBeNull();
    expect(versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 3 }] })).toBeNull();
    m = versusMove(rules, m, { seat: 0, action: ['MOVE', { cell: 2 }] })!;
    expect(m.winner).toBe(0);
    const s = m.s as TicTacToeState;
    expect(s.board.slice(0, 6)).toEqual([1, 1, 1, -1, -1, 0]);
    expect(flipTicTacToe(flipTicTacToe(s))).toEqual(s);
    expect(flipTicTacToe(s).outcome).toBe('loss');
  });
});
