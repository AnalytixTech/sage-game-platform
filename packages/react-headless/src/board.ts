/** What a leaderboard tells the player, shared by the web and React Native lists. */
import { CompletionResult, Leaderboard, LeaderboardEntry, UnrankedReason } from '@sagegames/types';
import { SageLabels } from './labels';

/** Why a result isn't on the game's board. Older servers don't say, so it's worked out from what they do send. */
export function unrankedReasonOf(result: Pick<CompletionResult, 'status' | 'valid' | 'unrankedReason'>, playing: { practice?: boolean; challenge?: boolean } = {}): UnrankedReason | null {
  if (result.unrankedReason !== undefined) return result.unrankedReason;
  if (result.status === 'rejected') return 'rejected';
  if (playing.practice) return 'practice';
  if (!result.valid) return 'flagged';
  return playing.challenge ? 'challenge' : null;
}

/**
 * The line under a board, or in place of an empty one. "Be the first!" is only for players whose
 * scores can reach the board; otherwise it says why theirs don't.
 */
export function boardNote(labels: SageLabels, board: Pick<Leaderboard, 'entries' | 'soloRanking'>, reason?: UnrankedReason | null): string | null {
  if (reason === 'practice') return labels.practiceHint;
  if (reason === 'challenge') return labels.challengeNotOnBoard;
  if (reason === 'hidden_information' || board.soloRanking === 'no') return labels.soloNotOnBoard;
  if (reason === 'late') return labels.lateNotOnBoard;
  if (board.entries.length > 0) return null;
  return reason ? labels.noScores : labels.noScoresYet;
}

/** A player's name to show. Never their id: that belongs to your app and means nothing to other players. */
export function playerName(labels: SageLabels, player: { displayName?: string | null } | null | undefined): string {
  return player?.displayName?.trim() || labels.player;
}

/** A picture's address if it can be shown, or null for initials. */
export function pictureOf(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

export interface BoardRow {
  key: string;
  rank: number;
  name: string;
  score: number;
  avatarUrl: string | null;
  isYou: boolean;
  /** The player's own row, added below a board they are not on the first page of. */
  apart: boolean;
}

/**
 * The rows to draw. The player is found by their own row (`you`); an older server doesn't send it,
 * so there `rank` picks them out, but only when nobody shares it.
 */
export function boardRows(labels: SageLabels, board: Pick<Leaderboard, 'entries' | 'you'>, rank?: number | null): BoardRow[] {
  const { entries, you } = board;
  const sharing = rank == null ? [] : entries.filter((e) => e.rank === rank);
  const me = you !== undefined ? you?.externalUserId : sharing.length === 1 ? sharing[0].externalUserId : undefined;
  const row = (e: LeaderboardEntry, apart: boolean): BoardRow => {
    const isYou = e.externalUserId === me;
    return { key: e.externalUserId, rank: e.rank, name: e.username || (isYou ? labels.you : labels.player), score: e.score, avatarUrl: e.avatarUrl ?? null, isYou, apart };
  };
  const rows = entries.map((e) => row(e, false));
  return you && !rows.some((r) => r.isYou) ? [...rows, row(you, true)] : rows;
}
