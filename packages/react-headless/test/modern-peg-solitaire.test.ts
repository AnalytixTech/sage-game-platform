import { describe, expect, it } from 'vitest';
import { PEG_CENTRE, pegSolitaireRules as rules, PegSolitaireState } from '@sagegames/game-peg-solitaire';
import {
  defaultGuides,
  defaultLabels,
  pegGlow,
  pegLayout,
  pegPaths,
  pegPointCells,
  pegPointName,
  pegSolitaireEvents,
  pegSolitaireFrames,
  pegSolitaireGuide,
  pegSolitaireStatus,
  pegSolitaireText,
  pegSolitaireWords,
} from '@sagegames/react-headless';

const init = (config: Record<string, unknown> = {}) => rules.init('headless', rules.parseConfig({ level: 'easy', ...config }));
const act = (s: PegSolitaireState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);
const first = (s: PegSolitaireState) => ({ from: s.known[0][0], to: s.known[0][1] });

describe('peg solitaire headless', () => {
  it('lays out the boards as points joined by grid lines', () => {
    const e = pegLayout('english');
    expect(e.holes).toHaveLength(33);
    expect(e.lines).toHaveLength(52);
    expect(e.layout[e.pointOf[PEG_CENTRE]]).toEqual([0.5, 0.5]);
    expect(pegLayout('european').holes).toHaveLength(37);
  });

  it('turns jumps into tap paths and cells into points', () => {
    const s = init();
    const { pointOf, holes } = pegLayout(s.board);
    const paths = pegPaths(s);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths).toContainEqual([pointOf[s.known[0][0]], pointOf[s.known[0][1]]]);
    const cells = pegPointCells(s);
    expect(cells.filter((v) => v === 1)).toHaveLength(s.startPegs);
    expect(holes.every((h, p) => (s.cells[h] === 1) === (cells[p] === 1))).toBe(true);
  });

  it('reports jumps, hints, getting stuck and the solve', () => {
    const s = init();
    expect(pegSolitaireEvents(s, s)).toEqual([]);
    const one = act(s, 'JUMP', first(s));
    expect(pegSolitaireEvents(s, one)).toEqual([
      { kind: 'cleared', cells: [one.history[0].over] },
      { kind: 'scored', points: 10 },
    ]);
    const hinted = act(one, 'HINT');
    expect(pegSolitaireEvents(one, hinted)).toEqual([{ kind: 'hint', cell: one.known[0][0] }]);
    let end = one;
    for (const [from, to] of one.known) end = act(end, 'JUMP', { from, to });
    const before = { ...end, completed: false, history: end.history.slice(0, -1), score: end.score - 10 };
    expect(pegSolitaireEvents(before, end).map((e) => e.kind)).toEqual(['cleared', 'scored', 'solved', 'complete']);
    expect(pegSolitaireEvents(s, { ...s, stuck: true }).map((e) => e.kind)).toEqual(['badGuess']);
    expect(pegSolitaireEvents(s, { ...s, ended: true }).map((e) => e.kind)).toEqual(['complete']);
  });

  it('says what to do: pick, land, hints, stuck, off the mark, solved, ended', () => {
    const s = init();
    const w = pegSolitaireText;
    expect(pegSolitaireStatus(s, false, defaultLabels)).toBe(w.goalMark);
    expect(pegSolitaireStatus(init({ onMark: false }), false, defaultLabels)).toBe(w.pickPeg);
    expect(pegSolitaireStatus(s, true, defaultLabels)).toBe(w.pickHole);
    expect(pegSolitaireStatus(act(s, 'HINT'), false, defaultLabels)).toBe(w.hintJump);
    expect(pegSolitaireStatus({ ...s, hint: { kind: 'undo', count: 3, lost: true } }, false, defaultLabels)).toBe('This position can no longer be finished: undo 3 jumps.');
    expect(pegSolitaireStatus({ ...s, hint: { kind: 'undo', count: 1, lost: false } }, false, defaultLabels)).toBe(w.hintUndoOne);
    expect(pegSolitaireStatus({ ...s, stuck: true }, false, defaultLabels)).toContain('No jumps left');
    const lone = s.cells.map((v) => (v === 1 ? 0 : v));
    lone[PEG_CENTRE + 1] = 1;
    expect(pegSolitaireStatus({ ...s, cells: lone, stuck: true }, false, defaultLabels)).toBe(w.offMark);
    expect(pegSolitaireStatus({ ...s, completed: true }, false, defaultLabels)).toBe(w.solved);
    expect(pegSolitaireStatus({ ...s, ended: true }, false, defaultLabels)).toContain('Game over');
  });

  it('lets a language pack replace the words', () => {
    const labels = { ...defaultLabels, gameText: { game_peg_solitaire_001: { pickPeg: 'Toca una ficha.' } } };
    expect(pegSolitaireWords(labels).pickPeg).toBe('Toca una ficha.');
    expect(pegSolitaireStatus(init({ onMark: false }), false, labels)).toBe('Toca una ficha.');
  });

  it('names holes and rings the mark and a hinted jump', () => {
    const s = init();
    const { pointOf } = pegLayout(s.board);
    expect(pegPointName(s, pointOf[PEG_CENTRE], pegSolitaireText)).toBe('Row 4, column 4, the ringed hole');
    expect(pegPointName(s, 0, pegSolitaireText)).toBe('Row 1, column 3');
    expect([...pegGlow(s)]).toEqual([pointOf[PEG_CENTRE]]);
    const h = act(s, 'HINT');
    expect(pegGlow(h).size).toBe(h.hint?.kind === 'jump' && (h.hint.to === PEG_CENTRE || h.hint.from === PEG_CENTRE) ? 2 : 3);
    expect(pegGlow(init({ onMark: false })).size).toBe(0);
  });

  it('plays a jump back: the peg slides over the one it takes, then the new board', () => {
    const s = init();
    const next = act(s, 'JUMP', first(s));
    const { pointOf } = pegLayout(s.board);
    const frames = pegSolitaireFrames(s, next)!;
    expect(frames).toHaveLength(2);
    const { from, over, to } = next.history[0];
    expect(frames[0].slide).toEqual({ from: pointOf[from], to: pointOf[to] });
    expect(frames[0].doomed).toEqual([pointOf[over]]);
    expect(frames[0].state.cells[over]).toBe(1);
    expect(frames[1].state).toBe(next);
    expect(pegSolitaireFrames(next, act(next, 'UNDO'))).toBeNull();
    expect(pegSolitaireFrames(s, act(s, 'HINT'))).toBeNull();
  });

  it('has a guide with a note for each position of every switch and each board', () => {
    expect(defaultGuides.game_peg_solitaire_001).toBe(pegSolitaireGuide);
    for (const option of rules.options!.filter((o) => o.kind === 'switch'))
      for (const choice of option.choices) expect(pegSolitaireGuide.switches?.[`${option.key}=${choice.value}`]).toBeDefined();
    const boards = rules.options!.find((o) => o.key === 'board')!;
    expect(pegSolitaireGuide.ruleKey).toBe('board');
    for (const choice of boards.choices) expect(pegSolitaireGuide.ruleSets?.[String(choice.value)]).toBeDefined();
    expect(pegSolitaireGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
