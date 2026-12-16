import { describe, expect, it } from 'vitest';
import { versusInit, versusMove, versusView } from '@sagegames/engine';
import {
  chooseDominoPlay,
  DOMINO_TILES,
  dominoEndsFor,
  dominoesRules as rules,
  DominoesState,
  dominoOpener,
  dominoOptions,
  endCount,
  fivesPoints,
  fitsEnds,
  flipDominoes,
  handPips,
  hideDominoes,
  placeTile,
  playsFor,
} from '@sagegames/game-dominoes';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const tile = (a: number, b: number) => DOMINO_TILES.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
const act = (s: DominoesState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);

/** Your move for a simple player: the first play, else draw, pass or deal the next hand. */
function autoAction(s: DominoesState, seat: 0 | 1 = 0): [string, unknown] {
  const o = dominoOptions(s, seat);
  if (o.next) return ['NEXT', {}];
  if (o.plays.length) return ['PLAY', o.plays[0]];
  if (o.draw) return ['DRAW', {}];
  return ['PASS', {}];
}

function playGame(seed: string, config: Record<string, unknown>, pick?: (s: DominoesState) => [string, unknown]): DominoesState {
  let s = rules.init(seed, rules.parseConfig(config));
  for (let i = 0; i < 600 && !s.over; i++) {
    const [type, payload] = (pick ?? autoAction)(s);
    const next = act(s, type, payload);
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

describe('dominoes: setup', () => {
  it('has the 28 tiles of a double-six set and reads the config', () => {
    expect(DOMINO_TILES).toHaveLength(28);
    expect(DOMINO_TILES.reduce((n, [a, b]) => n + a + b, 0)).toBe(168);
    expect(rules.parseConfig({})).toEqual({ level: 'medium', draw: true, allFives: false, target: 100, youLead: false });
    expect(() => rules.parseConfig({ target: 70 })).toThrow();
    expect(() => rules.parseConfig({ level: 'expert' })).toThrow();
  });

  it('deals seven tiles each and leaves fourteen in the boneyard, all different', () => {
    const s = rules.init('deal', rules.parseConfig({ youLead: true }));
    expect(s.hands[0]).toHaveLength(7);
    expect(s.hands[1]).toHaveLength(7);
    expect(s.boneyard).toHaveLength(14);
    expect(new Set([...s.hands[0], ...s.hands[1], ...s.boneyard]).size).toBe(28);
  });

  it('the highest double opens the first hand, played by the computer when it holds it', () => {
    for (let g = 0; g < 12; g++) {
      const fresh = rules.init(`open${g}`, rules.parseConfig({ youLead: true }));
      const first = dominoOpener(fresh.hands);
      const s = rules.init(`open${g}`, rules.parseConfig({}));
      if (first.player === 0) {
        expect(s.line).toHaveLength(0);
        expect(dominoOptions(s, 0).plays).toEqual([{ tile: first.tile, end: 'right' }]);
      } else {
        expect(s.line[0].t).toBe(first.tile);
        expect(s.turn).toBe(0);
      }
    }
  });

  it('parses actions', () => {
    expect(rules.parseAction('PLAY', { tile: 3, end: 'left' })).toEqual({ type: 'PLAY', payload: { tile: 3, end: 'left' } });
    expect(rules.parseAction('PLAY', { tile: 28, end: 'left' })).toBeNull();
    expect(rules.parseAction('PLAY', { tile: 3, end: 'up' })).toBeNull();
    expect(rules.parseAction('DRAW', {})).toEqual({ type: 'DRAW', payload: {} });
    expect(rules.parseAction('FLIP', {})).toBeNull();
  });
});

describe('dominoes: the line', () => {
  it('joins tiles at matching ends, turning them to match', () => {
    let line = placeTile([], tile(3, 5), 'right');
    expect(line).toEqual([{ t: tile(3, 5), a: 3, b: 5 }]);
    line = placeTile(line, tile(5, 6), 'right');
    line = placeTile(line, tile(1, 3), 'left');
    expect(line.map((d) => [d.a, d.b])).toEqual([[1, 3], [3, 5], [5, 6]]);
    expect(fitsEnds(line, tile(1, 6))).toEqual(['left', 'right']);
    expect(fitsEnds(line, tile(2, 4))).toEqual([]);
  });

  it('counts the open ends for All fives, with a double at an end counting twice', () => {
    expect(endCount(placeTile([], tile(5, 5), 'right'))).toBe(10);
    let line = placeTile([], tile(2, 3), 'right');
    expect(fivesPoints(line)).toBe(5);
    line = placeTile(line, tile(3, 3), 'right');
    expect(endCount(line)).toBe(2 + 6);
    line = placeTile(line, tile(2, 4), 'left');
    expect(endCount(line)).toBe(4 + 6);
    expect(fivesPoints(line)).toBe(10);
  });

  it('lists a tile once when both ends show the same number', () => {
    const line = placeTile([], tile(4, 4), 'right');
    expect(playsFor([tile(4, 1)], line)).toEqual([{ tile: tile(4, 1), end: 'left' }]);
  });
});

describe('dominoes: playing', () => {
  it('plays your tile, then the computer replies', () => {
    const s = rules.init('p1', rules.parseConfig({ youLead: true }));
    const t = s.hands[0][0];
    const next = act(s, 'PLAY', { tile: t, end: 'right' });
    expect(next.moves).toBe(1);
    expect(next.line.some((d) => d.t === t)).toBe(true);
    expect(next.hands[0]).not.toContain(t);
    expect(next.plies).toBeGreaterThanOrEqual(2);
    expect(next.turn).toBe(0);
  });

  it('ignores illegal plays, draws and passes', () => {
    const s = rules.init('p2', rules.parseConfig({ youLead: true }));
    const notMine = s.hands[1][0];
    expect(act(s, 'PLAY', { tile: notMine, end: 'right' })).toBe(s);
    expect(act(s, 'DRAW')).toBe(s);
    expect(act(s, 'PASS')).toBe(s);
    expect(act(s, 'NEXT')).toBe(s);
    const after = act(s, 'PLAY', { tile: s.hands[0][0], end: 'right' });
    const ends = [after.line[0].a, after.line[after.line.length - 1].b];
    const misfit = after.hands[0].find((t) => !ends.includes(DOMINO_TILES[t][0]) && !ends.includes(DOMINO_TILES[t][1]));
    if (misfit !== undefined) expect(act(after, 'PLAY', { tile: misfit, end: 'left' })).toBe(after);
  });

  it('draw game: with nothing to play you draw until you can; block game: you pass', () => {
    const base = rules.init('d', rules.parseConfig({ youLead: true }));
    const line = placeTile([], tile(6, 6), 'right');
    const stuck: DominoesState = { ...base, line, hands: [[tile(0, 1), tile(1, 2)], [tile(6, 5), tile(0, 0)]], boneyard: [tile(2, 2), tile(6, 1)], opening: null };
    expect(dominoOptions(stuck, 0)).toMatchObject({ plays: [], draw: true, pass: false });
    const drew = act(stuck, 'DRAW');
    expect(drew.hands[0]).toContain(tile(6, 1));
    expect(drew.lacks[0]).toEqual([6]);
    expect(dominoEndsFor(drew, tile(6, 1))).toEqual(['left']);
    const block = { ...stuck, draw: false };
    expect(dominoOptions(block, 0)).toMatchObject({ draw: false, pass: true });
    const passed = act(block, 'PASS');
    expect(passed.log.some((e) => e.kind === 'pass' && e.by === 0)).toBe(true);
  });

  it('playing your last tile wins the hand and scores the pips left in the other hand', () => {
    const base = rules.init('w', rules.parseConfig({ youLead: true, target: 0 }));
    const s: DominoesState = { ...base, line: placeTile([], tile(3, 4), 'right'), hands: [[tile(4, 6)], [tile(5, 5), tile(1, 2)]], boneyard: [], opening: null };
    const won = act(s, 'PLAY', { tile: tile(4, 6), end: 'right' });
    expect(won.over).toBe(true);
    expect(won.outcome).toBe('win');
    expect(won.scores).toEqual([13, 0]);
    expect(won.lastHand).toMatchObject({ winner: 0, points: 13, reason: 'domino' });
    expect(rules.score(won)).toBeGreaterThan(0);
  });

  it('a blocked line goes to the lighter hand', () => {
    const base = rules.init('b', rules.parseConfig({ youLead: true, target: 0, draw: false }));
    // Every 6 but one is on the table: you pass, the computer can't play either.
    const s: DominoesState = { ...base, line: placeTile([], tile(6, 6), 'right'), hands: [[tile(0, 1)], [tile(2, 3), tile(4, 5)]], boneyard: [], opening: null };
    const blocked = act(s, 'PASS');
    expect(blocked.over).toBe(true);
    expect(blocked.lastHand).toMatchObject({ winner: 0, reason: 'block', points: 14 });
  });

  it('in a game to a target, hands carry on until someone reaches it', () => {
    const s = playGame('target', { target: 50 });
    expect(s.over).toBe(true);
    expect(Math.max(...s.scores)).toBeGreaterThanOrEqual(50);
    expect(s.outcome).toBe(s.scores[0] > s.scores[1] ? 'win' : s.scores[0] < s.scores[1] ? 'loss' : 'draw');
  });

  it('All fives scores the ends as you play, and a hand rounds to the nearest five', () => {
    const base = rules.init('f', rules.parseConfig({ youLead: true, allFives: true, target: 100 }));
    const s: DominoesState = { ...base, line: placeTile([], tile(4, 6), 'right'), hands: [[tile(6, 1), tile(0, 0)], [tile(3, 3), tile(3, 4)]], boneyard: [], opening: null };
    const five = act(s, 'PLAY', { tile: tile(6, 1), end: 'right' });
    // Ends 4 and 1 make five.
    expect(five.scores[0]).toBe(5);
    expect(five.best[0]).toBe(5);
    expect(five.log.some((e) => e.kind === 'score' && e.by === 0 && e.points === 5)).toBe(true);
    const last: DominoesState = { ...base, line: placeTile([], tile(2, 6), 'right'), hands: [[tile(6, 0)], [tile(6, 6), tile(0, 1)]], boneyard: [], opening: null };
    const won = act(last, 'PLAY', { tile: tile(6, 0), end: 'right' });
    // Ends 2 and 0 score nothing; the computer's 13 pips round to 15.
    expect(won.lastHand).toMatchObject({ winner: 0, points: 15 });
    expect(won.scores[0]).toBe(15);
    expect(won.phase).toBe('handOver');
    const dealt = act(won, 'NEXT');
    expect(dealt.hand).toBe(2);
    expect(dealt.line).toHaveLength(0);
    expect(dealt.leader).toBe(0);
  });

  it('reaching the target with an All fives score ends the game at once', () => {
    const base = rules.init('f3', rules.parseConfig({ youLead: true, allFives: true, target: 50 }));
    const s: DominoesState = { ...base, scores: [48, 10], line: placeTile([], tile(4, 6), 'right'), hands: [[tile(6, 1), tile(0, 0)], [tile(3, 3), tile(3, 4)]], boneyard: [], opening: null };
    const done = act(s, 'PLAY', { tile: tile(6, 1), end: 'right' });
    expect(done.over).toBe(true);
    expect(done.outcome).toBe('win');
    expect(done.lastHand?.reason).toBe('target');
  });

  it('after the computer wins a hand you deal the next one and it leads', () => {
    const base = rules.init('lead', rules.parseConfig({ youLead: true, target: 100, draw: false }));
    const s: DominoesState = { ...base, line: placeTile([], tile(6, 6), 'right'), hands: [[tile(0, 1), tile(5, 5)], [tile(6, 2)]], boneyard: [], opening: null };
    const after = act(s, 'PASS');
    expect(after.lastHand).toMatchObject({ winner: 1, points: 11, reason: 'domino' });
    expect(after.phase).toBe('handOver');
    expect(after.turn).toBe(0);
    const next = act(after, 'NEXT');
    expect(next.leader).toBe(1);
    expect(next.line).toHaveLength(1);
    expect(next.hands[1]).toHaveLength(6);
  });
});

describe('dominoes: the computer', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    it(`plays full games on ${level} without errors`, () => {
      for (const config of [{}, { draw: false }, { allFives: true }, { target: 0 }]) {
        const s = playGame(`full-${level}`, { level, ...config });
        expect(s.over).toBe(true);
        expect(handPips(s.hands[0])).toBeGreaterThanOrEqual(0);
      }
    });
  }

  it('a hard move takes well under 100 ms', () => {
    let worst = 0;
    for (let g = 0; g < 4; g++) {
      let s = rules.init(`speed${g}`, rules.parseConfig({ level: 'hard', allFives: g % 2 === 1, youLead: true }));
      for (let i = 0; i < 200 && !s.over; i++) {
        if (dominoOptions(s, 0).plays.length > 1) {
          const flipped = flipDominoes(s);
          const t0 = performance.now();
          chooseDominoPlay({ ...flipped, turn: 1 } as DominoesState, 1);
          worst = Math.max(worst, performance.now() - t0);
        }
        const [type, payload] = autoAction(s);
        s = act(s, type, payload);
      }
    }
    console.info(`dominoes: slowest hard move ${worst.toFixed(1)} ms`);
    expect(worst).toBeLessThan(100);
  });

  it('hard beats easy over a few seeded games', () => {
    let hardPoints = 0;
    let easyPoints = 0;
    for (let g = 0; g < 6; g++) {
      // "You" are played by the easy computer's choice; the rules' computer is on hard.
      const s = playGame(`hve${g}`, { level: 'hard', target: 100 }, (st) => {
        const o = dominoOptions(st, 0);
        if (o.plays.length > 1) return ['PLAY', chooseDominoPlay({ ...flipDominoes(st), level: 'easy' }, 1)];
        return autoAction(st);
      });
      hardPoints += s.scores[1];
      easyPoints += s.scores[0];
    }
    expect(hardPoints).toBeGreaterThan(easyPoints);
  });
});

