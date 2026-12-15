import { beforeAll, describe, expect, it } from 'vitest';
import { versusInit, versusMove, versusView, VersusMatch } from '@sagegames/engine';
import { preloadDictionary } from '@sagegames/game-word-rush';
import {
  checkWordGridPlay,
  chooseWordGridMove,
  flipWordGrid,
  isWordGridWord,
  WORD_GRID_CENTRE,
  WORD_GRID_FULL_RACK_BONUS,
  WORD_GRID_LETTERS,
  WORD_GRID_PREMIUMS,
  wordGridCandidates,
  wordGridRules as rules,
  WordGridState,
  wordGridTileCount,
  WordGridAction,
} from '@sagegames/game-word-grid';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

beforeAll(() => preloadDictionary());

const start = (seed = 'g1', config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
/** A game with the racks the test wants. */
const withRacks = (you: string, cpu: string, config: Record<string, unknown> = {}): WordGridState => ({ ...start('fixed', config), racks: [you.split(''), cpu.split('')] });
const act = (s: WordGridState, type: string, payload: unknown) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, 0) : s;
};
/** Lay rack tiles at cells, in rack order. */
const play = (s: WordGridState, cells: number[], indexes = cells.map((_, i) => i)) => act(s, 'PLAY', { tiles: cells.map((cell, i) => ({ cell, index: indexes[i] })) });
const across = (row: number, col: number, n: number) => Array.from({ length: n }, (_, i) => row * 15 + col + i);
const down = (row: number, col: number, n: number) => Array.from({ length: n }, (_, i) => (row + i) * 15 + col);

describe('word grid: setup', () => {
  it('defaults to medium with wild tiles and hidden racks, and rejects bad config', () => {
    expect(rules.parseConfig({})).toEqual({ level: 'medium', wildTiles: true, openRacks: false });
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
    expect(() => rules.parseConfig({ wildTiles: 'yes' })).toThrow();
  });

  it('deals seven tiles each from a full bag of its own letter mix', () => {
    const s = start();
    expect(s.racks[0]).toHaveLength(7);
    expect(s.racks[1]).toHaveLength(7);
    expect(s.bag.length + 14).toBe(wordGridTileCount(true));
    expect(wordGridTileCount(true)).toBe(102);
    const all = [...s.bag, ...s.racks[0], ...s.racks[1]];
    for (const [letter, [count]] of Object.entries(WORD_GRID_LETTERS)) expect(all.filter((t) => t === letter).length).toBe(count);
    expect(all.filter((t) => t === '*').length).toBe(2);
    expect(start('same')).toEqual(start('same'));
    expect(start('a').racks).not.toEqual(start('b').racks);
  });

  it('has a symmetric premium layout with the centre doubling the word', () => {
    expect(WORD_GRID_PREMIUMS[WORD_GRID_CENTRE]).toBe('W2');
    for (let cell = 0; cell < 225; cell++) {
      const r = Math.floor(cell / 15);
      const c = cell % 15;
      expect(WORD_GRID_PREMIUMS[cell]).toBe(WORD_GRID_PREMIUMS[r * 15 + (14 - c)]);
      expect(WORD_GRID_PREMIUMS[cell]).toBe(WORD_GRID_PREMIUMS[(14 - r) * 15 + c]);
    }
    const count = (p: string) => WORD_GRID_PREMIUMS.filter((x) => x === p).length;
    expect(count('W3')).toBeGreaterThan(4);
    expect(count('L2')).toBeGreaterThan(count('W3'));
  });

  it('accepts two-letter words from its own list and longer ones from the word list', () => {
    expect(isWordGridWord('at')).toBe(true);
    expect(isWordGridWord('qz')).toBe(false);
    expect(isWordGridWord('cat')).toBe(true);
    expect(isWordGridWord('xqzv')).toBe(false);
    expect(isWordGridWord('a')).toBe(false);
  });

  it('parses plays, swaps and passes and rejects anything else', () => {
    expect(rules.parseAction('PASS', {})).toEqual({ type: 'PASS', payload: {} });
    expect(rules.parseAction('PLAY', { tiles: [{ cell: 112, index: 0 }] })).toEqual({ type: 'PLAY', payload: { tiles: [{ cell: 112, index: 0 }] } });
    expect(rules.parseAction('PLAY', { tiles: [] })).toBeNull();
    expect(rules.parseAction('PLAY', { tiles: [{ cell: 225, index: 0 }] })).toBeNull();
    expect(rules.parseAction('PLAY', { tiles: [{ cell: 1, index: 7 }] })).toBeNull();
    expect(rules.parseAction('PLAY', { tiles: [{ cell: 1, index: 0, letter: 'AB' }] })).toBeNull();
    expect(rules.parseAction('EXCHANGE', { tiles: [0, 2] })).toEqual({ type: 'EXCHANGE', payload: { tiles: [0, 2] } });
    expect(rules.parseAction('EXCHANGE', { tiles: [-1] })).toBeNull();
    expect(rules.parseAction('JUMP', { tiles: [0] })).toBeNull();
  });
});

