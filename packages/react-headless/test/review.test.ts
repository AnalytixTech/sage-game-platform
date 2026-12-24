import { describe, expect, it } from 'vitest';
import { wordSearchRules, WordSearchState } from '@sagegames/game-word-search';
import {
  defaultLabels,
  definedWordAt,
  emptySelection,
  GridCell,
  findWordPath,
  gridColumns,
  snapToLine,
  initialReview,
  launcherView,
  reviewReducer,
  reviewStat,
  reviewTitle,
  SelectionContext,
  SelectionEffect,
  SelectionState,
  selectionStep,
} from '@sagegames/react-headless';

describe('review state machine', () => {
  it('goes none → review → continued, and reset starts over', () => {
    let s = reviewReducer(initialReview, { type: 'continue' });
    expect(s).toEqual(initialReview); // nothing to continue from
    s = reviewReducer(s, { type: 'ended', reason: 'timeout' });
    expect(s).toEqual({ stage: 'review', reason: 'timeout' });
    s = reviewReducer(s, { type: 'ended', reason: 'quit' });
    expect(s.reason).toBe('timeout'); // only the first end counts
    s = reviewReducer(s, { type: 'continue' });
    expect(s.stage).toBe('continued');
    expect(reviewReducer(s, { type: 'reset' })).toEqual(initialReview);
  });

  it('keeps the verification phases behind the review until Continue', () => {
    const review = reviewReducer(initialReview, { type: 'ended', reason: 'completed' });
    for (const phase of ['submitting', 'result', 'error'] as const) expect(launcherView(phase, review, true)).toBe('review');
    expect(launcherView('playing', review, true)).toBe('playing');
    expect(launcherView('ready', review, true)).toBe('ready');
  });

  it('Continue during submitting shows submitting, then the result', () => {
    const continued = reviewReducer(reviewReducer(initialReview, { type: 'ended', reason: 'completed' }), { type: 'continue' });
    expect(launcherView('submitting', continued, true)).toBe('submitting');
    expect(launcherView('result', continued, true)).toBe('result');
  });

  it('is skipped entirely when turned off (2.2 behaviour)', () => {
    const review = reviewReducer(initialReview, { type: 'ended', reason: 'completed' });
    expect(launcherView('submitting', review, false)).toBe('submitting');
    expect(launcherView('result', review, false)).toBe('result');
  });

  it('titles and stats', () => {
    expect(reviewTitle('timeout', defaultLabels)).toBe(defaultLabels.timeUp);
    expect(reviewTitle('quit', defaultLabels)).toBe(defaultLabels.reviewQuit);
    expect(reviewTitle('completed', defaultLabels)).toBe(defaultLabels.reviewFinished);
    // With the game and its state, a finished game says who won.
    const ttt = (outcome: string) => ({ gameId: 'game_tic_tac_toe_001', state: { over: true, outcome } });
    expect(reviewTitle('completed', defaultLabels, ttt('win'))).toBe('You won!');
    expect(reviewTitle('completed', defaultLabels, ttt('loss'))).toBe('Computer won');
    expect(reviewTitle('completed', defaultLabels, ttt('draw'))).toBe("It's a draw");
    expect(reviewTitle('timeout', defaultLabels, ttt('win'))).toBe(defaultLabels.timeUp);
    expect(reviewTitle('quit', defaultLabels, ttt('loss'))).toBe(defaultLabels.reviewQuit);
    expect(reviewStat('game_memory_001', { matchedPairs: 3, pairCount: 6 }, defaultLabels)?.value).toBe('3/6');
    expect(reviewStat('game_word_001', { found: ['a', 'b'] }, defaultLabels)?.value).toBe('2');
    expect(reviewStat('unknown', {}, defaultLabels)).toBeNull();
  });
});

