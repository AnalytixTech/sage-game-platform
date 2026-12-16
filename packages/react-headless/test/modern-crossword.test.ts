import { describe, expect, it } from 'vitest';
import { crosswordRules, CrosswordState } from '@sagegames/game-crossword';
import {
  CROSSWORD_TEXT,
  crosswordAfterTyping,
  crosswordBackCell,
  crosswordCellName,
  crosswordClueLine,
  crosswordClueStart,
  crosswordEvents,
  crosswordFrames,
  crosswordGuide,
  crosswordLeft,
  crosswordNextClue,
  crosswordStatus,
  crosswordStep,
  crosswordText,
  defaultLabels,
  guideFor,
} from '@sagegames/react-headless';

const ID = 'game_crossword_001';
const start = (config: Record<string, unknown> = {}) => crosswordRules.init('h', crosswordRules.parseConfig({ level: 'easy', ...config }));
const act = (s: CrosswordState, type: string, payload: unknown) => crosswordRules.reduce(s, crosswordRules.parseAction(type, payload)!, 0);
const bad = (ch: string) => (ch === 'z' ? 'y' : 'z');

describe('crossword headless', () => {
  it('reports letters, marks, checks, reveals and the solved grid', () => {
    const s = start();
    const clue = s.clues[0];
    const [a, b] = clue.cells;
    expect(crosswordEvents(s, s)).toEqual([]);
    const typed = act(s, 'ENTER', { cell: a, letter: s.solution[a] });
    expect(crosswordEvents(s, typed)).toEqual([{ kind: 'placed', cell: a }]);
    const wrong = act(typed, 'ENTER', { cell: b, letter: bad(s.solution[b]) });
    const checked = act(wrong, 'CHECK', { scope: 'word', cell: a, dir: clue.dir });
    expect(crosswordEvents(wrong, checked)).toEqual([{ kind: 'badGuess' }]);
    expect(crosswordEvents(typed, act(typed, 'CHECK', { scope: 'square', cell: a }))).toEqual([{ kind: 'goodGuess' }]);
    const revealed = act(s, 'REVEAL', { scope: 'word', cell: a, dir: clue.dir });
    expect(crosswordEvents(s, revealed)).toEqual(clue.cells.map((cell) => ({ kind: 'hint', cell })));
    const solved = act(s, 'REVEAL', { scope: 'grid', cell: 0 });
    expect(crosswordEvents(s, solved).slice(-2)).toEqual([{ kind: 'solved' }, { kind: 'complete' }]);
  });

  it('marks mistakes and finished words as you type when the switch is on', () => {
    const s = start({ showMistakes: true });
    const clue = s.clues[0];
    const miss = act(s, 'ENTER', { cell: clue.cells[0], letter: bad(s.solution[clue.cells[0]]) });
    expect(crosswordEvents(s, miss)).toEqual([{ kind: 'placed', cell: clue.cells[0] }, { kind: 'mistake', cell: clue.cells[0] }]);
    expect(crosswordStatus(miss, defaultLabels)).toBe(CROSSWORD_TEXT.mistake);
    let t = s;
    for (const cell of clue.cells.slice(0, -1)) t = act(t, 'ENTER', { cell, letter: s.solution[cell] });
    const last = clue.cells[clue.cells.length - 1];
    const done = act(t, 'ENTER', { cell: last, letter: s.solution[last] });
    expect(crosswordEvents(t, done)).toContainEqual({ kind: 'cleared', cells: clue.cells });
    // Without the switch the view can't tell a word is right, so nothing is said.
    const quiet = start();
    let q = quiet;
    for (const cell of clue.cells) q = act(q, 'ENTER', { cell, letter: quiet.solution[cell] });
    expect(crosswordEvents(quiet, q).some((e) => e.kind === 'cleared')).toBe(false);
  });

  it('says what happened and how much is left', () => {
    const s = start();
    const left = crosswordLeft(s);
    expect(crosswordStatus(s, defaultLabels)).toBe(`${left} squares to fill.`);
    const a = s.clues[0].cells[0];
    const typed = act(s, 'ENTER', { cell: a, letter: bad(s.solution[a]) });
    expect(crosswordStatus(act(typed, 'CHECK', { scope: 'square', cell: a }), defaultLabels)).toBe('1 wrong letter marked.');
    expect(crosswordStatus(act(s, 'REVEAL', { scope: 'square', cell: a }), defaultLabels)).toBe('Revealed a square.');
    expect(crosswordStatus(act(s, 'REVEAL', { scope: 'grid', cell: a }), defaultLabels)).toBe(CROSSWORD_TEXT.solved);
    expect(crosswordClueLine(s, 0, defaultLabels)).toBe(`${s.clues[0].number} Across: ${s.clues[0].clue}`);
    expect(crosswordCellName(s, a, defaultLabels)).toContain(`clue ${s.numbers[a]}: empty`);
    expect(crosswordText({ ...defaultLabels, gameText: { [ID]: { solved: 'Fini!' } } }).solved).toBe('Fini!');
  });

  it('moves the cursor through words and clues', () => {
    const s = start();
    const clue = s.clues[0];
    expect(crosswordClueStart(s, 0)).toBe(clue.cells[0]);
    expect(crosswordAfterTyping(s, 0, clue.cells[0])).toBe(clue.cells[1]);
    expect(crosswordBackCell(s, 0, clue.cells[1])).toBe(clue.cells[0]);
    expect(crosswordBackCell(s, 0, clue.cells[0])).toBe(clue.cells[0]);
    expect(crosswordNextClue(s, 0, -1)).toBe(s.clues.length - 1);
    const step = crosswordStep(s, clue.cells[0], 0, 1);
    expect(s.black[step]).toBe(false);
  });

  it('plays a revealed word in one square at a time', () => {
    const s = start();
    const clue = s.clues[0];
    const next = act(s, 'REVEAL', { scope: 'word', cell: clue.cells[0], dir: clue.dir });
    const frames = crosswordFrames(s, next)!;
    expect(frames).toHaveLength(clue.cells.length + 1);
    expect(frames[0].state.entries.filter(Boolean)).toHaveLength(1);
    expect(frames[frames.length - 1].state).toBe(next);
    expect(crosswordFrames(s, act(s, 'REVEAL', { scope: 'square', cell: clue.cells[0] }))).toBeNull();
    // Works on what a battle player sees too.
    expect(crosswordFrames(crosswordRules.view!(s), crosswordRules.view!(next))).not.toBeNull();
  });

  it('has a guide note for every switch', () => {
    for (const option of crosswordRules.options!.filter((o) => o.kind === 'switch')) {
      const other = !option.choices[0].value;
      expect(crosswordGuide.switches![`${option.key}=${other}`], option.key).toBeDefined();
      const base = guideFor(defaultLabels, ID, {})!;
      expect(guideFor(defaultLabels, ID, { [option.key]: other })!.steps.length).toBe(base.steps.length + 1);
    }
  });
});
