import { describe, expect, it } from 'vitest';
import { DOMINO_TILES, dominoesRules as rules, DominoesState, dominoOptions, hideDominoes, placeTile } from '@sagegames/game-dominoes';
import { defaultGuides, defaultLabels, dominoesEvents, dominoesFrames, dominoesGuide, dominoesStatus, dominoName, dominoSnake } from '@sagegames/react-headless';

const tile = (a: number, b: number) => DOMINO_TILES.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
const act = (s: DominoesState, type: string, payload: unknown = {}) => rules.reduce(s, rules.parseAction(type, payload)!, 0);
function auto(s: DominoesState): DominoesState {
  const o = dominoOptions(s, 0);
  if (o.next) return act(s, 'NEXT');
  if (o.plays.length) return act(s, 'PLAY', o.plays[0]);
  return act(s, o.draw ? 'DRAW' : 'PASS');
}

describe('dominoes headless', () => {
  it('has a guide with a note for every switch', () => {
    expect(defaultGuides.game_dominoes_001).toBe(dominoesGuide);
    const switches = (rules.options ?? []).filter((o) => o.kind === 'switch');
    for (const o of switches) {
      const flipped = `${o.key}=${String(o.choices[1].value)}`;
      expect(dominoesGuide.switches?.[flipped], flipped).toBeDefined();
    }
    expect(dominoesGuide.steps.length).toBeGreaterThanOrEqual(3);
  });

  it('names tiles', () => {
    expect(dominoName(tile(3, 5), defaultLabels)).toBe('Tile 3 and 5');
    expect(dominoName(tile(6, 6), defaultLabels)).toBe('Double 6');
    expect(dominoName(-1, defaultLabels)).toBe('Face-down tile');
  });

  it('reports points, passes and the end', () => {
    const base = rules.init('e', rules.parseConfig({ youLead: true, target: 0, draw: false }));
    const s: DominoesState = { ...base, line: placeTile([], tile(3, 4), 'right'), hands: [[tile(4, 6)], [tile(5, 5), tile(1, 2)]], boneyard: [], opening: null };
    const won = act(s, 'PLAY', { tile: tile(4, 6), end: 'right' });
    expect(dominoesEvents(s, won)).toEqual([{ kind: 'scored', points: 13 }, { kind: 'complete' }]);
    expect(dominoesEvents(s, rules.advance(s, 500))).toEqual([]);
    const stuck: DominoesState = { ...base, line: placeTile([], tile(6, 6), 'right'), hands: [[tile(0, 1), tile(0, 2)], [tile(6, 2), tile(3, 3)]], boneyard: [], opening: null };
    const after = act(stuck, 'PASS');
    expect(dominoesEvents(stuck, after).map((e) => e.kind)).toContain('passed');
  });

  it('says what to do', () => {
    const base = rules.init('st', rules.parseConfig({ youLead: true }));
    expect(dominoesStatus(base, defaultLabels)).toBe('Your turn: play a tile that matches an end');
    const stuck: DominoesState = { ...base, line: placeTile([], tile(6, 6), 'right'), hands: [[tile(0, 1)], [tile(6, 2)]], boneyard: [tile(2, 2)], opening: null };
    expect(dominoesStatus(stuck, defaultLabels)).toBe('Nothing fits. Draw from the boneyard.');
    expect(dominoesStatus({ ...stuck, draw: false }, defaultLabels)).toBe('Nothing fits. Pass.');
    expect(dominoesStatus(base, defaultLabels, true)).toBe('It fits both ends: pick one');
    const opener = rules.init('st', rules.parseConfig({}));
    if (opener.opening !== null) expect(dominoesStatus(opener, defaultLabels)).toMatch(/^Open the game with your/);
    expect(dominoesStatus({ ...base, over: true }, defaultLabels)).toBeNull();
    expect(dominoesStatus({ ...base, phase: 'handOver', lastHand: { winner: 0, points: 12, reason: 'domino', hands: [[], []], line: [] } }, defaultLabels)).toBe('You won the hand: +12. Deal the next hand when you are ready.');
  });

  it('plays your tile and the computer’s reply back one step at a time, ending on the real state', () => {
    let checked = 0;
    for (let g = 0; g < 6; g++) {
      let s = rules.init(`fr${g}`, rules.parseConfig({ allFives: g % 2 === 0, target: 50 }));
      for (let i = 0; i < 300 && !s.over; i++) {
        const next = auto(s);
        for (const [a, b] of [[s, next], [hideDominoes(s), hideDominoes(next)]]) {
          const frames = dominoesFrames(a, b);
          if (!frames) continue;
          checked++;
          expect(frames.at(-1)!.state).toBe(b);
          expect(frames.at(-1)!.ms).toBe(0);
          for (const f of frames.slice(0, -1)) expect(f.state.over).toBe(false);
        }
        s = next;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('lays the line out as a snake that fits the width', () => {
    let line = placeTile([], tile(1, 2), 'right');
    for (const [a, b] of [[2, 3], [3, 3], [3, 4], [4, 5], [5, 5], [5, 6], [6, 0], [0, 0], [0, 4]]) line = placeTile(line, tile(a, b), 'right');
    for (let cols = 5; cols <= 24; cols++) {
    const { spots, width, height } = dominoSnake(line, cols);
    expect(spots).toHaveLength(line.length);
    expect(width).toBeLessThanOrEqual(cols);
    expect(height).toBeGreaterThan(1);
    // No two tiles overlap.
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) {
        const p = spots[i];
        const q = spots[j];
        const overlap = p.x < q.x + q.w - 1e-9 && q.x < p.x + p.w - 1e-9 && p.y < q.y + q.h - 1e-9 && q.y < p.y + p.h - 1e-9;
        expect(overlap, `${cols}: ${i} and ${j}`).toBe(false);
      }
    }
    const wide = dominoSnake(line, 60);
    expect(wide.height).toBe(2);
  });
});
