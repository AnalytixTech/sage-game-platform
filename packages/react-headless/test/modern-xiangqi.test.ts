import { describe, expect, it } from 'vitest';
import { Board, flipXiangqi, fromFen, xiangqiRules as rules, XiangqiState } from '@sagegames/game-xiangqi';
import {
  defaultLabels,
  friendLabels,
  guideFor,
  xiangqiEvents,
  xiangqiFrames,
  xiangqiGuide,
  xiangqiLayout,
  xiangqiLead,
  xiangqiLeadText,
  xiangqiPieceFace,
  xiangqiPieceName,
  xiangqiPointLabel,
  xiangqiStatus,
  xiangqiText,
} from '@sagegames/react-headless';

const pt = (name: string) => (10 - Number(name.slice(1))) * 9 + (name.charCodeAt(0) - 97);
const move = (s: XiangqiState, from: string, to: string) => rules.reduce(s, { type: 'MOVE', payload: { from: pt(from), to: pt(to) } }, 0);
const ply = (s: XiangqiState, from: string, to: string) => rules.versus!.ply(s, { type: 'MOVE', payload: { from: pt(from), to: pt(to) } })!.state;
const text = xiangqiText(defaultLabels);

function fromPosition(fen: string, extra: Partial<XiangqiState> = {}): XiangqiState {
  const data = fromFen(fen);
  const board = new Board(data);
  return { ...rules.init('pos', rules.parseConfig({})), board: data.board.slice(), side: data.side, trail: [board.key()], checks: [board.inCheck()], check: board.inCheck(), ...extra };
}

describe('xiangqi headless', () => {
  it('names points and pieces for screen readers, with the traditional faces', () => {
    expect(xiangqiPointLabel(text, defaultLabels, pt('e1'), 7)).toBe('e1, Red general');
    expect(xiangqiPointLabel(text, defaultLabels, pt('b10'), -4)).toBe('b10, Black horse');
    expect(xiangqiPointLabel(text, defaultLabels, pt('e5'), 0)).toBe('e5, empty');
    expect(xiangqiPieceName(text, -5)).toBe('cannon');
    expect(xiangqiPieceFace(7)).toBe('帥');
    expect(xiangqiPieceFace(-7)).toBe('將');
    expect(new Set([1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7].map(xiangqiPieceFace)).size).toBe(14);
  });

  it('puts your own side at the bottom of the keyboard layout', () => {
    expect(xiangqiLayout(1)[pt('a1')]).toEqual([0, 1]);
    expect(xiangqiLayout(-1)[pt('a1')]).toEqual([1, 0]);
    expect(xiangqiLayout(-1)[pt('i10')]).toEqual([0, 1]);
  });

  it('reports captures, check and the end of the game', () => {
    const s = fromPosition('3k5/9/9/9/4r4/9/4P4/9/9/4C1K2 w');
    const took = ply(s, 'e1', 'e6');
    expect(xiangqiEvents(s, took)).toEqual([{ kind: 'piecesCaptured', pieces: 1 }]);
    const lost = { ...took, lastMoves: took.lastMoves.map((m) => ({ ...m, by: 'cpu' as const })) };
    expect(xiangqiEvents(s, lost)).toEqual([{ kind: 'piecesLost', pieces: 1 }]);
    const checking = fromPosition('3k5/9/9/9/9/9/9/9/9/R4K3 w');
    const checked = ply(checking, 'a1', 'd1');
    expect(checked.check).toBe(true);
    expect(xiangqiEvents(checking, checked)).toEqual([{ kind: 'check' }]);
    expect(xiangqiEvents(s, { ...took, over: true })).toContainEqual({ kind: 'complete' });
  });

  it('says whose move it is, what the computer played, check and how it ended', () => {
    const s = rules.init('s', rules.parseConfig({}));
    expect(xiangqiStatus(s, defaultLabels)).toBe('Your move: you play Red');
    const after = move(s, 'h3', 'e3');
    expect(xiangqiStatus(after, defaultLabels)).toBe(`Computer played ${after.lastMoves[1].notation}. Your move`);
    expect(xiangqiStatus(flipXiangqi(after), friendLabels(defaultLabels, 'Lin'))).toBe('Waiting for Lin to move');
    expect(xiangqiStatus({ ...s, check: true }, defaultLabels)).toBe(text.inCheck);
    const end = (endReason: XiangqiState['endReason'], outcome: XiangqiState['outcome']) => xiangqiStatus({ ...s, over: true, endReason, outcome }, defaultLabels);
    expect(end('checkmate', 'win')).toBe(text.wonMate);
    expect(end('checkmate', 'loss')).toBe('Checkmate: Computer wins');
    expect(end('stalemate', 'win')).toBe('Computer has no legal move left: you win!');
    expect(end('stalemate', 'loss')).toBe('You have no legal move left: Computer wins');
    expect(end('perpetual', 'loss')).toBe('Checking round in a circle is not allowed: Computer wins');
    expect(end('repetition', 'draw')).toBe(text.repetition);
    expect(end('sixty', 'draw')).toBe(text.sixty);
    expect(end('material', 'draw')).toBe(text.material);
  });

  it('plays your move, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 'b1', 'c3');
    const frames = xiangqiFrames(s, next)!;
    expect(frames.map((f) => f.by)).toEqual(['you', 'cpu']);
    expect(frames[0].state.board[pt('c3')]).toBe(4);
    expect(frames[1].state).toBe(next);
    expect(xiangqiFrames(next, next)).toBeNull();
  });

  it('measures the material lead from your side', () => {
    const s = fromPosition('3k5/9/9/9/9/9/9/n8/9/2B1K4 w');
    expect(xiangqiLead(s)).toBe(-2);
    expect(xiangqiLeadText({ ...s, you: -1 }, defaultLabels)).toBe('+2');
    expect(xiangqiLeadText(rules.init('e', rules.parseConfig({})), defaultLabels)).toBe('even');
  });

  it('has a guide, and a note for every switch (there are none)', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(xiangqiGuide.switches ?? {}).sort()).toEqual(keys.sort());
    expect(guideFor(defaultLabels, 'game_xiangqi_001', {})!.goal).toBe(xiangqiGuide.goal);
    expect(xiangqiGuide.steps.length).toBeLessThanOrEqual(6);
  });
});
