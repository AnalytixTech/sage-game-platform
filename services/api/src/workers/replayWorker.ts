/**
 * A replay worker thread. Score checks replay every move a player made, and for the board games
 * that includes the computer's moves, which can take a while on the hard levels. Running them here
 * keeps the API's main thread free for requests and live battles.
 */
import { parentPort } from 'worker_threads';
import { judgeJob, ReplayJob } from '../services/judge';

parentPort?.on('message', (msg: { id: number; job: ReplayJob }) => {
  try {
    parentPort!.postMessage({ id: msg.id, verdict: judgeJob(msg.job) });
  } catch (err) {
    parentPort!.postMessage({ id: msg.id, error: err instanceof Error ? err.message : String(err) });
  }
});
