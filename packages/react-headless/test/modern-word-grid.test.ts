import { beforeAll, describe, expect, it } from 'vitest';
import { preloadDictionary } from '@sagegames/game-word-rush';
import { wordGridPreview, wordGridRules as rules, WordGridState } from '@sagegames/game-word-grid';
import {
  arcadeTheme,
  defaultLabels,
  guideFor,
  WORD_GRID_TEXT,
  wordGridCellName,
  wordGridEvents,
  wordGridFrames,
  wordGridGuide,
  wordGridLastTiles,
  wordGridPremiumColor,
  wordGridStatus,
  wordGridText,
} from '@sagegames/react-headless';

beforeAll(() => preloadDictionary());

const ID = 'game_word_grid_001';
const withRacks = (you: string, cpu: string): WordGridState => ({ ...rules.init('fixed', rules.parseConfig({})), racks: [you.split(''), cpu.split('')] });
const cat = (s: WordGridState) => rules.reduce(s, { type: 'PLAY', payload: { tiles: [111, 112, 113].map((cell, index) => ({ cell, index })) } }, 0);
const text = WORD_GRID_TEXT;

describe('word grid headless', () => {
  it('names squares from A1 to O15 and tints the premium squares', () => {
    expect(wordGridCellName(0)).toBe('A1');
    expect(wordGridCellName(112)).toBe('H8');
    expect(wordGridCellName(224)).toBe('O15');
    expect(wordGridPremiumColor('', arcadeTheme, '#8b5cf6')).toBeUndefined();
    expect(wordGridPremiumColor('W3', arcadeTheme, '#8b5cf6')).toBeTruthy();
  });

  it('reports your points, the computer’s swaps and passes, and the end', () => {
    const s = withRacks('catxxxx', 'qqqqqqq');
    const next = cat(s);
    const events = wordGridEvents(s, next);
    expect(events[0]).toEqual({ kind: 'scored', points: 18 });
    expect(wordGridEvents(next, next)).toEqual([]);
    const passed = rules.reduce(s, { type: 'PASS', payload: {} }, 0);
    expect(wordGridEvents(s, passed)[0]).toEqual({ kind: 'passed', by: 'you' });
    expect(wordGridEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('says what a pending play makes, why it can’t be played, what the computer did and why the game ended', () => {
    const s = withRacks('catxxxx', 'qqqqqqq');
    expect(wordGridStatus(s, text, defaultLabels)).toBe(text.firstTurn);
    const ok = wordGridPreview(s, [111, 112, 113].map((cell, index) => ({ cell, index })));
    expect(wordGridStatus(s, text, defaultLabels, ok)).toBe('CAT: 18 points');
    const off = wordGridPreview(s, [{ cell: 0, index: 0 }, { cell: 1, index: 1 }]);
    expect(wordGridStatus(s, text, defaultLabels, off)).toBe(text.centre_needed);
    const bad = wordGridPreview(s, [111, 112].map((cell, i) => ({ cell, index: i + 3 })));
    expect(wordGridStatus(s, text, defaultLabels, bad)).toBe('XX is not in the word list');
    const after = cat(s);
    expect(wordGridStatus(after, text, defaultLabels)).toMatch(/^Computer (played|swapped|passed)/);
    expect(wordGridStatus({ ...after, over: true, endReason: 'scoreless' }, text, defaultLabels)).toBe(text.endScoreless);
    expect(wordGridStatus({ ...after, over: true, endReason: 'out_of_tiles', racks: [[], ['q']] }, text, defaultLabels)).toBe('You used every tile');
    expect(wordGridText({ ...defaultLabels, gameText: { [ID]: { play: 'Jouer' } } }).play).toBe('Jouer');
  });

  it('plays your word first, then the computer’s reply, ending on the real state', () => {
    let s = withRacks('catxxxx', 'eeeeeee');
    s = { ...s, racks: [s.racks[0], ['s', 'e', 'a', 't', 'r', 'o', 'n']] };
    const next = cat(s);
    expect(next.lastTurns[1].kind).toBe('play');
    const frames = wordGridFrames(s, next)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].by).toBe('you');
    expect(frames[0].state.board.slice(111, 114).join('')).toBe('cat');
    expect(frames[0].state.scores[1]).toBe(0);
    expect(frames[1].state).toBe(next);
    expect(wordGridLastTiles(next).get(112)).toBe('you');
    // Works on what the player's device sees too.
    expect(wordGridFrames(rules.view!(s), rules.view!(next))).toHaveLength(2);
    expect(wordGridFrames(next, next)).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(wordGridGuide.switches ?? {}).sort()).toEqual(keys.sort());
    const base = guideFor(defaultLabels, ID, {})!;
    expect(guideFor(defaultLabels, ID, { wildTiles: false })!.steps.length).toBe(base.steps.length + 1);
  });
});
