/**
 * Platform fixes: calendar leaderboard periods, the board cache, games-started stats, player
 * choices, usage breakdown, team invites, v1 usage, replay workers and the battle drain.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isTimeZone, localDate, periodStart } from '../src/services/periods';
import { createReplayPool } from '../src/workers/replayPool';
import { createLogger } from '../src/observability/logger';
import { MatchHub } from '../src/realtime/MatchRoom';
import { auth, createSession, playAndComplete, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

describe('leaderboard periods', () => {
  it('starts calendar periods at local midnight, weeks on Monday', () => {
    // Monday 14 Dec 2026, 00:30 in Lagos is Sunday 23:30 UTC.
    const now = new Date(Date.UTC(2026, 11, 13, 23, 30));
    expect(periodStart('today', now, 'Africa/Lagos').toISOString()).toBe('2026-12-13T23:00:00.000Z');
    expect(periodStart('today', now, 'UTC').toISOString()).toBe('2026-12-13T00:00:00.000Z');
    expect(periodStart('this_week', now, 'Africa/Lagos').toISOString()).toBe('2026-12-13T23:00:00.000Z');
    expect(periodStart('this_week', now, 'UTC').toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(periodStart('this_month', now, 'Africa/Nairobi').toISOString()).toBe('2026-11-30T21:00:00.000Z');
    expect(periodStart('daily', now).toISOString()).toBe('2026-12-12T23:30:00.000Z');
    expect(localDate('Africa/Lagos', now)).toBe('2026-12-14');
  });

  it('handles a daylight saving change', () => {
    // Cairo moves clocks forward at midnight on the last Friday of April 2026 (24 Apr).
    const now = new Date(Date.UTC(2026, 3, 24, 12));
    const start = periodStart('today', now, 'Africa/Cairo');
    const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hourCycle: 'h23', hour: '2-digit', day: '2-digit' }).format(start);
    expect(local.startsWith('24')).toBe(true);
    expect(start.getTime()).toBeLessThan(now.getTime());
  });

  it('knows real time zones', () => {
    expect(isTimeZone('Africa/Lagos')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });
});

describe('platform fixes', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await createTestEnv();
  });
  afterEach(async () => {
    await env.close();
  });

  it("serves 'today' boards in the app's time zone and shows fresh results at once", async () => {
    const { dev, appId, key } = await setupApp(env);
    // The test clock is 24 Sep 2026 12:00 UTC (13:00 in Lagos).
    const patched = await env.api.patch(`/portal/api/apps/${appId}`).set(auth(dev.token)).send({ timeZone: 'Africa/Lagos' });
    expect(patched.status).toBe(200);
    expect(patched.body.timeZone).toBe('Africa/Lagos');
    const bad = await env.api.patch(`/portal/api/apps/${appId}`).set(auth(dev.token)).send({ timeZone: 'Nowhere/Here' });
    expect(bad.status).toBe(400);

    await playAndComplete(env, key, { externalUserId: 'amara' });
    const first = await env.api.get('/v2/leaderboards/game_memory_001?period=today').set(auth(key));
    expect(first.status).toBe(200);
    expect(first.body.timeZone).toBe('Africa/Lagos');
    expect(first.body.periodStart).toBe('2026-09-23T23:00:00.000Z');
    expect(first.body.entries.map((e: { externalUserId: string }) => e.externalUserId)).toEqual(['amara']);

    // A new result reaches the (cached) board straight away.
    await playAndComplete(env, key, { externalUserId: 'bayo' });
    const second = await env.api.get('/v2/leaderboards/game_memory_001?period=today').set(auth(key));
    expect(second.body.entries).toHaveLength(2);

    // Lagos midnight passes: the calendar board resets, the rolling one doesn't.
    env.clock.advance(11 * 3600 * 1000 + 60_000);
    const next = await env.api.get('/v2/leaderboards/game_memory_001?period=today').set(auth(key));
    expect(next.body.entries).toHaveLength(0);
    const rolling = await env.api.get('/v2/leaderboards/game_memory_001?period=daily').set(auth(key));
    expect(rolling.body.entries).toHaveLength(2);

    const utc = await env.api.get('/v2/leaderboards/game_memory_001?period=today&timeZone=UTC').set(auth(key));
    expect(utc.body.entries).toHaveLength(2);
    const unknown = await env.api.get('/v2/leaderboards/game_memory_001?period=today&timeZone=Bad/Zone').set(auth(key));
    expect(unknown.status).toBe(400);
  });

  it('counts games started per game, not only finished ones', async () => {
    const { key } = await setupApp(env);
    await playAndComplete(env, key, { externalUserId: 'chidi' });
    const abandoned = await createSession(env, key, { externalUserId: 'chidi' });
    await env.api.post(`/v2/sessions/${abandoned.sessionId}/start`).set(auth(abandoned.sessionToken)).send({ rulesVersion: 1 });
    await createSession(env, key, { externalUserId: 'chidi' }); // never started: not counted

    const stats = await env.api.get('/v2/users/chidi/stats').set(auth(key));
    expect(stats.body.gamesCompleted).toBe(1);
    expect(stats.body.gamesPlayed).toBe(2);
    expect(stats.body.perGameStats.game_memory_001).toMatchObject({ gamesPlayed: 2, gamesCompleted: 1 });
  });

  it("checks players' choices against the game and the app's limits", async () => {
    const { dev, appId, key } = await setupApp(env);
    const options = await env.api.get(`/portal/api/apps/${appId}/games/game_draughts_001/options`).set(auth(dev.token));
    expect(options.status).toBe(200);
    expect(options.body.options.map((o: { key: string }) => o.key)).toContain('level');

    const bad = await env.api
      .post('/v2/sessions')
      .set(auth(key))
      .send({ gameId: 'game_draughts_001', externalUserId: 'u1', config: { level: 'impossible' } });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('invalid_config');

    const limited = await env.api
      .put(`/portal/api/apps/${appId}/games/game_draughts_001/options`)
      .set(auth(dev.token))
      .send({ limits: { level: ['easy', 'medium'] } });
    expect(limited.status).toBe(200);
    expect(limited.body.allowed.find((o: { key: string }) => o.key === 'level').choices.map((c: { value: string }) => c.value)).toEqual(['easy', 'medium']);

    const hard = await env.api
      .post('/v2/sessions')
      .set(auth(key))
      .send({ gameId: 'game_draughts_001', externalUserId: 'u1', config: { level: 'hard' } });
    expect(hard.status).toBe(403);
    expect(hard.body.code).toBe('option_not_allowed');

    const easy = await env.api
      .post('/v2/sessions')
      .set(auth(key))
      .send({ gameId: 'game_draughts_001', externalUserId: 'u1', config: { level: 'easy' } });
    expect(easy.status).toBe(201);
    const row = await env.db.selectFrom('sagegames_game_sessions').select('variant').where('id', '=', easy.body.sessionId).executeTakeFirstOrThrow();
    expect(row.variant).toContain('level=easy');
  });

  it('keeps solo Naija Whot results off public boards', async () => {
    const { key } = await setupApp(env);
    const s = await env.api.post('/v2/sessions').set(auth(key)).send({ gameId: 'game_whot_001', externalUserId: 'u1' });
    expect(s.status).toBe(201);
    const row = await env.db.selectFrom('sagegames_game_sessions').select('ranked').where('id', '=', s.body.sessionId).executeTakeFirstOrThrow();
    expect(row.ranked).toBe(false);
    const memory = await createSession(env, key);
    const memoryRow = await env.db.selectFrom('sagegames_game_sessions').select('ranked').where('id', '=', memory.sessionId).executeTakeFirstOrThrow();
    expect(memoryRow.ranked).toBe(true);
  });

  it('breaks usage down by game and choice, with players, completion and rejected games', async () => {
    const { dev, appId, key } = await setupApp(env);
    await playAndComplete(env, key, { externalUserId: 'a' });
    await playAndComplete(env, key, { externalUserId: 'b' });
    const started = await createSession(env, key, { externalUserId: 'b' });
    await env.api.post(`/v2/sessions/${started.sessionId}/start`).set(auth(started.sessionToken)).send({ rulesVersion: 1 });
    const tampered = await createSession(env, key, { externalUserId: 'c' });
    await env.api.post(`/v2/sessions/${tampered.sessionId}/start`).set(auth(tampered.sessionToken)).send({ rulesVersion: 1 });
    const rejected = await env.api
      .post(`/v2/sessions/${tampered.sessionId}/complete`)
      .set(auth(tampered.sessionToken))
      .send({ log: { v: 1, gameId: 'game_memory_001', rulesVersion: 1, actions: [[10, 'FLIP', { index: 999 }]], endT: 20, reason: 'completed' } });
    expect(rejected.status).toBe(200);

    const usage = await env.api.get(`/portal/api/apps/${appId}/usage`).set(auth(dev.token));
    expect(usage.status).toBe(200);
    expect(usage.body.totals).toMatchObject({ sessions: 4, started: 4, completed: 3, players: 3 });
    expect(usage.body.totals.completionRate).toBe(0.75);
    const memory = usage.body.games.find((g: { gameId: string }) => g.gameId === 'game_memory_001');
    expect(memory).toMatchObject({ sessions: 4, players: 3 });
    expect(memory.rejected + memory.flagged + memory.verified).toBe(3);
    expect(Array.isArray(usage.body.variants)).toBe(true);
    expect(usage.body.v1).toMatchObject({ calls: 0, routes: [] });
  });

  it('invites a teammate as an admin who accepts with the same email', async () => {
    const { dev, appId } = await setupApp(env);
    const invite = await env.api.post(`/portal/api/apps/${appId}/invites`).set(auth(dev.token)).send({ email: 'Teammate@Example.com' });
    expect(invite.status).toBe(201);
    expect(invite.body.email).toBe('teammate@example.com');
    const link = env.mail.linkIn(env.mail.last('teammate@example.com'));
    const token = new URL(link).searchParams.get('token')!;

    const stranger = await env.signIn('someone-else@example.com');
    const wrong = await env.api.post('/portal/api/invites/accept').set(auth(stranger.token)).send({ token });
    expect(wrong.status).toBe(403);

    const mate = await env.signIn('teammate@example.com');
    const accepted = await env.api.post('/portal/api/invites/accept').set(auth(mate.token)).send({ token });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ id: appId, role: 'admin' });
    const again = await env.api.post('/portal/api/invites/accept').set(auth(mate.token)).send({ token });
    expect(again.status).toBe(404);

    const team = await env.api.get(`/portal/api/apps/${appId}/team`).set(auth(mate.token));
    expect(team.body.members.map((m: { role: string }) => m.role).sort()).toEqual(['admin', 'owner']);
    expect(team.body.invites).toEqual([]);

    // An admin can't remove the owner or delete the app; the owner can remove the admin.
    const owner = team.body.members.find((m: { role: string }) => m.role === 'owner');
    const kick = await env.api.delete(`/portal/api/apps/${appId}/members/${owner.userId}`).set(auth(mate.token));
    expect(kick.status).toBe(409);
    const del = await env.api.delete(`/portal/api/apps/${appId}`).set(auth(mate.token));
    expect(del.status).toBe(403);
    const removed = await env.api.delete(`/portal/api/apps/${appId}/members/${mate.userId}`).set(auth(dev.token));
    expect(removed.status).toBe(204);
  });

  it('marks v1 as deprecated with a sunset date and counts who still calls it', async () => {
    await env.close();
    env = await createTestEnv({ v1SunsetDate: '2027-06-30' });
    const res = await env.api.get('/v1/games').set(auth(env.bootstrapKey));
    expect(res.headers.deprecation).toBe('true');
    expect(res.headers.sunset).toBe('Wed, 30 Jun 2027 23:59:59 GMT');
    // Counting happens after the response; give it a moment.
    await new Promise((r) => setTimeout(r, 100));
    const rows = await env.db.selectFrom('sagegames_v1_usage').selectAll().execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tenant_id: 'tenant_campus_app', route: 'GET /v1/games', calls: 1 });
  });

  it('refuses new battles while a deploy waits for running ones', async () => {
    const { key } = await setupApp(env);
    const hub = (await import('../src/app')).createApp(env.ctx).locals.matchHub as MatchHub;
    expect(hub.isDraining).toBe(false);
    const drained = await hub.drain(50, 10);
    expect(drained).toEqual({ finished: true, stillRunning: 0 });
    expect(hub.isDraining).toBe(true);
    expect(await hub.room('match_anything')).toBeNull();

    // Through the HTTP API of an app whose hub is draining.
    const app = (await import('../src/app')).createApp(env.ctx);
    await (app.locals.matchHub as MatchHub).drain(0);
    const request = (await import('supertest')).default;
    const refused = await request(app)
      .post('/v2/matches')
      .set(auth(key))
      .send({ gameId: 'game_memory_001', players: [{ externalUserId: 'a' }, { externalUserId: 'b' }] });
    expect(refused.status).toBe(503);
    expect(refused.body.code).toBe('server_restarting');
    expect(refused.headers['retry-after']).toBe('5');
  });
});

describe('player choices', () => {
  it('every game against the computer lets the player pick easy, medium or hard', async () => {
    const { rulesFor } = await import('../src/catalog');
    const computerGames = ['game_ayo_001', 'game_draughts_001', 'game_whot_001', 'game_tsoro_yematatu_001', 'game_dara_001', 'game_morabaraba_001', 'game_tsoro_001', 'game_fanorona_001'];
    for (const id of computerGames) {
      const level = rulesFor(id)!.options?.find((o) => o.key === 'level');
      expect(level?.choices.map((c) => c.value), id).toEqual(['easy', 'medium', 'hard']);
      // Each level is one the rules accept.
      for (const c of level!.choices) expect(() => rulesFor(id)!.parseConfig({ level: c.value }), id).not.toThrow();
    }
  });
});

describe('replay worker pool', () => {
  it('spreads jobs over workers, and replaces a worker that crashes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-'));
    const file = path.join(dir, 'worker.js');
    fs.writeFileSync(
      file,
      `const { parentPort, threadId } = require('worker_threads');
       parentPort.on('message', ({ id, job }) => {
         if (job.gameId === 'crash') process.exit(3);
         if (job.gameId === 'bad') return parentPort.postMessage({ id, error: 'No rules for bad' });
         parentPort.postMessage({ id, verdict: { status: 'verified', score: job.log.length, durationMs: 0, result: { threadId }, flags: [], rejectCode: null } });
       });`
    );
    const pool = createReplayPool(2, createLogger({ level: 'silent' }), file)!;
    try {
      const job = (gameId: string, n: number) => ({ gameId, seed: 's', config: {}, log: Array(n).fill(0) });
      const verdicts = await Promise.all([1, 2, 3, 4].map((n) => pool.judge(job('memory', n))));
      expect(verdicts.map((v) => v.score)).toEqual([1, 2, 3, 4]);
      expect(new Set(verdicts.map((v) => (v.result as { threadId: number }).threadId)).size).toBe(2);
      await expect(pool.judge(job('bad', 1))).rejects.toThrow('No rules for bad');
      await expect(pool.judge(job('crash', 1))).rejects.toThrow(/exited/);
      // The pool keeps working after the crash.
      const after = await Promise.all([pool.judge(job('memory', 5)), pool.judge(job('memory', 6))]);
      expect(after.map((v) => v.score)).toEqual([5, 6]);
    } finally {
      await pool.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
