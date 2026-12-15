import { describe, expect, it } from 'vitest';
import {
  PEG_CENTRE,
  PEG_HINT_COST,
  PEG_JUMP_POINTS,
  PEG_LEVEL_BONUS,
  PEG_SOLVE_BONUS,
  PEG_WORKED_GAMES,
  pegCount,
  pegHoles,
  pegIsSolved,
  pegLegalJumps,
  pegPossibleEnds,
  pegSolitaireRules as rules,
  PegSolitaireState,
  pegSolve,
  pegTargetsFrom,
} from '@sagegames/game-peg-solitaire';
import { expectReplayMatches, startGame } from '../../../test/support/harness';

const init = (seed: string, config: Record<string, unknown> = {}) => rules.init(seed, rules.parseConfig(config));
const act = (s: PegSolitaireState, type: string, payload: unknown = {}, t = 1000) => {
  const a = rules.parseAction(type, payload);
  return a ? rules.reduce(s, a, t) : s;
};
const LEVELS = ['easy', 'medium', 'hard'] as const;
const BOARDS = ['english', 'european'] as const;

/** Play the puzzle's own hidden solution; every jump must be legal when played. */
function playKnown(s: PegSolitaireState): PegSolitaireState {
  for (const [from, to] of s.known) {
    const next = act(s, 'JUMP', { from, to });
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

/** Random legal jumps (a fixed pattern) until stuck or `max` jumps. */
function wander(s: PegSolitaireState, salt: number, max = 99): PegSolitaireState {
  for (let k = 0; k < max; k++) {
    const legal = pegLegalJumps(s);
    if (!legal.length || s.completed) break;
    const j = legal[(salt * 7 + k * 5) % legal.length];
    s = act(s, 'JUMP', { from: j.from, to: j.to });
  }
  return s;
}

describe('peg solitaire boards', () => {
  it('the English cross has 33 holes and the European board 37', () => {
    expect(pegHoles('english')).toHaveLength(33);
    expect(pegHoles('european')).toHaveLength(37);
    expect(pegHoles('english')).toContain(PEG_CENTRE);
  });

  it('every worked full-board game is legal and ends with one peg where it says', () => {
    for (const game of PEG_WORKED_GAMES) {
      const cells = Array.from({ length: 49 }, (_, i) => (pegHoles(game.board).includes(i) ? 1 : -1));
      cells[game.start] = 0;
      for (const [from, to] of game.moves) {
        const over = (from + to) / 2;
        expect([cells[from], cells[over], cells[to]]).toEqual([1, 1, 0]);
        cells[from] = 0;
        cells[over] = 0;
        cells[to] = 1;
      }
      expect(pegCount(cells)).toBe(1);
      expect(cells[game.end]).toBe(1);
      if (game.toMark && game.board === 'english') expect(game.end).toBe(PEG_CENTRE);
    }
  });

  it('the class signature rules out impossible finishes (no European full board ends in the centre)', () => {
    for (const hole of pegHoles('european')) {
      const cells = Array.from({ length: 49 }, (_, i) => (pegHoles('european').includes(i) ? 1 : -1));
      cells[hole] = 0;
      expect(pegPossibleEnds('european', cells, [PEG_CENTRE])).toEqual([]);
    }
    const english = Array.from({ length: 49 }, (_, i) => (pegHoles('english').includes(i) ? 1 : -1));
    english[PEG_CENTRE] = 0;
    expect(pegPossibleEnds('english', english, [PEG_CENTRE])).toEqual([PEG_CENTRE]);
  });
});

describe('peg solitaire puzzles', () => {
  it('every puzzle on every level, board and switch can be finished (its own solution plays to the end)', () => {
    for (const level of LEVELS)
      for (const board of BOARDS)
        for (const onMark of [true, false])
          for (let i = 0; i < 10; i++) {
            const s = init(`solve-${level}-${board}-${onMark}-${i}`, { level, board, onMark });
            const end = playKnown(s);
            expect(end.completed).toBe(true);
            expect(pegCount(end.cells)).toBe(1);
            if (onMark) expect(end.cells[s.mark!]).toBe(1);
            else expect(s.mark).toBeNull();
            expect(end.score).toBe((s.startPegs - 1) * PEG_JUMP_POINTS + PEG_SOLVE_BONUS + PEG_LEVEL_BONUS[level]);
          }
  });

  it('the solver confirms generated puzzles on its own', () => {
    for (const level of ['easy', 'medium'] as const)
      for (const board of BOARDS)
        for (let i = 0; i < 6; i++) {
          const s = init(`search-${level}-${board}-${i}`, { level, board, onMark: i % 2 === 0 });
          const found = pegSolve(s.board, s.cells, s.mark === null ? null : [s.mark], 2_000_000);
          expect(found.result).toBe('solved');
          let t = s;
          for (const [from, to] of found.path) t = act(t, 'JUMP', { from, to });
          expect(t.completed).toBe(true);
        }
  });

  it('level sets the size: a few pegs, more pegs, the full board', () => {
    for (const board of BOARDS) {
      const easy = init('size', { level: 'easy', board });
      const medium = init('size', { level: 'medium', board });
      const hard = init('size', { level: 'hard', board });
      expect(easy.startPegs).toBeGreaterThanOrEqual(8);
      expect(easy.startPegs).toBeLessThanOrEqual(10);
      expect(medium.startPegs).toBeGreaterThanOrEqual(16);
      expect(medium.startPegs).toBeLessThanOrEqual(19);
      expect(hard.startPegs).toBe(pegHoles(board).length - 1);
    }
  });

  it('is deterministic per seed, and seeds vary the puzzle', () => {
    expect(init('same')).toEqual(init('same'));
    expect(init('same').cells).not.toEqual(init('other').cells);
    const starts = new Set<number>();
    for (let i = 0; i < 30; i++) starts.add(init(`start-${i}`, { level: 'hard', onMark: false }).cells.indexOf(0));
    expect(starts.size).toBeGreaterThan(5);
  });
});

describe('peg solitaire moves', () => {
  it('a jump takes the peg jumped over; bad jumps change nothing', () => {
    const s = init('moves', { level: 'hard', onMark: true });
    const [from, to] = s.known[0];
    const over = (from + to) / 2;
    const next = act(s, 'JUMP', { from, to });
    expect(next.cells[from]).toBe(0);
    expect(next.cells[over]).toBe(0);
    expect(next.cells[to]).toBe(1);
    expect(next.history).toHaveLength(1);
    expect(next.score).toBe(PEG_JUMP_POINTS);
    expect(act(next, 'JUMP', { from, to })).toBe(next); // from is empty now
    expect(act(s, 'JUMP', { from: 0, to: 2 })).toBe(s); // off the board
    const peg = s.cells.findIndex((v, i) => v === 1 && pegTargetsFrom(s, i).length === 0);
    expect(act(s, 'JUMP', { from: peg, to: peg + 2 })).toBe(s);
    expect(rules.parseAction('JUMP', { from: 3, to: 3 })).toBeNull();
    expect(rules.parseAction('JUMP', { from: -1, to: 3 })).toBeNull();
    expect(rules.parseAction('JUMP', { from: 1, to: 60 })).toBeNull();
    expect(rules.parseAction('JUMP', 'x')).toBeNull();
    expect(rules.parseAction('FLY', {})).toBeNull();
  });

  it('undo puts the peg back, keeps the known way, and costs a little', () => {
    const s = init('undo', { level: 'medium' });
    expect(act(s, 'UNDO')).toBe(s);
    const [from, to] = s.known[0];
    const one = act(s, 'JUMP', { from, to });
    expect(one.known).toEqual(s.known.slice(1));
    const back = act(one, 'UNDO');
    expect(back.cells).toEqual(s.cells);
    expect(back.known).toEqual(s.known);
    expect(back.undos).toBe(1);
    expect(back.score).toBe(0);
  });

  it('a hint gives the next jump of a way that works; the solver finds one after a detour', () => {
    const s = init('hint', { level: 'medium' });
    const h = act(s, 'HINT');
    expect(h.hint).toEqual({ kind: 'jump', from: s.known[0][0], to: s.known[0][1] });
    expect(h.hintsUsed).toBe(1);
    // Leave the known path, then ask again: the solver has to work it out.
    let off = s;
    for (const j of pegLegalJumps(s)) {
      if (j.from === s.known[0][0] && j.to === s.known[0][1]) continue;
      const t = act(s, 'JUMP', { from: j.from, to: j.to });
      if (pegSolve(t.board, t.cells, t.mark === null ? null : [t.mark], 2_000_000).result === 'solved') {
        off = t;
        break;
      }
    }
    expect(off).not.toBe(s);
    expect(off.known).toEqual([]);
    const hinted = act(off, 'HINT');
    expect(hinted.hint?.kind).toBe('jump');
    let t = hinted;
    for (const [from, to] of hinted.known) t = act(t, 'JUMP', { from, to });
    expect(t.completed).toBe(true);
    expect(t.score).toBe((s.startPegs - 1) * PEG_JUMP_POINTS + PEG_SOLVE_BONUS + PEG_LEVEL_BONUS.medium - PEG_HINT_COST);
  });

  it('when no way is left, the hint says how many jumps to undo to get back on track', () => {
    for (let salt = 0; salt < 30; salt++) {
      const s = wander(init(`stuck-${salt}`, { level: 'easy' }), salt);
      if (s.completed) continue;
      expect(s.stuck).toBe(true);
      expect(rules.isOver(s)).toBe(false);
      const h = act(s, 'HINT');
      expect(h.hint?.kind).toBe('undo');
      if (h.hint?.kind !== 'undo') return;
      expect(h.hint.lost).toBe(true);
      let back = h;
      for (let k = 0; k < h.hint.count; k++) back = act(back, 'UNDO');
      expect(back.known.length).toBeGreaterThan(0);
      expect(playKnown(back).completed).toBe(true);
      const ended = act(s, 'END');
      expect(ended.ended).toBe(true);
      expect(rules.isOver(ended)).toBe(true);
      expect(act(ended, 'UNDO')).toBe(ended);
      return;
    }
    throw new Error('no stuck game found');
  });

  it('a hint on the full board stays fast, wherever the player has wandered', () => {
    let slowest = 0;
    act(wander(init('warm', { level: 'hard' }), 1, 6), 'HINT'); // warm the JIT up first
    for (const board of BOARDS)
      for (let g = 0; g < 10; g++) {
        const s = wander(init(`fast-${board}-${g}`, { level: 'hard', board, onMark: g % 2 === 0 }), g, (g * 3) % 20);
        // Best of three, so a pause from another test file running alongside doesn't count.
        let best = Infinity;
        let h = s;
        for (let k = 0; k < 3; k++) {
          const t = performance.now();
          h = act(s, 'HINT');
          best = Math.min(best, performance.now() - t);
        }
        slowest = Math.max(slowest, best);
        expect(h.hint).not.toBeNull();
      }
    expect(slowest).toBeLessThan(100);
  });
});

describe('peg solitaire switches and end of game', () => {
  it('switch: finish on the mark: one peg elsewhere is not a win', () => {
    const marked = init('mark', { level: 'easy', onMark: true });
    expect(marked.mark).toBe(PEG_CENTRE);
    const lone = marked.cells.map((v) => (v === 1 ? 0 : v));
    lone[PEG_CENTRE + 1] = 1;
    expect(pegIsSolved(lone, marked.mark)).toBe(false);
    expect(pegIsSolved(lone, null)).toBe(true);
    const free = init('mark', { level: 'easy', onMark: false });
    expect(free.mark).toBeNull();
    // The European full board can't end in the centre, so its mark is the far hole of the worked game.
    const euro = init('mark', { level: 'hard', board: 'european', onMark: true });
    expect(euro.mark).not.toBe(PEG_CENTRE);
    expect(playKnown(euro).cells[euro.mark!]).toBe(1);
  });

  it('rule set: the board option changes the holes', () => {
    const e = init('board', { level: 'hard', board: 'english' });
    const f = init('board', { level: 'hard', board: 'european' });
    expect(e.cells.filter((v) => v >= 0)).toHaveLength(33);
    expect(f.cells.filter((v) => v >= 0)).toHaveLength(37);
  });

  it('options and config parsing', () => {
    expect(rules.options!.map((o) => o.key)).toEqual(['level', 'board', 'onMark']);
    expect(rules.parseConfig({})).toEqual({ level: 'medium', board: 'english', onMark: true });
    expect(() => rules.parseConfig({ board: 'triangle' })).toThrow();
    expect(() => rules.parseConfig({ onMark: 'yes' })).toThrow();
  });

  it('view hides the known solutions and the seed; solo play is unranked', () => {
    const s = act(init('view'), 'JUMP', { from: init('view').known[0][0], to: init('view').known[0][1] });
    const v = rules.view!(s);
    expect(v.known).toEqual([]);
    expect(v.history.every((h) => h.known.length === 0)).toBe(true);
    expect(v.seed).toBe('');
    expect(v.cells).toEqual(s.cells);
    expect(rules.soloRanked).toBe(false);
  });

  it('a whole full-board game replays identically and earns its badges', () => {
    const seed = 'replay';
    const { runtime, clock, config } = startGame(rules, seed, { level: 'hard', onMark: true });
    const known = runtime.getSnapshot().state.known;
    for (const [from, to] of known) {
      clock.wait(500);
      runtime.dispatch('JUMP', { from, to });
    }
    expect(runtime.getSnapshot().over).toBe(true);
    const out = expectReplayMatches(runtime, seed, config);
    expect(out.result.solved).toBe(true);
    expect(out.result.pegsLeft).toBe(1);
    const earned = (id: string) => rules.achievements!.find((a) => a.id === id)!.earned(out.result, out.score);
    for (const id of ['peg_last_one', 'peg_clean', 'peg_full_board', 'peg_bullseye']) expect(earned(id)).toBe(true);
  });

  it('random play with hints and undos stays consistent and replays identically', () => {
    for (const board of BOARDS) {
      const seed = `random-${board}`;
      const { runtime, clock, config } = startGame(rules, seed, { level: 'medium', board });
      for (let k = 0; k < 80 && !runtime.getSnapshot().over; k++) {
        clock.wait(200);
        const s = runtime.getSnapshot().state;
        const legal = pegLegalJumps(s);
        if (k % 9 === 4) runtime.dispatch('HINT', {});
        else if (k % 11 === 7 || !legal.length) runtime.dispatch('UNDO', {});
        else runtime.dispatch('JUMP', { from: legal[k % legal.length].from, to: legal[k % legal.length].to });
      }
      runtime.dispatch('END', {});
      const out = expectReplayMatches(runtime, seed, config);
      expect(out.score).toBeGreaterThanOrEqual(0);
    }
  });
});
