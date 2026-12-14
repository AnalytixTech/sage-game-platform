/**
 * A small pool of replay worker threads. Jobs go to the least busy worker; a worker that crashes
 * is replaced and its jobs fail (the caller can retry, as with any failed request).
 */
import fs from 'fs';
import path from 'path';
import { Worker } from 'worker_threads';
import { Logger } from '../observability/logger';
import { Judge, ReplayJob, Verdict } from '../services/judge';

interface Pending {
  resolve: (v: Verdict) => void;
  reject: (e: Error) => void;
}

interface Slot {
  worker: Worker;
  pending: Map<number, Pending>;
}

export interface ReplayPool {
  judge: Judge;
  size: number;
  close(): Promise<void>;
}

/** The compiled worker next to this file (dist/workers/replayWorker.js), if it exists. */
export function defaultWorkerFile(): string | null {
  const file = path.join(__dirname, 'replayWorker.js');
  return fs.existsSync(file) ? file : null;
}

export function createReplayPool(size: number, logger: Logger, workerFile = defaultWorkerFile()): ReplayPool | null {
  if (size < 1 || !workerFile) return null;
  let nextId = 1;
  let closed = false;
  const slots: Slot[] = [];

  const spawn = (index: number) => {
    const worker = new Worker(workerFile);
    const slot: Slot = { worker, pending: new Map() };
    worker.on('message', (msg: { id: number; verdict?: Verdict; error?: string }) => {
      const p = slot.pending.get(msg.id);
      if (!p) return;
      slot.pending.delete(msg.id);
      if (msg.error !== undefined) p.reject(new Error(msg.error));
      else p.resolve(msg.verdict!);
    });
    const fail = (err: Error) => {
      for (const p of slot.pending.values()) p.reject(err);
      slot.pending.clear();
      if (!closed) {
        logger.error('replay worker stopped; starting a new one', { component: 'replay', err });
        spawn(index);
      }
    };
    worker.on('error', fail);
    worker.on('exit', (code) => {
      if (!closed && slots[index] === slot) fail(new Error(`replay worker exited with code ${code}`));
    });
    worker.unref();
    slots[index] = slot;
  };
  for (let i = 0; i < size; i++) spawn(i);

  const judge: Judge = (job: ReplayJob) =>
    new Promise<Verdict>((resolve, reject) => {
      if (closed) return reject(new Error('replay pool is closed'));
      const slot = slots.reduce((a, b) => (b.pending.size < a.pending.size ? b : a));
      const id = nextId++;
      slot.pending.set(id, { resolve, reject });
      slot.worker.postMessage({ id, job });
    });

  return {
    judge,
    size,
    async close() {
      closed = true;
      await Promise.all(slots.map((s) => s.worker.terminate()));
    },
  };
}
