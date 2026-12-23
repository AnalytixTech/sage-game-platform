/**
 * Results that haven't reached the server yet (the connection dropped as a game ended, or the app
 * was closed while offline). Each is kept in the host's PendingStore with its session token, and an
 * index lists them, so `flushPendingResults` can send every one when the app starts, not only when
 * the player reopens that game.
 */
import { ActionLog, CompletionResult } from '@sagegames/types';
import { SageApiError, SageGameClient } from '../api/client';

/**
 * Persists an unsent result so it survives the app being closed while offline.
 * Compatible with React Native AsyncStorage and window.localStorage.
 */
export interface PendingStore {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export const PENDING_PREFIX = 'sagegames:pending:';
export const PENDING_INDEX_KEY = 'sagegames:pending-index';
/** The server takes late results for 7 days after the session expires (unranked, but they count for streak and XP). */
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

interface PendingEntry {
  v: 2;
  log: ActionLog;
  sessionToken: string;
  savedAt: number;
}

/** Results being sent by flushPendingResults, so a launcher opening the same game waits for it. */
const inFlight = new Map<string, Promise<CompletionResult | null>>();

export function pendingFlushFor(sessionId: string): Promise<CompletionResult | null> | undefined {
  return inFlight.get(sessionId);
}

async function readIndex(store: PendingStore): Promise<string[]> {
  try {
    const raw = await store.getItem(PENDING_INDEX_KEY);
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function writeIndex(store: PendingStore, ids: string[]): Promise<void> {
  if (ids.length) await store.setItem(PENDING_INDEX_KEY, JSON.stringify(ids.slice(-50)));
  else await store.removeItem(PENDING_INDEX_KEY);
}

/** The unsent log for a session (also reads results saved by SDK versions before the index). */
export async function readPendingLog(store: PendingStore | undefined, sessionId: string): Promise<ActionLog | null> {
  if (!store) return null;
  try {
    const raw = await store.getItem(PENDING_PREFIX + sessionId);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (value && value.v === 2 && value.log) return value.log as ActionLog;
    return value as ActionLog;
  } catch {
    return null;
  }
}

export async function savePending(store: PendingStore | undefined, sessionId: string, sessionToken: string, log: ActionLog, now = Date.now()): Promise<void> {
  if (!store) return;
  try {
    const entry: PendingEntry = { v: 2, log, sessionToken, savedAt: now };
    await store.setItem(PENDING_PREFIX + sessionId, JSON.stringify(entry));
    const ids = await readIndex(store);
    if (!ids.includes(sessionId)) await writeIndex(store, [...ids, sessionId]);
  } catch {
    // Storage is best-effort.
  }
}

export async function clearPending(store: PendingStore | undefined, sessionId: string): Promise<void> {
  if (!store) return;
  try {
    await store.removeItem(PENDING_PREFIX + sessionId);
    const ids = await readIndex(store);
    if (ids.includes(sessionId)) await writeIndex(store, ids.filter((id) => id !== sessionId));
  } catch {
    // ignore
  }
}

export interface FlushResult {
  /** Results the server accepted now. */
  sent: CompletionResult[];
  /** Kept for later (still offline, or the server was busy). */
  kept: number;
  /** Removed because the server will never accept them (expired, already played, rejected). */
  dropped: number;
}

/**
 * Send every saved result. Call it when the app starts or comes back online; the providers do it
 * once on mount when they have a `pendingStore`. Safe to call again: a result is only removed once
 * the server has answered for it.
 */
export async function flushPendingResults(options: { client: SageGameClient; store: PendingStore; now?: () => number }): Promise<FlushResult> {
  const { client, store } = options;
  const now = options.now?.() ?? Date.now();
  const out: FlushResult = { sent: [], kept: 0, dropped: 0 };
  for (const sessionId of await readIndex(store)) {
    if (inFlight.has(sessionId)) continue;
    let entry: PendingEntry | null = null;
    try {
      const raw = await store.getItem(PENDING_PREFIX + sessionId);
      const value = raw ? JSON.parse(raw) : null;
      entry = value && value.v === 2 ? (value as PendingEntry) : null;
    } catch {
      entry = null;
    }
    if (!entry || now - entry.savedAt > MAX_AGE_MS) {
      await clearPending(store, sessionId);
      out.dropped++;
      continue;
    }
    const sending = (async (): Promise<CompletionResult | null> => {
      try {
        const result = await client.forSession(entry.sessionToken).complete(sessionId, entry.log);
        await clearPending(store, sessionId);
        out.sent.push(result);
        return result;
      } catch (err) {
        const retryable = err instanceof SageApiError ? err.retryable : true;
        if (retryable) out.kept++;
        else {
          await clearPending(store, sessionId);
          out.dropped++;
        }
        return null;
      }
    })();
    inFlight.set(sessionId, sending);
    try {
      await sending;
    } finally {
      inFlight.delete(sessionId);
    }
  }
  return out;
}
