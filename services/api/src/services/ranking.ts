/** Whether a result counts on its game's leaderboard, and why not when it doesn't. */
import { UnrankedReason } from '@sagegames/types';
import { rulesFor } from '../catalog';
import { Db } from '../db/db';
import { SessionRow } from '../http/auth';
import { isPractice } from './progress';

export interface Ranking {
  /** Counts on the game's leaderboard. */
  ranked: boolean;
  /** Counts only because the app shows casual scores: replay-checked, but a modified app could have read hidden information. */
  casual: boolean;
  unrankedReason: UnrankedReason | null;
}

/** Set on a solo result that was fine except for arriving too late to time. Added when it is stored, so older results stay 'flagged'. */
export const LATE_FLAG = 'received_late';

/** The replay's flag for "the server saw far more time pass than the game claims to have taken". */
const TIME_FLAG = 'time_compressed';

/**
 * Whether lateness is the only thing wrong with a result. The server sees when a game started and
 * when its result arrived, nothing in between, so a phone that was offline looks the same as
 * someone who took far longer than they claim. Such a result earns streak and XP but no rank.
 */
export function arrivedLate(flags: string[], afterWindow: boolean): boolean {
  return flags.every((f) => f === TIME_FLAG) && (afterWindow || flags.length > 0);
}

export function isLate(flags: unknown): boolean {
  return Array.isArray(flags) && flags.includes(LATE_FLAG);
}

/** Why a session's result is stored unranked, whatever its score turns out to be. */
export function storedReason(s: Pick<SessionRow, 'ranked' | 'practice' | 'challenge_id' | 'mode' | 'game_id'>): 'practice' | 'challenge' | 'hidden_information' | null {
  if (s.ranked) return null;
  if (isPractice(s)) return 'practice';
  return s.challenge_id ? 'challenge' : 'hidden_information';
}

/** The reason a player would care about most comes first. */
export function rankingOf(r: { reason: string | null; rejected?: boolean; flags?: unknown; isTest: boolean; casualBoards: boolean }): Ranking {
  const casual = r.reason === 'hidden_information' && r.casualBoards;
  const unrankedReason: UnrankedReason | null = r.rejected
    ? 'rejected'
    : r.reason === 'practice'
      ? 'practice'
      : Array.isArray(r.flags) && r.flags.length > 0
        ? isLate(r.flags)
          ? 'late'
          : 'flagged'
        : r.reason === 'challenge'
          ? 'challenge'
          : r.reason && !casual
            ? 'hidden_information'
            : r.isTest
              ? 'test'
              : null;
  return { ranked: unrankedReason === null, casual: unrankedReason === null && casual, unrankedReason };
}

/** Whether solo results of a game reach its board: always, only as casual scores, or never. */
export function soloRanking(gameId: string, casualBoards: boolean): 'yes' | 'casual' | 'no' {
  return rulesFor(gameId)?.soloRanked !== false ? 'yes' : casualBoards ? 'casual' : 'no';
}

/** The app's "Show casual scores on leaderboards" setting. */
export async function casualBoards(q: Db, tenantId: string): Promise<boolean> {
  const row = await q.selectFrom('sagegames_tenants').select('casual_boards').where('id', '=', tenantId).executeTakeFirst();
  return row?.casual_boards ?? false;
}
