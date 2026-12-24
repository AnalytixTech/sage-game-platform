/**
 * Deciding a session's authoritative outcome: replay the client's action log through the game's
 * rules. Pure and synchronous, so it can run in the API process or in a replay worker thread.
 */
import { replay, ReplayRejected } from '@sagegames/engine';
import { EndedBy } from '@sagegames/types';
import { rulesFor } from '../catalog';

export interface ReplayJob {
  gameId: string;
  seed: string;
  config: unknown;
  log: unknown;
  /** Wall-clock ms the server saw between start and the log arriving. */
  serverElapsedMs?: number;
}

export interface Verdict {
  status: 'verified' | 'rejected';
  score: number;
  durationMs: number;
  result: unknown;
  flags: string[];
  rejectCode: string | null;
  /** How play ended: the game was finished, the player left early, or time ran out. */
  endedBy?: EndedBy | null;
}

/** Runs a replay somewhere (this thread or a worker) and resolves with the verdict. */
export type Judge = (job: ReplayJob) => Promise<Verdict>;

export function judgeJob(job: ReplayJob): Verdict {
  const gameRules = rulesFor(job.gameId);
  if (!gameRules) throw new Error(`No rules for ${job.gameId}`);
  try {
    const outcome = replay(gameRules, { seed: job.seed, config: job.config, log: job.log, serverElapsedMs: job.serverElapsedMs });
    return {
      status: 'verified',
      score: outcome.score,
      durationMs: Math.round(outcome.activeMs),
      result: outcome.result,
      flags: outcome.flags,
      rejectCode: null,
      endedBy: outcome.expired || (!outcome.over && (job.log as { reason?: unknown }).reason === 'timeout') ? 'timeout' : outcome.over ? 'completed' : 'quit',
    };
  } catch (err) {
    if (!(err instanceof ReplayRejected)) throw err;
    return { status: 'rejected', score: 0, durationMs: 0, result: {}, flags: [], rejectCode: err.code };
  }
}

/** The default judge: replays on the calling thread. */
export const inlineJudge: Judge = async (job) => judgeJob(job);
