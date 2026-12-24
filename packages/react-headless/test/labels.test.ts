import { describe, expect, it } from 'vitest';
import { choiceName, defaultLabels, fmt, optionName, tsoroHoleName } from '@sagegames/react-headless';

describe('label formatting', () => {
  it('fills values and picks English plural forms', () => {
    expect(fmt(defaultLabels, defaultLabels.a11yYourPit, { pit: 2, n: 1 })).toBe('Your pit 2, 1 seed');
    expect(fmt(defaultLabels, defaultLabels.a11yYourPit, { pit: 2, n: 4 })).toBe('Your pit 2, 4 seeds');
    expect(fmt(defaultLabels, defaultLabels.a11yBoardSize, { n: 8 })).toBe('8 by 8 board');
    expect(fmt('en', 'Hello {name}', {})).toBe('Hello {name}');
  });

  it('uses the plural forms of the labels locale', () => {
    const ar = { locale: 'ar' };
    const t = '{n, plural, zero {none} one {one} two {two} few {few} many {many} other {other}}';
    expect([0, 1, 2, 3, 11, 100].map((n) => fmt(ar, t, { n }))).toEqual(['none', 'one', 'two', 'few', 'many', 'other']);
    expect(fmt('fr', '{n, plural, one {# graine} other {# graines}}', { n: 0 })).toBe('0 graine');
    expect(fmt('en', '{n, plural, =0 {no cards} one {# card} other {# cards}}', { n: 0 })).toBe('no cards');
  });

  it('names options and choices from labels, falling back to the game', () => {
    const labels = { ...defaultLabels, optionNames: { level: 'Niveau' }, choiceNames: { 'level.easy': 'Facile' } };
    expect(optionName(labels, { key: 'level', label: 'Level' })).toBe('Niveau');
    expect(optionName(labels, { key: 'variant', label: 'Grid' })).toBe('Grid');
    expect(choiceName(labels, 'level', { value: 'easy', label: 'Easy' })).toBe('Facile');
    expect(choiceName(labels, 'level', { value: 'hard', label: 'Hard' })).toBe('Hard');
  });

  it('describes Tsoro holes in the given labels', () => {
    const labels = { ...defaultLabels, a11yTsoroYourPit: 'Mon trou {pit} ({row}), {n}', a11yOuterRow: 'extérieur' };
    expect(tsoroHoleName(0, 0, 3, labels)).toMatch(/^Mon trou \d \(extérieur\), 3$/);
  });
});

describe('friendLabels', () => {
  it('names the other player where the games say "computer"', async () => {
    const { defaultLabels, friendLabels } = await import('../src/labels');
    const l = friendLabels(defaultLabels, 'Bayo');
    expect(l.computer).toBe('Bayo');
    expect(l.computerPlayed).toBe('Bayo moved. Your turn.');
    expect(l.a11yComputerPiece).toBe('Bayo piece');
    expect(friendLabels(defaultLabels, null).computer).toBe('Opponent');
    expect(l.youWon).toBe(defaultLabels.youWon);
  });
});

describe('the line under the board in Play a friend', () => {
  it('says whose move it is until the move comes back', async () => {
    const { friendLabels, ticTacToeStatus } = await import('@sagegames/react-headless');
    const { ticTacToeRules } = await import('@sagegames/game-tic-tac-toe');
    const state = ticTacToeRules.init('s', ticTacToeRules.parseConfig({}));
    expect(ticTacToeStatus(state, defaultLabels)).toBe('Your turn: tap an empty square');
    expect(ticTacToeStatus(state, friendLabels(defaultLabels, 'Ada'))).toBe('Your turn: tap an empty square');
    expect(ticTacToeStatus(state, friendLabels(defaultLabels, 'Ada', 'Waiting for Ada…'))).toBe('Waiting for Ada…');
    expect(ticTacToeStatus({ ...state, over: true }, friendLabels(defaultLabels, 'Ada', 'Waiting for Ada…'))).toBeNull();
  });
});
