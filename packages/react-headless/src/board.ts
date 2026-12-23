/** What a leaderboard tells the player, shared by the web and React Native lists. */
import { CompletionResult, Leaderboard, UnrankedReason } from '@sagegames/types';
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
  if (board.entries.length > 0) return null;
  return reason ? labels.noScores : labels.noScoresYet;
}