describe('word grid: plays', () => {
  it('scores the first word through the centre with its premium squares, and the computer replies', () => {
    const s = withRacks('catxxxx', 'eeeeeee');
    // Row 8 (index 7): C on a double letter, A on the centre (double word), T on a double letter.
    const check = checkWordGridPlay(s.board, s.wild, [
      { cell: 111, letter: 'c', wild: false },
      { cell: 112, letter: 'a', wild: false },
      { cell: 113, letter: 't', wild: false },
    ]);
    expect(check).toMatchObject({ ok: true, points: (3 * 2 + 1 + 1 * 2) * 2, bonus: 0 });
    const next = play(s, across(7, 6, 3));
    expect(next.scores[0]).toBe(18);
    expect(next.board.slice(111, 114).join('')).toBe('cat');
    expect(next.racks[0]).toHaveLength(7);
    expect(next.moves).toBe(1);
    expect(next.plies).toBe(2);
    expect(next.lastTurns[0]).toMatchObject({ by: 'you', kind: 'play', words: ['cat'], points: 18 });
    expect(next.lastTurns[1].by).toBe('cpu');
  });

  it('rejects a first word off the centre, tiles out of line, gaps and non-words', () => {
    const s = withRacks('catsxxx', 'eeeeeee');
    expect(play(s, across(0, 0, 3))).toBe(s);
    expect(play(s, [111, 112, 128])).toBe(s);
    expect(play(s, [110, 112, 113])).toBe(s);
    const bad = withRacks('xqzvxxx', 'eeeeeee');
    expect(play(bad, across(7, 6, 3))).toBe(bad);
    expect(checkWordGridPlay(bad.board, bad.wild, [{ cell: 112, letter: 'x', wild: false }])).toEqual({ ok: false, problem: 'too_short' });
    // The same rack tile twice, and a tile not on the rack.
    expect(act(s, 'PLAY', { tiles: [{ cell: 112, index: 0 }, { cell: 113, index: 0 }] })).toBe(s);
    const short: WordGridState = { ...s, racks: [['c', 'a'], s.racks[1]] };
    expect(act(short, 'PLAY', { tiles: [{ cell: 112, index: 5 }] })).toBe(short);
  });

  it('later words must join the board, and every cross word counts', () => {
    let s = withRacks('catxxxx', 'eeeeeee');
    s = { ...s, board: s.board.slice() };
    s.board[111] = 'c';
    s.board[112] = 'a';
    s.board[113] = 't';
    s = { ...s, racks: [['o', 'n', 'x', 'x', 'x', 'x', 'x'], s.racks[1]] };
    // Far from the word: not connected.
    expect(play(s, across(0, 0, 2))).toBe(s);
    expect(checkWordGridPlay(s.board, s.wild, [{ cell: 0, letter: 'o', wild: false }, { cell: 1, letter: 'n', wild: false }])).toEqual({ ok: false, problem: 'not_connected' });
    // O under A and N under T: "ao" and "tn" down are not words.
    const crossBad = checkWordGridPlay(s.board, s.wild, [{ cell: 127, letter: 'o', wild: false }, { cell: 128, letter: 'n', wild: false }]);
    expect(crossBad).toMatchObject({ ok: false, problem: 'not_a_word' });
    // O under T makes "to" down.
    const to = checkWordGridPlay(s.board, s.wild, [{ cell: 128, letter: 'o', wild: false }]);
    expect(to.ok && to.words.map((w) => w.word)).toEqual(['to']);
    // ON across with the O under T: "on" across and "to" down both score.
    const both = checkWordGridPlay(s.board, s.wild, [{ cell: 128, letter: 'o', wild: false }, { cell: 129, letter: 'n', wild: false }]);
    expect(both.ok && both.words.map((w) => w.word).sort()).toEqual(['on', 'to']);
  });

  it('gives the bonus for using all seven tiles', () => {
    const s = withRacks('readingx'.slice(0, 7), 'eeeeeee');
    const next = play(s, across(7, 4, 7));
    expect(next.fullRacks[0]).toBe(1);
    expect(next.lastTurns[0].points).toBeGreaterThan(WORD_GRID_FULL_RACK_BONUS);
    expect(next.lastTurns[0].words).toEqual(['reading']);
  });

  it('a wild tile stands for the letter chosen and is worth nothing', () => {
    const s = withRacks('c*txxxx', 'eeeeeee');
    expect(act(s, 'PLAY', { tiles: [{ cell: 111, index: 0 }, { cell: 112, index: 1 }, { cell: 113, index: 2 }] })).toBe(s);
    const next = act(s, 'PLAY', { tiles: [{ cell: 111, index: 0 }, { cell: 112, index: 1, letter: 'a' }, { cell: 113, index: 2 }] });
    expect(next.board[112]).toBe('a');
    expect(next.wild).toContain(112);
    expect(next.scores[0]).toBe((3 * 2 + 0 + 1 * 2) * 2);
  });
});

