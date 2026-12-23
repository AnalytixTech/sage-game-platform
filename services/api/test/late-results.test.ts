/** Results that arrive long after the game ended: kept and counted for progress, never ranked. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auth, createSession, playAndComplete, playMemory, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const GAME = 'game_memory_001';

describe('late results', () => {
  let env: TestEnv;
  let key: string;
  let appId: string;
  beforeEach(async () => {
    env = await createTestEnv();
    ({ key, appId } = await setupApp(env));
  });
  afterEach(async () => {
    await env.close();
  });

  const send = (s: { sessionId: string; sessionToken: string }, log: unknown) =>
    env.api.post(`/v2/sessions/${s.sessionId}/complete`).set(auth(s.sessionToken)).send({ log });
  const board = async () => (await env.api.get(`/v2/leaderboards/${GAME}`).set(auth(key))).body.entries as Array<{ externalUserId: string; score: number }>;
  const progress = async (user = 'user_1') => (await env.api.get(`/v2/users/${user}/progress`).set(auth(key))).body;
  /** Play a game, then send it `lateMs` after it ended. */
  async function playLate(lateMs: number, body: Record<string, unknown> = {}, mistakes = 0) {
    const s = await createSession(env, key, body);
    const { log } = await playMemory(env, s, mistakes);
    env.clock.advance(lateMs);
    return { ...s, log, res: await send(s, log) };
  }

  it('ranks a result inside the allowance as before', async () => {
    const { res } = await playLate(50_000);
    expect(res.body).toMatchObject({ valid: true, ranked: true, unrankedReason: null, flags: [], rank: 1 });
  });

  it('accepts a late result with streak and XP, but no rank, personal best or game badges', async () => {
    await env.db.updateTable('sagegames_tenants').set({ webhook_url: 'https://example.test/hooks' }).where('id', '=', appId).execute();
    const first = await playAndComplete(env, key, {}, 2);
    const xp = (await progress()).xp;

    const { res, sessionId, sessionToken, log } = await playLate(20 * MIN);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'verified', valid: false, ranked: false, casual: false, unrankedReason: 'late', rank: null });
    expect(res.body.flags).toEqual(['time_compressed', 'received_late']);
    expect(res.body.score).toBeGreaterThan(first.score);
    expect(res.body.progress).toMatchObject({ streak: 1, personalBest: false });
    expect(res.body.progress.achievements.filter((a: { gameId: string | null }) => a.gameId !== null)).toEqual([]);
    expect((await progress()).xp).toBeGreaterThan(xp);
    // The better score didn't reach the board or the player's best.
    expect((await board()).map((e) => e.score)).toEqual([first.score]);
    const stats = await env.db.selectFrom('sagegames_player_stats').select(['highest_score', 'games_completed']).executeTakeFirstOrThrow();
    expect(stats).toMatchObject({ highest_score: first.score, games_completed: 1 });

    // Sending it again changes nothing, and the host sees the same.
    const before = await progress();
    expect((await send({ sessionId, sessionToken }, log)).body).toEqual(res.body);
    expect(await progress()).toEqual(before);
    expect((await env.api.get(`/v2/sessions/${sessionId}`).set(auth(key))).body.result).toEqual(res.body);
    const hooks = await env.db.selectFrom('sagegames_webhook_deliveries').select('payload').where('event_type', '=', 'session.completed').execute();
    const hook = hooks.map((h) => h.payload as Record<string, unknown>).find((p) => p.sessionId === sessionId);
    expect(hook).toMatchObject({ valid: false, ranked: false, unrankedReason: 'late', progress: { streak: 1 } });
  });

  it('accepts a result for 7 days after the session expires, and only /complete works by then', async () => {
    const s = await createSession(env, key);
    const { log } = await playMemory(env, s);
    env.clock.advance(6 * DAY);
    const as = auth(s.sessionToken);
    expect((await env.api.get(`/v2/sessions/${s.sessionId}/play`).set(as)).status).toBe(401);
    expect((await env.api.get(`/v2/sessions/${s.sessionId}/leaderboard`).set(as)).status).toBe(401);
    expect((await send(s, log)).body).toMatchObject({ unrankedReason: 'late' });
    // The result screen can read its board for a few minutes, then the token is done.
    expect((await env.api.get(`/v2/sessions/${s.sessionId}/leaderboard`).set(as)).status).toBe(200);
    env.clock.advance(11 * MIN);
    expect((await env.api.get(`/v2/sessions/${s.sessionId}/leaderboard`).set(as)).status).toBe(401);

    const old = await playLate(7 * DAY + 60 * MIN);
    expect(old.res.status).toBe(401);
    expect(old.res.body.error?.code ?? old.res.body.code).toBe('session_expired');
  });

  it('never ranks a result from after the old limit, however long the game claims to have taken', async () => {
    const s = await createSession(env, key);
    const { log } = await playMemory(env, s);
    env.clock.advance(3 * DAY);
    // Ending the log close to the arrival time gets past the time check, but not the limit.
    const { body } = await send(s, { ...log, endT: 3 * DAY });
    expect(body).toMatchObject({ valid: false, ranked: false, unrankedReason: 'late' });
    expect(body.flags).toEqual(['received_late']);
    expect(await board()).toEqual([]);
  });

  it('does not let lateness excuse anything else', async () => {
    const s = await createSession(env, key);
    const { log } = await playMemory(env, s);
    env.clock.advance(20 * MIN);
    // Every move within a few milliseconds: too fast for a person.
    const quick = { ...log, actions: log.actions.map(([, ...rest], i) => [i, ...rest]), endT: log.actions.length };
    const { body } = await send(s, quick);
    expect(body).toMatchObject({ valid: false, unrankedReason: 'flagged', progress: null });
    expect(body.flags).toEqual(expect.arrayContaining(['actions_too_fast', 'time_compressed']));
    expect(body.flags).not.toContain('received_late');

    expect((await playLate(20 * MIN, { externalUserId: 'p', ranked: false })).res.body).toMatchObject({ unrankedReason: 'practice', progress: null });
    const fake = await playLate(0, { externalUserId: 'f' });
    expect((await send(fake, { ...fake.log, actions: [] })).status).toBe(409); // a different log for a finished game
  });

  it('counts a late game for the day it started', async () => {
    await playAndComplete(env, key); // day 1
    env.clock.advance(DAY);
    const s = await createSession(env, key); // day 2, finished offline
    const { log } = await playMemory(env, s);
    env.clock.advance(DAY);
    expect((await send(s, log)).body.progress).toMatchObject({ streak: 2 }); // arrives on day 3
    expect(await playAndComplete(env, key)).toMatchObject({ body: { progress: { streak: 3 } } });

    // One from before the last counted day leaves the streak alone.
    const old = await createSession(env, key, { externalUserId: 'user_2' });
    const played = await playMemory(env, old);
    env.clock.advance(3 * DAY);
    await playAndComplete(env, key, { externalUserId: 'user_2' });
    const day = (await progress('user_2')).lastPlayDay;
    expect((await send(old, played.log)).body.progress).toMatchObject({ streak: 1 });
    expect(await progress('user_2')).toMatchObject({ streak: 1, lastPlayDay: day });
  });

  it('keeps a late game off its challenge board, but counts the day as played', async () => {
    const { res } = await playLate(20 * MIN, { challenge: 'daily' });
    expect(res.body).toMatchObject({ unrankedReason: 'late' });
    expect(res.body.progress.achievements.map((a: { id: string }) => a.id)).toContain('daily_done');
    const [c] = await env.db.selectFrom('sagegames_challenges').select('id').execute();
    expect((await env.api.get(`/v2/challenges/${c.id}/leaderboard`).set(auth(key))).body.entries).toEqual([]);
  });

  it('still calls results stored before this release flagged', async () => {
    const { sessionId } = await playLate(20 * MIN);
    await env.db.updateTable('sagegames_game_results').set({ flags: JSON.stringify(['time_compressed']) }).where('session_id', '=', sessionId).execute();
    expect((await env.api.get(`/v2/sessions/${sessionId}`).set(auth(key))).body.result).toMatchObject({ unrankedReason: 'flagged' });
  });
});
