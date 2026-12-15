/** Sample tournaments for the bracket tests and the playground (?view=tournament). */
import type { TournamentView } from '@sagegames/types';

type Player = TournamentView['players'][number];
type Game = TournamentView['games'][number];

const NAMES: Record<string, string> = {
  ada: 'Ada',
  bayo: 'Bayo',
  chidi: 'Chidi',
  dami: 'Dami',
  efe: 'Efe',
  funke: 'Funke',
  gbenga: 'Gbenga',
  halima: 'Halima',
};

const DUE = '2027-01-09T18:00:00.000Z';

function player(id: string, seed: number, rank: number, extra: Partial<Player> = {}): Player {
  return { rank, externalUserId: id, displayName: NAMES[id] ?? id, seed, points: 0, wins: 0, draws: 0, losses: 0, eliminatedRound: null, ...extra };
}

function game(round: number, slot: number, a: string | null, b: string | null, status: Game['status'], winner: string | null = null): Game {
  return { round, slot, players: [a, b], matchId: status === 'bye' ? null : `m_${round}_${slot}`, winner, status, dueAt: status === 'playing' ? DUE : null };
}

const base = {
  gameId: 'game_ayo_001',
  config: {},
  contextId: null,
  maxPlayers: 16,
  roundHours: 24,
  startsAt: '2027-01-08T18:00:00.000Z',
  finishedAt: null,
  winner: null,
};

/** Eight players, the semi-finals under way: one over, one still being played. */
export const knockoutSemis: TournamentView = {
  ...base,
  tournamentId: 'tour_semis',
  name: 'Friday Ayo cup',
  format: 'knockout',
  status: 'running',
  currentRound: 2,
  totalRounds: 3,
  players: [
    player('ada', 1, 1, { wins: 2 }),
    player('chidi', 3, 2, { wins: 1 }),
    player('efe', 5, 3, { wins: 1 }),
    player('gbenga', 7, 4, { wins: 1, losses: 1, eliminatedRound: 2 }),
    player('bayo', 2, 5, { losses: 1, eliminatedRound: 1 }),
    player('dami', 4, 5, { losses: 1, eliminatedRound: 1 }),
    player('funke', 6, 5, { losses: 1, eliminatedRound: 1 }),
    player('halima', 8, 5, { losses: 1, eliminatedRound: 1 }),
  ],
  games: [
    game(1, 0, 'ada', 'halima', 'finished', 'ada'),
    game(1, 1, 'bayo', 'gbenga', 'finished', 'gbenga'),
    game(1, 2, 'chidi', 'funke', 'finished', 'chidi'),
    game(1, 3, 'dami', 'efe', 'finished', 'efe'),
    game(2, 0, 'ada', 'gbenga', 'finished', 'ada'),
    game(2, 1, 'chidi', 'efe', 'playing'),
  ],
};

/** Six players just drawn: the top two seeds have byes into the semi-finals. */
export const knockoutWithByes: TournamentView = {
  ...base,
  tournamentId: 'tour_byes',
  name: 'Draughts knockout',
  gameId: 'game_draughts_001',
  format: 'knockout',
  status: 'running',
  currentRound: 1,
  totalRounds: 3,
  players: ['ada', 'bayo', 'chidi', 'dami', 'efe', 'funke'].map((id, i) => player(id, i + 1, i + 1)),
  games: [
    game(1, 0, 'ada', null, 'bye', 'ada'),
    game(1, 1, 'bayo', null, 'bye', 'bayo'),
    game(1, 2, 'chidi', 'funke', 'playing'),
    game(1, 3, 'dami', 'efe', 'playing'),
  ],
};

/** Four players: Ada beat Dami and Bayo drew with Chidi in round 1; round 2 being played. */
export const league: TournamentView = {
  ...base,
  tournamentId: 'tour_league',
  name: 'Office Whot league',
  gameId: 'game_whot_001',
  format: 'league',
  status: 'running',
  currentRound: 2,
  totalRounds: 3,
  roundHours: 168,
  players: [
    player('ada', 1, 1, { points: 3, wins: 1 }),
    player('bayo', 2, 2, { points: 1, draws: 1 }),
    player('chidi', 3, 2, { points: 1, draws: 1 }),
    player('dami', 4, 4, { losses: 1 }),
  ],
  games: [
    game(1, 0, 'ada', 'dami', 'finished', 'ada'),
    game(1, 1, 'bayo', 'chidi', 'finished', null),
    game(2, 0, 'chidi', 'ada', 'playing'),
    game(2, 1, 'dami', 'bayo', 'playing'),
  ],
};

/** Four players, all over: Chidi won. */
export const knockoutFinished: TournamentView = {
  ...base,
  tournamentId: 'tour_done',
  name: 'Tsoro cup',
  gameId: 'game_tsoro_001',
  format: 'knockout',
  status: 'finished',
  currentRound: 2,
  totalRounds: 2,
  finishedAt: '2027-01-10T18:00:00.000Z',
  winner: 'chidi',
  players: [
    player('chidi', 3, 1, { wins: 2 }),
    player('ada', 1, 2, { wins: 1, losses: 1, eliminatedRound: 2 }),
    player('bayo', 2, 3, { losses: 1, eliminatedRound: 1 }),
    player('dami', 4, 3, { losses: 1, eliminatedRound: 1 }),
  ],
  games: [game(1, 0, 'ada', 'dami', 'finished', 'ada'), game(1, 1, 'bayo', 'chidi', 'finished', 'chidi'), game(2, 0, 'ada', 'chidi', 'finished', 'chidi')],
};

/** Still taking players. */
export const openTournament: TournamentView = {
  ...base,
  tournamentId: 'tour_open',
  name: 'Saturday Morabaraba',
  gameId: 'game_morabaraba_001',
  format: 'knockout',
  status: 'open',
  currentRound: 0,
  totalRounds: null,
  maxPlayers: 8,
  players: ['ada', 'bayo', 'chidi'].map((id, i) => player(id, i + 1, i + 1)),
  games: [],
};

export const sampleTournaments = { semis: knockoutSemis, byes: knockoutWithByes, league, finished: knockoutFinished, open: openTournament };
