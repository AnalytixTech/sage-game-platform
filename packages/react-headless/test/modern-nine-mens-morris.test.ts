import { describe, expect, it } from 'vitest';
import { NMM_PIECES, NmmCell, nineMensMorrisRules as rules, NmmState, nmmPlayerMoves } from '@sagegames/game-nine-mens-morris';
import {
  defaultLabels,
  nineMensMorrisEvents,
  nineMensMorrisFrames,
  nineMensMorrisGuide,
  nineMensMorrisLast,
  nineMensMorrisPointName,
  nineMensMorrisPreview,
  nineMensMorrisStatus,
  nineMensMorrisText,
} from '@sagegames/react-headless';

const pick = (path: number[] = []) => ({ path });
const move = (s: NmmState, path: number[]) => rules.reduce(s, { type: 'MOVE', payload: { path } }, 0);

describe('nine men’s morris (headless)', () => {
  it('reports pieces removed and the end of the game', () => {
    const s = rules.init('events', rules.parseConfig({}));
    expect(nineMensMorrisEvents(s, s)).toEqual([]);
    const next = { ...s, plies: 2, captured: [1, 1] as [number, number] };
    expect(nineMensMorrisEvents(s, next)).toEqual([
      { kind: 'piecesCaptured', pieces: 1 },
      { kind: 'piecesLost', pieces: 1 },
    ]);
    expect(nineMensMorrisEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names points and previews a move', () => {
    expect(nineMensMorrisPointName(0)).toBe('outer top left');
    expect(nineMensMorrisPointName(19)).toBe('inner right middle');
    const board = Array(24).fill(0) as NmmCell[];
    board[3] = 1;
    expect(nineMensMorrisPreview(board, [], true)).toBe(board);
    expect(nineMensMorrisPreview(board, [5], true)[5]).toBe(1);
    const moved = nineMensMorrisPreview(board, [3, 2], false);
    expect([moved[3], moved[2]]).toEqual([0, 1]);
  });

  it('says what to do: place, pick, land, fly, remove', () => {
    const s = rules.init('status', rules.parseConfig({}));
    expect(nineMensMorrisStatus(s, pick(), defaultLabels)).toBe(nineMensMorrisText.place.replace('{n}', '9'));
    expect(nineMensMorrisStatus(s, pick([4]), defaultLabels)).toBe(nineMensMorrisText.mill);
    const board = Array(24).fill(0) as NmmCell[];
    [0, 1, 3, 5].forEach((p) => (board[p] = 1));
    [8, 9, 10].forEach((p) => (board[p] = -1));
    const moving: NmmState = { ...s, board, placed: [NMM_PIECES, NMM_PIECES], moves: 9 };
    expect(nineMensMorrisStatus(moving, pick(), defaultLabels)).toBe(nineMensMorrisText.pick);
    expect(nineMensMorrisStatus(moving, pick([3]), defaultLabels)).toBe(nineMensMorrisText.land);
    expect(nineMensMorrisStatus(moving, pick([3, 2]), defaultLabels)).toBe(nineMensMorrisText.mill);
    board[5] = 0;
    expect(nineMensMorrisStatus({ ...moving, board }, pick([3]), defaultLabels)).toBe(nineMensMorrisText.fly);
    expect(nineMensMorrisStatus({ ...moving, board, flying: false }, pick([3]), defaultLabels)).toBe(nineMensMorrisText.land);
    expect(nineMensMorrisStatus({ ...moving, over: true }, pick(), defaultLabels)).toBeNull();
    const fr = { ...defaultLabels, gameText: { game_nine_mens_morris_001: { mill: 'Molen!' } } };
    expect(nineMensMorrisStatus(s, pick([4]), fr)).toBe('Molen!');
  });

  it('plays your move and the reply back, ending on the real state', () => {
    let s = rules.init('frames', rules.parseConfig({ level: 'easy' }));
    for (let i = 0; i < 30 && !s.over; i++) {
      const next = move(s, nmmPlayerMoves(s)[i % nmmPlayerMoves(s).length]);
      const frames = nineMensMorrisFrames(s, next)!;
      expect(frames).not.toBeNull();
      expect(frames[frames.length - 1].state).toBe(next);
      expect(frames.some((f) => f.by === 'cpu') || next.over).toBe(true);
      if (next.placed[0] === NMM_PIECES && s.placed[0] === NMM_PIECES) expect(frames.some((f) => f.slide)).toBe(true);
      s = next;
    }
    expect(nineMensMorrisFrames(s, s)).toBeNull();
    expect(nineMensMorrisLast(s).size).toBeGreaterThan(0);
  });

  it('has a guide note for every switch', () => {
    for (const o of rules.options!.filter((o) => o.kind === 'switch')) {
      const off = o.choices[1].value;
      expect(nineMensMorrisGuide.switches![`${o.key}=${off}`]).toBeTruthy();
    }
    expect(nineMensMorrisGuide.steps.length).toBeGreaterThanOrEqual(3);
  });
});
