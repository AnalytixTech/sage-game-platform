/** Shared helpers for tests that play games through the HTTP API, the way the SDK does. */
import { expect } from 'vitest';
import { GameRuntime } from '@sagegames/core';
import { memoryMatchRules, MemoryMatchState } from '@sagegames/game-memory-match';
import { TestEnv } from './setup';

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Sign up a developer, create an app and a key. */
export async function setupApp(env: TestEnv, opts: { mode?: 'live' | 'test'; gameIds?: string[]; name?: string } = {}) {
  const dev = await env.signIn();
  const app = await env.api
    .post('/portal/api/apps')
    .set(auth(dev.token))
    .send({ name: opts.name ?? 'Japabudz', gameIds: opts.gameIds });
  expect(app.status).toBe(201);
  const key = await env.api
    .post(`/portal/api/apps/${app.body.id}/keys`)
    .set(auth(dev.token))
    .send({ label: 'server', mode: opts.mode ?? 'live' });
  expect(key.status).toBe(201);
  return { dev, appId: app.body.id as string, key: key.body.key as string, keyId: key.body.id as string };
}

export async function createSession(env: TestEnv, key: string, body: Record<string, unknown> = {}) {
  const res = await env.api
    .post('/v2/sessions')
    .set(auth(key))
    .send({ gameId: 'game_memory_001', externalUserId: 'user_1', displayName: 'Ada', ...body });
  expect(res.status).toBe(201);
  return res.body as { sessionId: string; sessionToken: string; rulesVersion: number };
}

/** Play Memory Match the way the SDK will: fetch /play, start, play locally, return the log. */
export async function playMemory(env: TestEnv, s: { sessionId: string; sessionToken: string }, mistakes = 0) {
  const play = await env.api.get(`/v2/sessions/${s.sessionId}/play`).set(auth(s.sessionToken));
  expect(play.status).toBe(200);
  const start = await env.api.post(`/v2/sessions/${s.sessionId}/start`).set(auth(s.sessionToken)).send({ rulesVersion: 1 });
  expect(start.status).toBe(200);

  const runtime = new GameRuntime({
    rules: memoryMatchRules,
    seed: play.body.seed,
    config: play.body.config,
    now: env.clock.ms,
  });
  runtime.start();
  const state = runtime.getSnapshot().state as MemoryMatchState;
  const pairs = new Map<string, number[]>();
  state.cards.forEach((c, i) => pairs.set(c.face, [...(pairs.get(c.face) ?? []), i]));
  const list = Array.from(pairs.values());

  for (let m = 0; m < mistakes; m++) {
    env.clock.advance(800);
    runtime.dispatch('FLIP', { index: list[0][0] });
    env.clock.advance(800);
    runtime.dispatch('FLIP', { index: list[1][0] });
  }
  for (const [a, b] of list) {
    env.clock.advance(800);
    runtime.dispatch('FLIP', { index: a });
    env.clock.advance(800);
    runtime.dispatch('FLIP', { index: b });
  }
  expect(runtime.getSnapshot().ended).toBe(true);
  return { log: runtime.getLog(), clientScore: runtime.getSnapshot().score, play: play.body };
}

/** Create, play and complete a Memory Match session; returns the verified score. */
export async function playAndComplete(
  env: TestEnv,
  key: string,
  body: Record<string, unknown> = {},
  mistakes = 0
): Promise<{ sessionId: string; score: number; body: Record<string, unknown> }> {
  const s = await createSession(env, key, body);
  const { log } = await playMemory(env, s, mistakes);
  const res = await env.api.post(`/v2/sessions/${s.sessionId}/complete`).set(auth(s.sessionToken)).send({ log });
  expect(res.status).toBe(200);
  return { sessionId: s.sessionId, score: res.body.score as number, body: res.body };
}