describe('word grid: swaps, passes and the end', () => {
  it('swaps tiles with the bag only while it holds seven', () => {
    const s = start('swap');
    const next = act(s, 'EXCHANGE', { tiles: [0, 1, 2] });
    expect(next.moves).toBe(1);
    expect(next.racks[0]).toHaveLength(7);
    expect(next.bag.length).toBe(s.bag.length - (next.lastTurns[1].kind === 'play' ? next.lastTurns[1].tiles!.length : 0));
    expect(next.lastTurns[0]).toMatchObject({ by: 'you', kind: 'exchange', count: 3 });
    const low = { ...s, bag: s.bag.slice(0, 6) };
    expect(act(low, 'EXCHANGE', { tiles: [0] })).toBe(low);
    expect(act(s, 'EXCHANGE', { tiles: [0, 0] })).toBe(s);
  });

  it('six scoreless turns in a row end the game, with tiles left counted against each player', () => {
    let s = withRacks('qqqqqqq', 'qqqqqqq');
    s = { ...s, bag: [] };
    for (let i = 0; i < 3 && !s.over; i++) s = act(s, 'PASS', {});
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('scoreless');
    expect(s.scores).toEqual([-70, -70]);
    expect(s.outcome).toBe('draw');
  });

  it('going out with the bag empty ends the game and wins the other rack’s value', () => {
    let s = withRacks('at', 'qz');
    s = { ...s, bag: [], board: s.board.slice() };
    s.board[112] = 'c';
    // "cat" across from the centre uses both tiles.
    const next = play(s, [113, 114]);
    expect(next.over).toBe(true);
    expect(next.endReason).toBe('out_of_tiles');
    expect(next.finalAdjust).toEqual([20, -20]);
    expect(next.outcome).toBe('win');
    expect(rules.score(next)).toBeGreaterThan(next.scores[0]);
    expect(rules.result(next)).toMatchObject({ outcome: 'win', points: next.scores[0] });
    expect(rules.progress(next)).toBe(1);
    expect(act(next, 'PASS', {})).toBe(next);
  });
});