describe('word search tap vs selection', () => {
  const c = (r: number, col: number): GridCell => [r, col];
  type Ev = Parameters<typeof selectionStep>[1];
  const run = (events: Ev[], ctx: SelectionContext, start: SelectionState = emptySelection) => {
    let s = start;
    const effects: NonNullable<SelectionEffect>[] = [];
    for (const e of events) {
      const [next, effect] = selectionStep(s, e, ctx);
      s = next;
      if (effect) effects.push(effect);
    }
    return { s, effects };
  };
  const tap = (cell: GridCell): Ev[] => [
    { type: 'down', cell },
    { type: 'up', cell },
  ];
  // Cell (0,0) belongs to found word 2; nothing else is defined.
  const ctx: SelectionContext = { readOnly: false, definedWordAt: (cell) => (cell[0] === 0 && cell[1] === 0 ? 2 : null) };

  it('a tap on a found word opens its definition and dispatches nothing', () => {
    const { s, effects } = run(tap(c(0, 0)), ctx);
    expect(effects).toEqual([{ type: 'define', word: 2 }]);
    expect(s.anchor).toBeNull();
  });

  it('a tap elsewhere leaves an anchor, and a second tap commits (tap-tap)', () => {
    const first = run(tap(c(1, 1)), ctx);
    expect(first.effects).toEqual([]);
    expect(first.s.anchor).toEqual(c(1, 1));
    const second = run(tap(c(1, 4)), ctx, first.s);
    expect(second.effects).toEqual([{ type: 'commit', from: c(1, 1), to: c(1, 4) }]);
    expect(second.s.anchor).toBeNull();
  });

  it('with an anchor, a tap on a found word completes the selection instead of defining', () => {
    const first = run(tap(c(0, 3)), ctx);
    const second = run(tap(c(0, 0)), ctx, first.s);
    expect(second.effects).toEqual([{ type: 'commit', from: c(0, 3), to: c(0, 0) }]);
  });

  it('tapping the anchor again cancels', () => {
    const first = run(tap(c(2, 2)), ctx);
    const second = run(tap(c(2, 2)), ctx, first.s);
    expect(second.effects).toEqual([]);
    expect(second.s.anchor).toBeNull();
  });

  it('drags are unchanged, including drags starting on a found word', () => {
    const { effects } = run(
      [
        { type: 'down', cell: c(0, 0) },
        { type: 'move', cell: c(0, 1) },
        { type: 'move', cell: c(0, 2) },
        { type: 'up', cell: c(0, 2) },
      ],
      ctx
    );
    expect(effects).toEqual([{ type: 'commit', from: c(0, 0), to: c(0, 2) }]);
  });

  it('a drag that comes back to its start cell neither commits nor defines', () => {
    const { effects } = run(
      [
        { type: 'down', cell: c(0, 0) },
        { type: 'move', cell: c(0, 1) },
        { type: 'move', cell: c(0, 0) },
        { type: 'up', cell: c(0, 0) },
      ],
      ctx
    );
    expect(effects).toEqual([]);
  });

  it('read-only (review board): taps define, nothing ever commits', () => {
    const ro = { ...ctx, readOnly: true };
    expect(run(tap(c(0, 0)), ro).effects).toEqual([{ type: 'define', word: 2 }]);
    const drag = run(
      [
        { type: 'down', cell: c(1, 0) },
        { type: 'move', cell: c(1, 3) },
        { type: 'up', cell: c(1, 3) },
      ],
      ro
    );
    expect(drag.effects).toEqual([]);
    expect(drag.s.anchor).toBeNull();
    expect(run([...tap(c(1, 0)), ...tap(c(1, 3))], ro).effects).toEqual([]);
  });
});

describe('definedWordAt', () => {
  it('only found words with a definition count, most recently found wins', () => {
    const s: WordSearchState = wordSearchRules.init('defs', wordSearchRules.parseConfig({}));
    const cell = s.words[0].cells[0];
    const at: GridCell = [Math.floor(cell / s.size), cell % s.size];

    const unfound = s.words.map((w, i) => (i === 0 ? { ...w, found: false, definition: 'x' } : w));
    expect(definedWordAt({ ...s, words: unfound }, [], at)).toBeNull(); // unfound words give no hint

    const bare = s.words.map((w, i) => (i === 0 ? { ...w, found: true, definition: undefined } : w));
    expect(definedWordAt({ ...s, words: bare }, [0], at)).toBeNull(); // no definition

    // Two found words sharing the cell: the later one in found order wins.
    const two = s.words.map((w, i) => (i < 2 ? { ...w, found: true, definition: `d${i}`, cells: [cell, ...w.cells] } : w));
    expect(definedWordAt({ ...s, words: two }, [1, 0], at)).toBe(0);
    expect(definedWordAt({ ...s, words: two }, [0, 1], at)).toBe(1);
  });
});