describe('dominoes: switches', () => {
  const seeds = ['a', 'b', 'c', 'd', 'e', 'f'];
  it('draw off never draws from the boneyard; draw on does', () => {
    for (const seed of seeds) expect(playGame(seed, { draw: false, target: 50 }).log.some((e) => e.kind === 'draw')).toBe(false);
    expect(seeds.some((seed) => playGame(seed, { draw: true, target: 0 }).boneyard.length < 14)).toBe(true);
  });

  it('All fives off never scores during a hand; on, it does', () => {
    for (const seed of seeds) expect(playGame(seed, { allFives: false, target: 0 }).log.some((e) => e.kind === 'score')).toBe(false);
    expect(seeds.some((seed) => playGame(seed, { allFives: true, target: 0 }).log.some((e) => e.kind === 'score'))).toBe(true);
  });

  it('one hand or a target', () => {
    for (const seed of seeds) expect(playGame(seed, { target: 0 }).hand).toBe(1);
    expect(seeds.some((seed) => playGame(seed, { target: 150 }).hand > 1)).toBe(true);
  });
});

describe('dominoes: replay, views and two players', () => {
  it('is deterministic and replays identically on the server', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard', allFives: true });
    for (let i = 0; i < 400 && !runtime.getSnapshot().over; i++) {
      clock.wait(300);
      const [type, payload] = autoAction(runtime.getSnapshot().state as DominoesState);
      runtime.dispatch(type, payload);
    }
    expectReplayMatches(runtime, seed, config);
    expect(playGame('same', {})).toEqual(playGame('same', {}));
  });

  it('the view hides the computer’s tiles, the boneyard and the seed', () => {
    const s = act(rules.init('v', rules.parseConfig({ youLead: true })), 'PLAY', { tile: rules.init('v', rules.parseConfig({ youLead: true })).hands[0][0], end: 'right' });
    const v = rules.view!(s);
    expect(v.hands[1].every((t) => t === -1)).toBe(true);
    expect(v.boneyard.every((t) => t === -1)).toBe(true);
    expect(v.hands[0]).toEqual(s.hands[0]);
    expect(v.seed).toBe('');
    expect(v.log.filter((e) => e.kind === 'draw' && e.by === 1).every((e) => e.tile === -1)).toBe(true);
    expect(hideDominoes(s).line).toEqual(s.line);
    expect(rules.soloRanked).toBe(false);
  });

  it('two people can play a whole game, each seeing only their own tiles', () => {
    let match = versusInit(rules, 'vs', rules.parseConfig({ ...rules.versus!.config, target: 50 }));
    for (let i = 0; i < 800 && match.winner === null; i++) {
      const seat = match.turn;
      const seen = versusView(rules, match, seat) as DominoesState;
      expect(seen.hands[1].every((t) => t === -1)).toBe(true);
      const [type, payload] = autoAction(seen);
      const next = versusMove(rules, match, { seat, action: [type, payload] });
      expect(next).not.toBeNull();
      match = next!;
    }
    expect(match.winner).not.toBeNull();
    const s = match.s as DominoesState;
    expect(flipDominoes(flipDominoes(s))).toEqual(s);
  });
});
