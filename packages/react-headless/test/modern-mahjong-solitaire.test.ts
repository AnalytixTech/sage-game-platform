import { describe, expect, it } from 'vitest';
import { mahjongIsFree, mahjongSolitaireRules as rules, MahjongSolitaireState } from '@sagegames/game-mahjong-solitaire';
import {
  defaultLabels,
  defaultGuides,
  mahjongFaceName,
  mahjongFaceShort,
  mahjongFaceSvg,
  mahjongSolitaireEvents,
  mahjongSolitaireFrames,
  mahjongSolitaireGuide,
  mahjongSolitaireStatus,
  mahjongSolitaireText,
  mahjongSolitaireWords,
  mahjongTap,
  mahjongTileBoxes,
  mahjongTileWidth,
} from '@sagegames/react-headless';

const init = (config: Record<string, unknown> = {}) => rules.init('headless', rules.parseConfig({ level: 'easy', ...config }));
const act = (s: MahjongSolitaireState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 1000);

describe('mahjong solitaire headless', () => {
  it('reports pairs taken, hints and the end of the game', () => {
    const s = init();
    expect(mahjongSolitaireEvents(s, s)).toEqual([]);
    const [a, b] = s.solution[0];
    const one = act(s, 'MATCH', { a, b });
    expect(mahjongSolitaireEvents(s, one)).toEqual([{ kind: 'cleared', cells: [a, b] }, { kind: 'scored', points: 10 }]);
    const hinted = act(one, 'HINT');
    expect(mahjongSolitaireEvents(one, hinted)).toEqual([{ kind: 'hint', cell: hinted.hint![0] }]);
    let end = one;
    for (const [x, y] of s.solution.slice(1)) end = act(end, 'MATCH', { a: x, b: y });
    const last = mahjongSolitaireEvents({ ...end, completed: false, history: end.history.slice(0, -1) }, end).map((e) => e.kind);
    expect(last).toContain('solved');
    expect(last).toContain('complete');
    expect(mahjongSolitaireEvents({ ...s }, { ...s, lost: true }).map((e) => e.kind)).toEqual(['badGuess', 'complete']);
  });

  it('says what to do: pick, match, hint, stuck, over', () => {
    const s = init();
    const w = mahjongSolitaireText;
    expect(mahjongSolitaireStatus(s, null, defaultLabels)).toBe(w.pickTile);
    expect(mahjongSolitaireStatus(s, 3, defaultLabels)).toBe(w.pickMatch);
    expect(mahjongSolitaireStatus({ ...s, hint: [1, 2] }, null, defaultLabels)).toBe(w.hintShown);
    expect(mahjongSolitaireStatus({ ...s, stuck: true }, null, defaultLabels)).toBe(w.stuck);
    expect(mahjongSolitaireStatus({ ...s, stuck: true, shufflesAllowed: false }, null, defaultLabels)).toBe(w.stuckNoShuffle);
    expect(mahjongSolitaireStatus({ ...s, lost: true }, null, defaultLabels)).toBe(w.lost);
    expect(mahjongSolitaireStatus({ ...s, completed: true }, null, defaultLabels)).toBe(w.cleared);
  });

  it('lets a language pack replace the words', () => {
    const labels = { ...defaultLabels, gameText: { game_mahjong_solitaire_001: { pickTile: 'Toca una ficha.' } } };
    expect(mahjongSolitaireWords(labels).pickTile).toBe('Toca una ficha.');
    expect(mahjongSolitaireStatus(init(), null, labels)).toBe('Toca una ficha.');
  });

  it('plays a pair back: both tiles shown going, then the table without them', () => {
    const s = init();
    const [a, b] = s.solution[0];
    const next = act(s, 'MATCH', { a, b });
    const frames = mahjongSolitaireFrames(s, next)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].doomed).toEqual([a, b]);
    expect(frames[frames.length - 1].state).toBe(next);
    expect(mahjongSolitaireFrames(s, act(s, 'HINT'))).toBeNull();
  });

  it('taps select, deselect, match and reject blocked tiles', () => {
    const s = init();
    const [a, b] = s.solution[0];
    expect(mahjongTap(s, null, a)).toEqual({ selected: a, match: null, rejected: false });
    expect(mahjongTap(s, a, a)).toEqual({ selected: null, match: null, rejected: false });
    expect(mahjongTap(s, a, b)).toEqual({ selected: null, match: [a, b], rejected: false });
    const blocked = s.faces.findIndex((_, i) => !mahjongIsFree(s, i));
    expect(mahjongTap(s, a, blocked)).toEqual({ selected: a, match: null, rejected: true });
  });

  it('names and draws every face', () => {
    const names = new Set<string>();
    for (let f = 0; f < 42; f++) {
      names.add(mahjongFaceName(f, mahjongSolitaireText));
      const svg = mahjongFaceSvg(f);
      expect(svg.length).toBeGreaterThan(20);
      expect(svg).not.toMatch(/script|href|url\(|on[a-z]+=/i);
      expect(mahjongFaceShort(f).text.length).toBeGreaterThan(0);
    }
    expect(names.size).toBe(42);
    expect(mahjongFaceName(9, mahjongSolitaireText)).toBe('Reeds 1');
    expect(mahjongFaceName(32, mahjongSolitaireText)).toBe('Emerald');
  });

  it('fits the table in the room, with upper layers drawn over lower ones', () => {
    const s = rules.init('fit', rules.parseConfig({ level: 'hard' }));
    const w = mahjongTileWidth(s.slots, 600, 500);
    const t = mahjongTileBoxes(s.slots, w);
    expect(t.width).toBeLessThanOrEqual(600);
    expect(t.height).toBeLessThanOrEqual(500);
    const top = s.slots.findIndex((x) => x.z === Math.max(...s.slots.map((y) => y.z)));
    expect(t.boxes[top].order).toBeGreaterThan(t.boxes[0].order);
  });

  it('has a guide with a note for each position of every switch', () => {
    expect(defaultGuides.game_mahjong_solitaire_001).toBe(mahjongSolitaireGuide);
    for (const option of rules.options!.filter((o) => o.kind === 'switch'))
      for (const choice of option.choices) expect(mahjongSolitaireGuide.switches?.[`${option.key}=${choice.value}`]).toBeDefined();
    expect(mahjongSolitaireGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
