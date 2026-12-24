import { describe, expect, it } from 'vitest';
import { allGames, defaultLabels, gameOutcome, outcomeTitle } from '@sagegames/react';

const start = (rules: (typeof allGames)[number]['rules']) => rules.init('outcome', rules.parseConfig({}));

describe('how a game went', () => {
  it('no game is won, lost or drawn before it starts', () => {
    for (const { rules } of allGames) expect(gameOutcome(rules.gameId, start(rules)), rules.gameId).toBeNull();
  });

  it('every two-player game names the winner, not a puzzle’s "Not this time"', () => {
    const versus = allGames.filter((g) => (g.rules as { versus?: unknown }).versus);
    expect(versus.length).toBe(27);
    for (const { rules } of versus) {
      const state = { over: true, versus: {}, cards: [[], []] };
      expect(outcomeTitle(rules.gameId, { ...state, outcome: 'win' }, defaultLabels), rules.gameId).toBe('You won!');
      expect(outcomeTitle(rules.gameId, { ...state, outcome: 'draw' }, defaultLabels), rules.gameId).toBe("It's a draw");
      expect(outcomeTitle(rules.gameId, { ...state, outcome: 'loss' }, defaultLabels), rules.gameId).toBe('Computer won');
    }
  });

  it('puzzles: solved, lost, revealed or only a score', () => {
    const o = (slug: string, state: object) => gameOutcome(`game_${slug}_001`, state);
    expect(o('sudoku', { completed: true })).toBe('win');
    expect(o('memory', { matchedPairs: 6, pairCount: 6 })).toBe('win');
    expect(o('memory', { matchedPairs: 5, pairCount: 6 })).toBeNull();
    expect(o('code_breaker', { over: true, won: false })).toBe('loss');
    expect(o('solitaire', { over: false, won: false })).toBeNull();
    expect(o('crossword', { over: true, black: [true, false, false], revealed: [false, true, false] })).toBe('win');
    expect(o('crossword', { over: true, black: [true, false, false], revealed: [false, true, true] })).toBeNull();
    expect(o('unscramble', { over: true, results: [{ solved: true }, { solved: false }] })).toBeNull();
    expect(o('unscramble', { over: true, results: [{ solved: false }] })).toBe('loss');
    expect(o('quiz', { over: true, outcome: 'win' })).toBeNull();
    expect(outcomeTitle('game_sudoku_001', { completed: true }, defaultLabels)).toBe('You did it!');
    expect(outcomeTitle('game_hangman_001', { over: true, outcome: 'loss' }, defaultLabels)).toBe('Not this time');
    expect(outcomeTitle('game_five_dice_001', { over: true, outcome: 'loss', cards: [[]] }, defaultLabels)).toBe('Not this time');
    expect(outcomeTitle('game_hearts_001', { over: true, outcome: 'loss' }, defaultLabels)).toBe('You lost this one');
  });
});
