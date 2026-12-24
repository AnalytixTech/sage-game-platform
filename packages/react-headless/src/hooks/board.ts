import { useCallback, useEffect, useRef, useState } from 'react';
import type { Leaderboard, LeaderboardPeriod, SessionCredentials } from '@sagegames/types';
import type { SageLabels } from '../labels';
import { useLeaderboard } from './index';

/** Where a leaderboard's rows come from: a game session, or your own backend. */
export interface BoardSource {
  /** A player's game: the SDK fetches the board itself. */
  session?: SessionCredentials | null;
  /** A board your backend fetched from GET /v2/leaderboards/:gameId, for showing one outside a game. */
  board?: Leaderboard | null;
  /**
   * Fetches a board from your backend for the chosen period. The list shows a tab for each period
   * and calls this when the player picks one.
   */
  loadBoard?: (period: LeaderboardPeriod) => Promise<Leaderboard>;
  /** The tabs, in order. Default with `loadBoard`: today, this week and all time. */
  periods?: LeaderboardPeriod[];
  /** The tab to start on. Default: all time, or the first tab. */
  period?: LeaderboardPeriod;
  /** The player looking, by externalUserId, when the board itself doesn't say (`you`). */
  you?: string | null;
  /** Change it to fetch the board again. */
  refreshKey?: unknown;
}

export const BOARD_PERIODS: LeaderboardPeriod[] = ['today', 'this_week', 'all_time'];
const NO_TABS: LeaderboardPeriod[] = [];

/** A period tab's text. The rolling periods share the wording of their calendar ones. */
export function periodLabel(labels: SageLabels, period: LeaderboardPeriod): string {
  if (period === 'today' || period === 'daily') return labels.boardToday;
  if (period === 'this_week' || period === 'weekly') return labels.boardThisWeek;
  if (period === 'this_month' || period === 'monthly') return labels.boardThisMonth;
  return labels.boardAllTime;
}

/** Mark the player on a board that doesn't say who is looking. */
export function withYou(board: Leaderboard, you: string | null | undefined): Leaderboard {
  if (!you || board.you !== undefined) return board;
  return { ...board, you: board.entries.find((e) => e.externalUserId === you) ?? null };
}

/** The board to draw for a source, with its period tabs. Shared by both LeaderboardList views. */
export function useBoard(source: BoardSource) {
  const { session, board: given, loadBoard, you, refreshKey } = source;
  const own = !!loadBoard || given !== undefined;
  const tabs = source.periods ?? (loadBoard ? BOARD_PERIODS : NO_TABS);
  const [picked, setPicked] = useState<LeaderboardPeriod | null>(null);
  const start = source.period ?? (tabs.includes('all_time') || !tabs.length ? 'all_time' : tabs[0]);
  const period = picked && tabs.includes(picked) ? picked : start;

  const fromSession = useLeaderboard(own ? null : (session ?? null), { scope: 'context', limit: 10, ...(tabs.length ? { period } : {}) }, refreshKey);

  // Boards already fetched stay on screen while they are fetched again.
  const [loaded, setLoaded] = useState<Partial<Record<LeaderboardPeriod, Leaderboard>>>({});
  const [failed, setFailed] = useState<{ period: LeaderboardPeriod; error: Error } | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // An inline loadBoard is a new function on every render; only the period and a retry refetch.
  const loadRef = useRef(loadBoard);
  loadRef.current = loadBoard;
  const canLoad = !!loadBoard;
  useEffect(() => {
    if (!canLoad) return;
    let cancelled = false;
    setLoading(true);
    // Started inside a promise, so a loader that throws straight away is handled like one that rejects.
    Promise.resolve()
      .then(() => loadRef.current!(period))
      .then((b) => {
        if (cancelled) return;
        setLoaded((all) => ({ ...all, [period]: b }));
        setFailed(null);
      })
      .catch((e: unknown) => !cancelled && setFailed({ period, error: e instanceof Error ? e : new Error(String(e)) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [canLoad, period, refreshKey, attempt]);
  const reloadOwn = useCallback(() => setAttempt((n) => n + 1), []);

  const base = { periods: tabs, period, setPeriod: setPicked };
  if (!own) return { ...base, ...fromSession, board: fromSession.board && tabs.length && fromSession.board.period !== period ? null : fromSession.board };
  const first = given && (!canLoad || !tabs.length || given.period === period) ? given : null;
  const board = loaded[period] ?? first;
  return {
    ...base,
    board: board ? withYou(board, you) : null,
    error: failed?.period === period ? failed.error : null,
    loading: canLoad && loading,
    reload: reloadOwn,
  };
}
