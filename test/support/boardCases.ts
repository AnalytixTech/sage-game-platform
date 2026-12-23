/** Leaderboard, name and picture checks shared by the web and React Native packages. */
import { createElement as h, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Leaderboard, LeaderboardEntry } from '@sagegames/types';

export const ADA = 'https://cdn.example.test/ada.jpg';

const entry = (rank: number, externalUserId: string, username?: string, avatarUrl: string | null = null): LeaderboardEntry => ({
  rank, externalUserId, username, avatarUrl, score: 1000 - rank, achievedAt: '', gameId: 'game_ayo_001',
});

/** As GET /v2/leaderboards/:gameId answers. */
export const boardOf = (entries: LeaderboardEntry[], extra: Partial<Leaderboard> = {}): Leaderboard => ({
  gameId: 'game_ayo_001', period: 'all_time', totalPlayers: entries.length, soloRanking: 'yes', casual: false, entries, ...extra,
});

export const named = [entry(1, 'u_ada', 'Ada', ADA), entry(2, 'u_bayo', 'Bayo'), entry(3, 'u_7f3a9c')];
export const plain = [entry(1, 'u_ada', 'Ada'), entry(2, 'u_bayo', 'Bayo')];
export const zainab = entry(47, 'u_zainab', 'Zainab');

/** Draw one component inside a provider. Effects don't run, so nothing is fetched. */
export const drawIn = (Provider: unknown, games: unknown, child: ReactNode, props: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(Provider as never, { games, baseUrl: 'https://mock.test', ...props }, child));
