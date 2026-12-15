import { describe, expect, it } from 'vitest';
import { ticTacToeRules as rules, TicTacToeState } from '@sagegames/game-tic-tac-toe';
import { defaultLabels, guideFor, ticTacToeCellName, ticTacToeEvents, ticTacToeFrames, ticTacToeGuide, ticTacToeStatus, ticTacToeText } from '@sagegames/react-headless';

const move = (s: TicTacToeState, cell: number) => rules.reduce(s, { type: 'MOVE', payload: { cell } }, 0);

describe('tic-tac-toe headless', () => {
  it('reports the end of the game only', () => {
    const s = rules.init('e', rules.parseConfig({}));
    const next = move(s, 4);
    expect(ticTacToeEvents(s, next)).toEqual([]);
    expect(ticTacToeEvents(next, { ...next, over: true, outcome: 'win' })).toEqual([{ kind: 'complete' }]);
  });

  it('names squares and says whose turn it is', () => {
    expect(ticTacToeCellName(0)).toBe('A1');
    expect(ticTacToeCellName(8)).toBe('C3');
    const s = rules.init('s', rules.parseConfig({}));
    const text = ticTacToeText(defaultLabels);
    expect(ticTacToeStatus(s, defaultLabels)).toBe(text.yourTurn);
    expect(ticTacToeStatus(rules.init('s', rules.parseConfig({ misere: true })), defaultLabels)).toBe(text.yourTurnMisere);
    const next = move(s, 4);
    expect(ticTacToeStatus(next, defaultLabels)).toContain('Computer played');
    expect(ticTacToeStatus({ ...next, over: true }, defaultLabels)).toBeNull();
  });

  it('takes its words from the labels when a language pack has them', () => {
    const labels = { ...defaultLabels, gameText: { game_tic_tac_toe_001: { yourTurn: 'À vous' } } };
    expect(ticTacToeStatus(rules.init('s', rules.parseConfig({})), labels)).toBe('À vous');
  });

  it('plays your mark, then the reply, ending on the real state', () => {
    const s = rules.init('f', rules.parseConfig({}));
    const next = move(s, 4);
    const frames = ticTacToeFrames(s, next)!;
    expect(frames).toHaveLength(2);
    expect(frames[0].by).toBe('you');
    expect(frames[0].state.board[4]).toBe(1);
    expect(frames[0].state.board.filter((c) => c === -1)).toHaveLength(0);
    expect(frames[1].state).toBe(next);
    expect(ticTacToeFrames(next, next)).toBeNull();
  });

  it('has a note for every switch', () => {
    const keys = (rules.options ?? []).filter((o) => o.kind === 'switch').map((o) => `${o.key}=${!o.choices[0].value}`);
    expect(Object.keys(ticTacToeGuide.switches ?? {}).sort()).toEqual(keys.sort());
    const flipped = guideFor(defaultLabels, 'game_tic_tac_toe_001', { misere: true })!;
    expect(flipped.steps.map((s) => s.title)).toContain('Misère');
  });
});