describe('word grid: the computer', () => {
  it('finds only legal plays with the cross-checks', () => {
    let s = withRacks('catsxxx', 'eeeeeee');
    s = { ...s, board: s.board.slice() };
    for (const [i, ch] of [...'stone'].entries()) s.board[110 + i] = ch;
    const found = wordGridCandidates(s.board, s.wild, ['r', 'a', 't', 'e', 's', 'o', 'n']);
    expect(found.length).toBeGreaterThan(20);
    for (const c of found.slice(0, 200)) expect(checkWordGridPlay(s.board, s.wild, c.tiles).ok).toBe(true);
  });

  it('plays full games at every level, legally and in time', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let s = start(`full-${level}`, { level });
      let slowest = 0;
      for (let k = 0; k < 80 && !s.over; k++) {
        const a = chooseWordGridMove(s, 0, 'medium');
        const t0 = performance.now();
        const next = rules.reduce(s, a, 0);
        slowest = Math.max(slowest, performance.now() - t0);
        expect(next).not.toBe(s);
        s = next;
      }
      expect(s.over).toBe(true);
      // Hard looks at up to about 1.4 million steps; a few hundred ms is the aim on a quiet machine.
      // The bound is loose so a busy parallel test run doesn't make it flaky.
      expect(slowest).toBeLessThan(level === 'hard' ? 4000 : 3000);
    }
  });

  it('easy loses to hard over a few seeded games', () => {
    let hardWins = 0;
    for (let g = 0; g < 3; g++) {
      let s = start(`duel-${g}`, { level: 'hard' });
      for (let k = 0; k < 80 && !s.over; k++) s = rules.reduce(s, chooseWordGridMove(s, 0, 'easy'), 0);
      if (s.outcome === 'loss') hardWins++;
    }
    expect(hardWins).toBe(3);
  });

  it('is deterministic and replays identically on the server', () => {
    const { runtime, clock, config } = startGame(rules, 'replay', { level: 'easy' });
    for (let k = 0; k < 6 && !runtime.getSnapshot().over; k++) {
      clock.wait(1000);
      const a = chooseWordGridMove(runtime.getSnapshot().state as WordGridState, 0, 'easy');
      runtime.dispatch(a.type, a.payload);
    }
    expectReplayMatches(runtime, 'replay', config);
  });
});

describe('word grid: switches and views', () => {
  it('without wild tiles the bag holds none', () => {
    const s = start('nw', { wildTiles: false });
    expect([...s.bag, ...s.racks[0], ...s.racks[1]]).not.toContain('*');
    expect(s.bag.length + 14).toBe(100);
  });

  it('hides the computer’s rack, the bag and the seed unless the racks are open', () => {
    const s = start('v');
    const v = rules.view!(s);
    expect(v.seed).toBe('');
    expect(v.racks[0]).toEqual(s.racks[0]);
    expect(v.racks[1]).toEqual(['', '', '', '', '', '', '']);
    expect(v.bag.every((t) => t === '')).toBe(true);
    expect(v.bag.length).toBe(s.bag.length);
    const open = start('v', { openRacks: true });
    expect(rules.view!(open).racks[1]).toEqual(open.racks[1]);
    expect(rules.soloRanked).toBe(false);
  });

  it('two people take turns, each seeing only their own rack', () => {
    const move = (m: VersusMatch, seat: 0 | 1, a: WordGridAction) => versusMove(rules, m, { seat, action: [a.type, a.payload] });
    let m = versusInit(rules, 'vs', rules.parseConfig({}));
    expect(m.turn).toBe(0);
    const s0 = versusView(rules, m, 0) as WordGridState;
    expect(s0.racks[1].every((t) => t === '')).toBe(true);
    const first = chooseWordGridMove(m.s as WordGridState, 0, 'medium');
    expect(move(m, 1, first)).toBeNull();
    m = move(m, 0, first)!;
    expect(m.turn).toBe(1);
    const s1 = versusView(rules, m, 1) as WordGridState;
    expect(s1.scores[1]).toBeGreaterThan(0);
    expect(s1.racks[0].every((t) => t !== '')).toBe(true);
    expect(s1.racks[1].every((t) => t === '')).toBe(true);
    m = move(m, 1, { type: 'PASS', payload: {} })!;
    expect(m.turn).toBe(0);
    const s = m.s as WordGridState;
    expect(flipWordGrid(flipWordGrid(s))).toEqual(s);
  });
});
