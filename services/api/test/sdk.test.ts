import http from 'http';
import { AddressInfo } from 'net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AnyGameRules, SessionCredentials } from '@sagegames/types';
import { flushPendingResults, LauncherEvent, PENDING_INDEX_KEY, PendingStore, SageGameClient, SessionController, SessionRequest } from '@sagegames/core';
import { memoryMatchRules, MemoryMatchState } from '@sagegames/game-memory-match';
import { quizMasterRules } from '@sagegames/game-quiz-master';
import { ayoRules } from '@sagegames/game-ayo';
import { createApp } from '../src/app';
import { createTestEnv, TestEnv } from './support/setup';

const RULES: Record<string, AnyGameRules> = {
  [ayoRules.gameId]: ayoRules,
  [memoryMatchRules.gameId]: memoryMatchRules,
  [quizMasterRules.gameId]: quizMasterRules,
};

/** In-memory PendingStore (stands in for AsyncStorage). */
function memoryStore(): PendingStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('SDK SessionController against the real API', () => {
  let env: TestEnv;
  let server: http.Server;
  let baseUrl: string;
  let apiKey: string;

  beforeEach(async () => {
    env = await createTestEnv();
    server = http.createServer(createApp(env.ctx));
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const dev = await env.signIn();
    const app = await env.api.post('/portal/api/apps').set({ Authorization: `Bearer ${dev.token}` }).send({ name: 'Japabudz' });
    apiKey = (await env.api.post(`/portal/api/apps/${app.body.id}/keys`).set({ Authorization: `Bearer ${dev.token}` }).send({})).body.key;
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await env.close();
  });

  /** What a host backend endpoint does: create a session with the API key. */
  const hostCreatesSession = async (gameId = memoryMatchRules.gameId): Promise<SessionCredentials> => {
    const res = await fetch(`${baseUrl}/v2/sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId, externalUserId: 'user_1', displayName: 'Ada', contextId: 'group:1' }),
    });
    return res.json();
  };

  const playPerfectMemory = (controller: SessionController) => {
    const runtime = controller.getSnapshot().runtime!;
    const state = runtime.getSnapshot().state as MemoryMatchState;
    const pairs = new Map<string, number[]>();
    state.cards.forEach((c, i) => pairs.set(c.face, [...(pairs.get(c.face) ?? []), i]));
    for (const [a, b] of pairs.values()) {
      env.clock.advance(700);
      runtime.dispatch('FLIP', { index: a });
      env.clock.advance(700);
      runtime.dispatch('FLIP', { index: b });
    }
  };

  const waitFor = async (predicate: () => boolean) => {
    for (let i = 0; i < 200 && !predicate(); i++) await new Promise((r) => setTimeout(r, 5));
    expect(predicate()).toBe(true);
  };

  it('plays a game end to end and reports the verified result once', async () => {
    const events: LauncherEvent[] = [];
    const completions: unknown[] = [];
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: (id) => RULES[id],
      getSession: () => hostCreatesSession(),
      now: env.clock.ms,
      onEvent: (e) => {
        events.push(e);
        if (e.type === 'completed') completions.push(e.result);
      },
    });

    await controller.load();
    expect(controller.getSnapshot().phase).toBe('ready');
    await controller.begin();
    expect(controller.getSnapshot().phase).toBe('playing');

    playPerfectMemory(controller);
    await waitFor(() => controller.getSnapshot().phase === 'result');

    const { result } = controller.getSnapshot();
    expect(result).toMatchObject({ status: 'verified', valid: true, score: 900, rank: 1 });
    expect(completions).toHaveLength(1);
    expect(events.map((e) => e.type)).toEqual(['loaded', 'started', 'ended', 'completed']);

    // Play again asks the host for a fresh session.
    await controller.playAgain();
    expect(controller.getSnapshot().phase).toBe('ready');
    expect(controller.getSnapshot().play!.sessionId).not.toBe(result!.sessionId);
  });

  it('a pick on the intro card asks the host for a new session with that config, and Play again keeps it', async () => {
    const requests: (SessionRequest | undefined)[] = [];
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: (id) => RULES[id],
      getSession: async (request?: SessionRequest) => {
        requests.push(request);
        const res = await fetch(`${baseUrl}/v2/sessions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ gameId: ayoRules.gameId, externalUserId: 'user_1', config: request?.config }),
        });
        return res.json();
      },
      now: env.clock.ms,
    });
    await controller.load();
    expect(requests).toEqual([undefined]);
    const first = controller.getSnapshot().play!.sessionId;

    await controller.choose({ level: 'hard' });
    expect(controller.getSnapshot().phase).toBe('ready');
    expect(controller.getSnapshot().play!.sessionId).not.toBe(first);
    expect(controller.getSnapshot().play!.config).toMatchObject({ level: 'hard' });

    await controller.choose({ variant: 'oware' });
    expect(requests[2]).toEqual({ config: { level: 'hard', variant: 'oware', mustFeed: true, skipStart: true, chainCapture: true } });
    expect(controller.getSnapshot().play!.config).toMatchObject({ level: 'hard', variant: 'oware' });

    // Once play has started a pick is ignored.
    await controller.begin();
    await controller.choose({ level: 'easy' });
    expect(requests).toHaveLength(3);
    controller.getSnapshot().runtime!.finish('quit');
    await waitFor(() => controller.getSnapshot().phase === 'result');
    await controller.playAgain();
    expect(requests[3]).toEqual({ config: { level: 'hard', variant: 'oware', mustFeed: true, skipStart: true, chainCapture: true } });
  });

  it('keeps an unsent result across an app restart and submits it on the next load', async () => {
    const creds = await hostCreatesSession();
    const store = memoryStore();
    let online = true;
    const flakyFetch: typeof fetch = (input, init) =>
      online ? fetch(input, init) : Promise.reject(new TypeError('Network request failed'));

    const first = new SessionController({
      client: new SageGameClient({ baseUrl, fetch: flakyFetch }),
      resolveRules: (id) => RULES[id],
      session: creds,
      pendingStore: store,
      now: env.clock.ms,
      retryDelaysMs: [1, 1],
    });
    await first.load();
    await first.begin();
    online = false; // connection drops before the game ends
    playPerfectMemory(first);
    await waitFor(() => first.getSnapshot().phase === 'error');
    expect(first.getSnapshot().error).toMatchObject({ during: 'submit', retryable: true, code: 'network_error' });
    expect([...store.data.keys()].filter((k) => k.startsWith('sagegames:pending:'))).toHaveLength(1);
    first.dispose(); // app closed

    online = true;
    const second = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: (id) => RULES[id],
      session: creds,
      pendingStore: store,
      now: env.clock.ms,
    });
    await second.load();
    await waitFor(() => second.getSnapshot().phase === 'result');
    expect(second.getSnapshot().result).toMatchObject({ status: 'verified', score: 900 });
    expect(store.data.size).toBe(0);
  });

  it('sends every saved result on start, without reopening the game', async () => {
    const store = memoryStore();
    let online = true;
    const flakyFetch: typeof fetch = (input, init) =>
      online ? fetch(input, init) : Promise.reject(new TypeError('Network request failed'));
    const sessions = [await hostCreatesSession(), await hostCreatesSession()];
    for (const creds of sessions) {
      online = true;
      const c = new SessionController({
        client: new SageGameClient({ baseUrl, fetch: flakyFetch }),
        resolveRules: (id) => RULES[id],
        session: creds,
        pendingStore: store,
        now: env.clock.ms,
        retryDelaysMs: [1],
      });
      await c.load();
      await c.begin();
      online = false;
      playPerfectMemory(c);
      await waitFor(() => c.getSnapshot().phase === 'error');
      c.dispose();
    }
    // A result saved by an older SDK (no token, no index) is left for its own launcher.
    store.data.set('sagegames:pending:old', JSON.stringify({ v: 1, actions: [] }));
    expect(JSON.parse(store.data.get(PENDING_INDEX_KEY)!)).toEqual(sessions.map((s) => s.sessionId));

    // Still offline: nothing is lost.
    const offline = await flushPendingResults({ client: new SageGameClient({ baseUrl, fetch: flakyFetch }), store });
    expect(offline).toEqual({ sent: [], kept: 2, dropped: 0 });

    online = true;
    const flushed = await flushPendingResults({ client: new SageGameClient({ baseUrl }), store });
    expect(flushed.sent.map((r) => r.sessionId).sort()).toEqual(sessions.map((s) => s.sessionId).sort());
    expect(flushed.sent.every((r) => r.status === 'verified')).toBe(true);
    expect([...store.data.keys()]).toEqual(['sagegames:pending:old']);
  });

  it('sends a result saved days ago, which counts but is not ranked', async () => {
    const store = memoryStore();
    let online = true;
    const flakyFetch: typeof fetch = (input, init) => (online ? fetch(input, init) : Promise.reject(new TypeError('Network request failed')));
    const c = new SessionController({
      client: new SageGameClient({ baseUrl, fetch: flakyFetch }),
      resolveRules: (id) => RULES[id],
      session: await hostCreatesSession(),
      pendingStore: store,
      now: env.clock.ms,
      retryDelaysMs: [1],
    });
    await c.load();
    await c.begin();
    online = false;
    playPerfectMemory(c);
    await waitFor(() => c.getSnapshot().phase === 'error');
    c.dispose();

    env.clock.advance(3 * 24 * 3600_000);
    const flushed = await flushPendingResults({ client: new SageGameClient({ baseUrl }), store });
    expect(flushed).toMatchObject({ kept: 0, dropped: 0, sent: [{ status: 'verified', score: 900, valid: false, unrankedReason: 'late', progress: { streak: 1 } }] });
    expect(store.data.size).toBe(0);
  });

  it("loads a game's rules on demand once the session says which game it is", async () => {
    const asked: string[] = [];
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: async (id) => {
        asked.push(id);
        await new Promise((r) => setTimeout(r, 5)); // a dynamic import()
        return RULES[id];
      },
      getSession: () => hostCreatesSession(),
      now: env.clock.ms,
    });
    await controller.load();
    expect(controller.getSnapshot().error).toBeNull();
    expect(asked).toEqual([memoryMatchRules.gameId]);
    expect(controller.getSnapshot()).toMatchObject({ phase: 'ready', rules: memoryMatchRules });
  });

  it('retries a failed submission and succeeds', async () => {
    let failures = 2;
    const flaky: typeof fetch = (input, init) => {
      if (String(input).endsWith('/complete') && failures-- > 0) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'Bad gateway' }), { status: 502 }));
      }
      return fetch(input, init);
    };
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl, fetch: flaky }),
      resolveRules: (id) => RULES[id],
      getSession: () => hostCreatesSession(),
      now: env.clock.ms,
      retryDelaysMs: [1, 1, 1],
    });
    await controller.load();
    await controller.begin();
    playPerfectMemory(controller);
    await waitFor(() => controller.getSnapshot().phase === 'result');
    expect(controller.getSnapshot().result!.valid).toBe(true);
  });

  it('asks for an SDK update when the server runs newer rules', async () => {
    const outdated = { ...memoryMatchRules, rulesVersion: 0 };
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: () => outdated,
      getSession: () => hostCreatesSession(),
    });
    await controller.load();
    expect(controller.getSnapshot().error).toMatchObject({ code: 'sdk_update_required', retryable: false });
  });

  it('refuses a session that was already played', async () => {
    const creds = await hostCreatesSession();
    const make = () =>
      new SessionController({ client: new SageGameClient({ baseUrl }), resolveRules: (id) => RULES[id], session: creds, now: env.clock.ms });
    const first = make();
    await first.load();
    await first.begin();
    first.quit();
    await waitFor(() => first.getSnapshot().phase === 'result');

    const second = make();
    await second.load();
    expect(second.getSnapshot().error?.code).toBe('already_completed');
  });

  it('surfaces a quiz timeout as a completed game when the timer runs out', async () => {
    const controller = new SessionController({
      client: new SageGameClient({ baseUrl }),
      resolveRules: (id) => RULES[id],
      getSession: () => hostCreatesSession(quizMasterRules.gameId),
      now: env.clock.ms,
    });
    await controller.load();
    await controller.begin();
    env.clock.advance(10 * 20_000 + 1000); // every question times out
    controller.tick();
    await waitFor(() => controller.getSnapshot().phase === 'result');
    expect(controller.getSnapshot().result).toMatchObject({ status: 'verified', score: 0 });
  });
  it('switches practice on and off, and shares a beat-my-score challenge friends can play', async () => {
    const requests: (SessionRequest | undefined)[] = [];
    const getSession = (externalUserId: string, challengeId?: string) => async (request?: SessionRequest) => {
      requests.push(request);
      const res = await fetch(`${baseUrl}/v2/sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: memoryMatchRules.gameId, externalUserId, challengeId, ranked: request?.practice ? false : undefined }),
      });
      return res.json();
    };
    const controller = new SessionController({ client: new SageGameClient({ baseUrl }), resolveRules: (id) => RULES[id], getSession: getSession('ada'), now: env.clock.ms });
    await controller.load();
    expect(controller.practice).toBe(false);

    await controller.setPractice(true);
    expect(requests[1]).toEqual({ practice: true });
    expect(controller.practice).toBe(true);
    await controller.begin();
    playPerfectMemory(controller);
    await waitFor(() => controller.getSnapshot().phase === 'result');
    expect(controller.getSnapshot().result).toMatchObject({ valid: true, progress: null });

    // Play again keeps practice; switching it off brings back ranked games with progress.
    await controller.playAgain();
    expect(controller.practice).toBe(true);
    await controller.setPractice(false);
    expect(controller.practice).toBe(false);
    await controller.begin();
    playPerfectMemory(controller);
    await waitFor(() => controller.getSnapshot().phase === 'result');
    expect(controller.getSnapshot().result!.progress).toMatchObject({ streak: 1, xpGained: 10 });

    const made = await controller.createChallenge();
    expect(made).toMatchObject({ kind: 'friend', targetScore: 900 });

    const friend = new SessionController({ client: new SageGameClient({ baseUrl }), resolveRules: (id) => RULES[id], getSession: getSession('ben', made.challengeId), now: env.clock.ms });
    await friend.load();
    expect(friend.getSnapshot().play!.challengeId).toBe(made.challengeId);
    await friend.begin();
    playPerfectMemory(friend);
    await waitFor(() => friend.getSnapshot().phase === 'result');
    const board = await friend.challenge();
    expect(board!.challenge.targetScore).toBe(900);
    expect(board!.beat).toBe(false);
    expect(board!.entries.map((e) => e.externalUserId).sort()).toEqual(['ada', 'ben']);
  });
});