describe('word search snapping', () => {
  const ctx: SelectionContext = { readOnly: false, definedWordAt: () => null, size: 10 };
  const drag = (from: GridCell, ...moves: Array<GridCell | null>) => {
    let [s] = selectionStep(emptySelection, { type: 'down', cell: from }, ctx);
    for (const m of moves.slice(0, -1)) [s] = selectionStep(s, { type: 'move', cell: m }, ctx);
    return selectionStep(s, { type: 'up', cell: moves[moves.length - 1] }, ctx);
  };

  it('snaps to the nearest straight line', () => {
    expect(snapToLine(10, [0, 0], [3, 4])).toEqual([4, 4]);
    expect(snapToLine(10, [5, 5], [5, 9])).toEqual([5, 9]);
    expect(snapToLine(10, [5, 5], [6, 9])).toEqual([5, 9]);
    expect(snapToLine(10, [5, 5], [1, 6])).toEqual([1, 5]);
    expect(snapToLine(10, [2, 8], [6, 3])).toEqual([7, 3]);
  });

  it('keeps the snapped cell inside the grid', () => {
    expect(snapToLine(6, [4, 4], [8, 9])).toEqual([5, 5]);
  });

  it('a wobbly diagonal drag still commits a straight line', () => {
    const [, effect] = drag([0, 0], [1, 1], [2, 3], [3, 3], [4, 3]);
    expect(effect).toEqual({ type: 'commit', from: [0, 0], to: [4, 4] });
  });

  it('releasing outside the grid finishes on the last cell reached', () => {
    const [s, effect] = drag([2, 2], [2, 4], [2, 5], null);
    expect(effect).toEqual({ type: 'commit', from: [2, 2], to: [2, 5] });
    expect(s.anchor).toBeNull();
  });

  it('a press released outside the grid without moving leaves nothing selected', () => {
    const [s, effect] = drag([2, 2], null);
    expect(effect).toBeNull();
    expect(s.anchor).toBeNull();
  });

  it('the second of two taps snaps too', () => {
    let [s] = selectionStep(emptySelection, { type: 'down', cell: [1, 1] }, ctx);
    [s] = selectionStep(s, { type: 'up', cell: [1, 1] }, ctx);
    const [, effect] = selectionStep(s, { type: 'down', cell: [4, 3] }, ctx);
    expect(effect).toEqual({ type: 'commit', from: [1, 1], to: [4, 4] });
  });
});

describe('memory grid columns', () => {
  it('keeps the usual grids when the space is square', () => {
    expect([12, 16, 20, 24, 36].map((n) => gridColumns(n))).toEqual([4, 4, 5, 6, 6]);
  });

  it('prefers full rows', () => {
    expect(gridColumns(28)).toBe(7);
  });

  it('goes wide on a landscape screen and tall on a narrow one', () => {
    expect(gridColumns(12, 2.4)).toBe(6);
    expect(gridColumns(28, 0.7)).toBe(4);
  });
});

describe('word rush typing', () => {
  // A B C D
  // E F G H
  // I J QU K
  // L M N O
  const grid = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'QU', 'K', 'L', 'M', 'N', 'O'];

  it('finds a path of touching tiles', () => {
    expect(findWordPath(grid, 4, 'abf')).toEqual([0, 1, 5]);
    expect(findWordPath(grid, 4, 'af')).toEqual([0, 5]);
  });

  it('returns null when the tiles do not touch', () => {
    expect(findWordPath(grid, 4, 'ad')).toBeNull();
    expect(findWordPath(grid, 4, 'aa')).toBeNull();
  });

  it('matches a QU tile, and a trailing Q while typing', () => {
    expect(findWordPath(grid, 4, 'jqun')).toEqual([9, 10, 14]);
    expect(findWordPath(grid, 4, 'jq')).toEqual([9, 10]);
  });

  it('keeps the path already on screen when it still fits', () => {
    // Two Es would make the start ambiguous; prefer keeps the one already chosen.
    const g = ['E', 'X', 'E', 'X', 'X', 'T', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'];
    expect(findWordPath(g, 4, 'et', [2])).toEqual([2, 5]);
    expect(findWordPath(g, 4, 'et', [0])).toEqual([0, 5]);
  });
});

describe('sound feedback', () => {
  it('plays tones through Web Audio only when enabled', async () => {
    const { webSoundFeedback, combineFeedback, emitFeedback } = await import('../src/feedback');
    const started: number[] = [];
    class FakeCtx {
      currentTime = 0;
      state = 'running';
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        return { type: '', frequency: { value: 0 }, connect() {}, start: (t: number) => started.push(t), stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    }
    const g = globalThis as { AudioContext?: unknown };
    const before = g.AudioContext;
    g.AudioContext = FakeCtx;
    try {
      let on = false;
      const adapter = combineFeedback(webSoundFeedback({ enabled: () => on }), {
        haptic: () => {
          throw new Error('host bug');
        },
      });
      emitFeedback(adapter, 'success');
      expect(started).toHaveLength(0);
      on = true;
      emitFeedback(adapter, 'success');
      expect(started).toHaveLength(2);
    } finally {
      g.AudioContext = before;
    }
  });

  it('stays silent where Web Audio is missing', async () => {
    const { webSoundFeedback } = await import('../src/feedback');
    const g = globalThis as { AudioContext?: unknown };
    const before = g.AudioContext;
    g.AudioContext = undefined;
    try {
      expect(() => webSoundFeedback().sound?.('tap')).not.toThrow();
    } finally {
      g.AudioContext = before;
    }
  });
});
