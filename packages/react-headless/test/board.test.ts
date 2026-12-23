import { describe, expect, it } from 'vitest';
import { LeaderboardEntry } from '@sagegames/types';
import { boardNote, defaultLabels, unrankedReasonOf } from '../src';

const entries: LeaderboardEntry[] = [{ rank: 1, externalUserId: 'a', score: 1, achievedAt: '', gameId: 'g' }];

describe('what a leaderboard says', () => {
  it('invites a player to be first only when their score can get there', () => {
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'yes' }, null)).toBe(defaultLabels.noScoresYet);
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'casual' }, null)).toBe(defaultLabels.noScoresYet);
    expect(boardNote(defaultLabels, { entries: [] })).toBe(defaultLabels.noScoresYet); // an older server
    for (const reason of ['practice', 'hidden_information', 'flagged', 'challenge', 'rejected', 'test'] as const) {
      expect(boardNote(defaultLabels, { entries: [], soloRanking: 'yes' }, reason), reason).not.toBe(defaultLabels.noScoresYet);
    }
    expect(boardNote(defaultLabels, { entries: [], soloRanking: 'no' })).toBe(defaultLabels.soloNotOnBoard);
  });

  it('explains a missing score under a board that has others, and otherwise says nothing', () => {
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, null)).toBeNull();
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, 'practice')).toBe(defaultLabels.practiceHint);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'yes' }, 'challenge')).toBe(defaultLabels.challengeNotOnBoard);
    expect(boardNote(defaultLabels, { entries, soloRanking: 'no' }, 'hidden_information')).toBe(defaultLabels.soloNotOnBoard);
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
