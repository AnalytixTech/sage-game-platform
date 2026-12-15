import { describe, expect, it } from 'vitest';
import { defaultLabels, knockoutBracket, knockoutRoundCount, leagueRounds, roundName, shortDuration, tournamentStatusLine, yourLiveGame } from '@sagegames/react-headless';
import { knockoutFinished, knockoutSemis, knockoutWithByes, league, openTournament } from './tournamentFixtures';

const L = defaultLabels;

describe('knockout bracket', () => {
  it('names rounds from the final back', () => {
    expect([1, 2, 3, 4].map((r) => roundName(L, r, 4))).toEqual(['Round 1', 'Quarter-finals', 'Semi-finals', 'Final']);
    expect(roundName(L, 2, 5, 'league')).toBe('Round 2');
  });

  it('lays out every round, filling places still to come from the games before', () => {
    const rounds = knockoutBracket(knockoutSemis, L, 'ada');
    expect(rounds.map((r) => [r.name, r.games.length, r.current])).toEqual([
      ['Quarter-finals', 4, false],
      ['Semi-finals', 2, true],
      ['Final', 1, false],
    ]);
    const [qf] = rounds;
    expect(qf.games[1].sides.map((s) => [s.name, s.seed, s.result])).toEqual([
      ['Bayo', 2, 'lost'],
      ['Gbenga', 7, 'won'],
    ]);
    // The second semi-final is still being played, so one place in the final is still open.
    expect(rounds[1].games[1].status).toBe('playing');
    const final = rounds[2].games[0];
    expect(final.status).toBe('upcoming');
    expect(final.game).toBeNull();
    expect(final.sides.map((s) => [s.id, s.name, s.result])).toEqual([
      ['ada', 'Ada', 'waiting'],
      [null, 'To be decided', 'tbd'],
    ]);
    // Ada's games are marked as hers, all the way to the final.
    expect(rounds.map((r) => r.games.filter((g) => g.yours).length)).toEqual([1, 1, 1]);
    expect(final.sides[0].you).toBe(true);
  });

  it('shows byes and sends their players on to the next round', () => {
    const rounds = knockoutBracket(knockoutWithByes, L);
    expect(rounds[0].games[0].sides.map((s) => [s.name, s.result])).toEqual([
      ['Ada', 'won'],
      ['Bye', 'bye'],
    ]);
    expect(rounds[1].games[0].sides.map((s) => s.id)).toEqual(['ada', 'bayo']);
    expect(rounds[1].games[1].sides.map((s) => s.id)).toEqual([null, null]);
  });

  it('works out the rounds before the start, from the players', () => {
    expect(knockoutRoundCount(openTournament)).toBe(2);
    const rounds = knockoutBracket(openTournament, L);
    expect(rounds.map((r) => r.games.length)).toEqual([2, 1]);
    expect(rounds.flatMap((r) => r.games).every((g) => g.sides.every((s) => s.result === 'tbd'))).toBe(true);
  });

  it('marks the winner of a finished tournament', () => {
    const final = knockoutBracket(knockoutFinished, L)[1].games[0];
    expect(final.sides.map((s) => s.result)).toEqual(['lost', 'won']);
  });
});

describe('league games', () => {
  it('lists the rounds drawn so far, draws and byes included', () => {
    const rounds = leagueRounds(league, L, 'bayo');
    expect(rounds.map((r) => [r.name, r.current])).toEqual([
      ['Round 1', false],
      ['Round 2', true],
    ]);
    expect(rounds[0].games[1].sides.map((s) => s.result)).toEqual(['draw', 'draw']);
    expect(rounds[1].games[1].yours).toBe(true);
  });
});

describe('status line and your game', () => {
  const now = Date.parse('2027-01-09T12:30:00.000Z');

  it('says where the tournament stands', () => {
    expect(tournamentStatusLine(knockoutSemis, L, null, now)).toBe('Semi-finals · Round 2 of 3 · 5h 30m left');
    expect(tournamentStatusLine(league, L, null, now)).toBe('Round 2 of 3 · 5h 30m left');
    expect(tournamentStatusLine(knockoutFinished, L, null, now)).toBe('Chidi won the tournament');
    expect(tournamentStatusLine(knockoutFinished, L, 'chidi', now)).toBe('You won the tournament!');
    expect(tournamentStatusLine({ ...openTournament, startsAt: null }, L)).toBe('Not started yet');
    expect(tournamentStatusLine(openTournament, L)).toMatch(/^Starts /);
    expect(tournamentStatusLine({ ...openTournament, status: 'cancelled' }, L)).toBe('Cancelled');
  });

  it('finds the game you have to play now', () => {
    expect(yourLiveGame(knockoutSemis, 'chidi')?.slot).toBe(1);
    expect(yourLiveGame(knockoutSemis, 'ada')).toBeNull();
    expect(yourLiveGame(knockoutSemis, null)).toBeNull();
  });

  it('writes short times', () => {
    expect(shortDuration(12 * 60_000)).toBe('12m');
    expect(shortDuration(5 * 3_600_000 + 20 * 60_000)).toBe('5h 20m');
    expect(shortDuration(2 * 86_400_000 + 4 * 3_600_000)).toBe('2d 4h');
    expect(shortDuration(-5)).toBe('0m');
  });
});
