import { describe, expect, it } from 'vitest';
import * as sdk from '@sagegames/react';
import { allGames, defaultLabels, fmt, gameOutcome, outcomeTitle } from '@sagegames/react';
import { friendLabels } from '@sagegames/react-headless';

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

/** Every game's own words, as the SDK exports them. */
const gameWords = Object.entries(sdk as Record<string, unknown>).filter(
  ([name, v]) => /(Text|_TEXT|Words|WORDS)$/.test(name) && v !== null && typeof v === 'object'
) as [string, Record<string, unknown>][];

describe('the words games use', () => {
  it('never say "computer" where a friend may be playing', () => {
    expect(gameWords.length).toBeGreaterThan(20);
    const bad = gameWords.flatMap(([name, words]) =>
      Object.entries(words).filter(([, t]) => typeof t === 'string' && /computer/i.test(t) && t !== 'Computer {n}').map(([k, t]) => `${name}.${k}: ${t}`)
    );
    expect(bad).toEqual([]);
  });

  it('count one thing as one', () => {
    // Code Breaker's rows are always four or more gems.
    const never = ['codeBreakerText.fill', 'codeBreakerText.last'];
    const bad = gameWords.flatMap(([name, words]) =>
      Object.entries(words)
        .filter(([, t]) => typeof t === 'string' && /\b1 (?!(?:\w+ )?(?:less|across|this|is|points?\/)\b)[a-z]+(?<!s)s\b/.test(fmt(defaultLabels, t, { n: 1, moves: 1, count: 1 })))
        .map(([k, t]) => `${name}.${k}: ${fmt(defaultLabels, t as string, { n: 1, moves: 1, count: 1 })}`)
    ).filter((line) => !never.some((k) => line.startsWith(`${k}:`)));
    expect(bad).toEqual([]);
  });
});

describe('watching a friend’s game', () => {
  it('names both players, and says who won instead of "you"', () => {
    const l = friendLabels(defaultLabels, 'Bayo', null, { you: 'Ada', over: 'Ada won' });
    expect([l.you, l.computer, l.friendName]).toEqual(['Ada', 'Bayo', 'Bayo']);
    const over = { over: true, outcome: 'win', endReason: 'checkmate', lastMoves: [] } as never;
    expect(sdk.chessStatus(over, l)).toBe('Ada won');
    expect(sdk.xiangqiStatus(over, l)).toBe('Ada won');
    expect(sdk.chineseCheckersStatus(over, l)).toBe('Ada won');
    expect(sdk.hangmanStatus({ over: true, outcome: 'win', versus: { phase: 'guess' } } as never, l)).toBe('Ada won');
    // The players themselves still read their own side of it.
    expect(sdk.chessStatus(over, friendLabels(defaultLabels, 'Bayo'))).not.toContain('Ada');
  });
});
