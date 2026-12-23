import { describe, expect, it } from 'vitest';
import { LeaderboardEntry } from '@sagegames/types';
import { boardNote, boardRows, defaultLabels, unrankedReasonOf } from '../src';

const entry = (rank: number, externalUserId: string, username?: string): LeaderboardEntry => ({ rank, externalUserId, username, score: 100 - rank, achievedAt: '', gameId: 'g' });
const entries: LeaderboardEntry[] = [{ rank: 1, externalUserId: 'a', score: 1, achievedAt: '', gameId: 'g' }];

describe('what a leaderboard says', () => {
  it('invites a player to be first only when their score can get there', () => {
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'yes' }, null)).toBe(defaultLabels.noScoresYet);
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'casual' }, null)).toBe(defaultLabels.noScoresYet);
    expect(boardNote(defaultLabels, { entries: [] })).toBe(defaultLabels.noScoresYet); // an older server
    for (const reason of ['practice', 'hidden_information', 'flagged', 'late', 'challenge', 'rejected', 'test'] as const) {
      expect(boardNote(defaultLabels, { entries: [], soloRanking: 'yes' }, reason), reason).not.toBe(defaultLabels.noScoresYet);
    }
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'no' })).toBe(defaultLabels.soloNotOnBoard);
  });

  it('explains a missing score under a board that has others, and otherwise says nothing', () => {
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, null)).toBeNull();
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, 'practice')).toBe(defaultLabels.practiceHint);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, 'challenge')).toBe(defaultLabels.challengeNotOnBoard);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'no' }, 'hidden_information')).toBe(defaultLabels.soloNotOnBoard);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, 'late')).toBe(defaultLabels.lateNotOnBoard);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'no' }, 'late')).toBe(defaultLabels.soloNotOnBoard);
  });

  it('works out the reason from what an older server sends', () => {
    expect(unrankedReasonOf({ status: 'verified', valid: true })).toBeNull();
    expect(unrankedReasonOf({ status: 'verified', valid: true }, { practice: true })).toBe('practice');
    expect(unrankedReasonOf({ status: 'verified', valid: true }, { challenge: true })).toBe('challenge');
    expect(unrankedReasonOf({ status: 'verified', valid: false })).toBe('flagged');
    expect(unrankedReasonOf({ status: 'rejected', valid: false })).toBe('rejected');
    expect(unrankedReasonOf({ status: 'verified', valid: true, unrankedReason: 'hidden_information' })).toBe('hidden_information');
  });
});

describe('leaderboard rows', () => {
  const tied = [entry(1, 'a', 'Amara'), entry(2, 'b', 'Bayo'), entry(2, 'c', 'Chidi')];
  const you = (rows: ReturnType<typeof boardRows>) => rows.filter((r) => r.isYou).map((r) => r.key);

  it('marks the player, not everyone with the same rank', () => {
    expect(you(boardRows(defaultLabels, { entries: tied, you: tied[2] }, 2))).toEqual(['c']);
    // The player has no row: a rank passed in marks nobody.
    expect(you(boardRows(defaultLabels, { entries: tied, you: null }, 2))).toEqual([]);
  });

  it('falls back to the rank with an older server, only when it is not shared', () => {
    expect(you(boardRows(defaultLabels, { entries: tied }, 1))).toEqual(['a']);
    expect(you(boardRows(defaultLabels, { entries: tied }, 2))).toEqual([]);
    expect(you(boardRows(defaultLabels, { entries: tied }))).toEqual([]);
  });

  it("adds the player's own row when they are further down", () => {
    const rows = boardRows(defaultLabels, { entries: tied, you: entry(47, 'z', 'Zainab') });
    expect(rows).toHaveLength(4);
    expect(rows[3]).toMatchObject({ rank: 47, name: 'Zainab', isYou: true, apart: true });
    expect(boardRows(defaultLabels, { entries: tied, you: tied[0] })).toHaveLength(3);
  });

  it('never shows an id as a name', () => {
    const rows = boardRows(defaultLabels, { entries: [entry(1, 'user_8f2c'), entry(2, 'user_1a', '')], you: entry(9, 'user_me') });
    expect(rows.map((r) => r.name)).toEqual(['Player', 'Player', 'You']);
  });
});
