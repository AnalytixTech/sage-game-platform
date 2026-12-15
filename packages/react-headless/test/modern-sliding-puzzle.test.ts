import { describe, expect, it } from 'vitest';
import { slidingPuzzleRules as rules, SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import {
  defaultGuides,
  defaultLabels,
  SLIDING_PUZZLE_KEYS,
  slidingCellName,
  slidingPicture,
  slidingPuzzleEvents,
  slidingPuzzleFrames,
  slidingPuzzleGuide,
  slidingPuzzleStatus,
  slidingPuzzleText,
  slidingPuzzleWords,
  slidingSliceBox,
} from '@sagegames/react-headless';

const init = (config: Record<string, unknown> = {}) => rules.init('headless', rules.parseConfig({ level: 'medium', ...config }));
const act = (s: SlidingPuzzleState, type: string, payload: unknown) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
const nearly = (): SlidingPuzzleState => ({ ...init(), tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15] });

describe('sliding puzzle headless', () => {
  it('reports tiles slid home and the solve', () => {
    const s = nearly();
    expect(slidingPuzzleEvents(s, s)).toEqual([]);
    const one = act(s, 'MOVE', { dir: 'left' });
    expect(slidingPuzzleEvents(s, one)).toEqual([{ kind: 'placed', cell: 12 }]);
    const done = act(s, 'SLIDE', { cell: 15 });
    expect(slidingPuzzleEvents(s, done)).toEqual([
      { kind: 'placed', cell: 12 },
      { kind: 'placed', cell: 13 },
      { kind: 'placed', cell: 14 },
      { kind: 'solved' },
      { kind: 'complete' },
    ]);
  });

  it('says the goal for numbers and pictures, and the moves when solved', () => {
    const w = slidingPuzzleText;
    expect(slidingPuzzleStatus(init(), defaultLabels)).toBe('Slide the tiles into order, 1 to 15.');
    expect(slidingPuzzleStatus(init({ pictureTiles: true }), defaultLabels)).toBe(w.goalPicture);
    const done = act(nearly(), 'SLIDE', { cell: 15 });
    expect(slidingPuzzleStatus(done, defaultLabels)).toBe('Solved in 3 moves!');
  });

  it('lets a language pack replace the words', () => {
    const labels = { ...defaultLabels, gameText: { game_sliding_puzzle_001: { goalPicture: 'Rehaz la imagen.' } } };
    expect(slidingPuzzleWords(labels).goalPicture).toBe('Rehaz la imagen.');
    expect(slidingPuzzleStatus(init({ pictureTiles: true }), labels)).toBe('Rehaz la imagen.');
  });

  it('names tiles and the gap for screen readers', () => {
    const s = nearly();
    expect(slidingCellName(s, 0, slidingPuzzleText)).toBe('Tile 1, row 1, column 1, in place');
    expect(slidingCellName(s, 13, slidingPuzzleText)).toBe('Tile 13, row 4, column 2');
    expect(slidingCellName(s, 12, slidingPuzzleText)).toBe('Gap, row 4, column 1');
  });

  it('plays a slide of several tiles one tile at a time, ending on the real state', () => {
    const s = nearly();
    const next = act(s, 'SLIDE', { cell: 15 });
    const frames = slidingPuzzleFrames(s, next)!;
    expect(frames).toHaveLength(3);
    expect(frames[0].state.tiles.slice(12)).toEqual([13, 0, 14, 15]);
    expect(frames[0].slide).toEqual({ from: 13, to: 12 });
    expect(frames[2].state).toBe(next);
    expect(slidingPuzzleFrames(s, act(s, 'MOVE', { dir: 'left' }))).toBeNull(); // one tile: no frames needed
    expect(slidingPuzzleFrames(s, s)).toBeNull();
  });

  it('picks a drawing and slices it per tile', () => {
    expect(slidingPicture(init())).toBeNull();
    expect(slidingPicture(init({ pictureTiles: true }))?.svg.length).toBeGreaterThan(50);
    expect(slidingSliceBox(1, 4)).toBe('0.000 0.000 25.000 25.000');
    expect(slidingSliceBox(6, 4)).toBe('25.000 25.000 25.000 25.000');
  });

  it('maps arrow keys and W A S D', () => {
    expect(SLIDING_PUZZLE_KEYS.ArrowUp).toBe('up');
    expect(SLIDING_PUZZLE_KEYS.d).toBe('right');
  });

  it('has a guide with a note for each position of every switch', () => {
    expect(defaultGuides.game_sliding_puzzle_001).toBe(slidingPuzzleGuide);
    for (const option of rules.options!.filter((o) => o.kind === 'switch'))
      for (const choice of option.choices) expect(slidingPuzzleGuide.switches?.[`${option.key}=${choice.value}`]).toBeDefined();
    expect(slidingPuzzleGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
