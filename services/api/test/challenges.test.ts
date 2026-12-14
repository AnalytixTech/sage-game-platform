import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestEnv, TestEnv } from './support/setup';
import { auth, createSession, playMemory, setupApp } from './support/play';

const DAY = 86_400_000;

describe('Daily challenge, beat my score and progress', () => {
  let env: TestEnv;
  let key: string;
  beforeEach(async () => {
    env = await createTestEnv();
    key = (await setupApp(env)).key;
  });
  afterEach(async () => {
    await env.close();
  });

  async function play(body: Record<string, unknown>, mistakes = 0) {
    const s = await createSession(env, key, body);
    const { log, play: payload } = await playMemory(env, s, mistakes);
    const res = await env.api.post(`/v2/sessions/${s.sessionId}/complete`).set(auth(s.sessionToken)).send({ log });
    expect(res.status).toBe(200);
    return { ...s, seed: payload.seed as string, result: res.body };
  }

  it('gives every player the same daily game and ranks first attempts', async () => {
    const daily = await env.api.get('/v2/challenges/daily/game_memory_001').set(auth(key));
    expect(daily.status).toBe(200);
    expect(daily.body).toMatchObject({ kind: 'daily', gameId: 'game_memory_001' });
    expect(daily.body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(daily.body).not.toHaveProperty('seed');

    const ada = await play({ challenge: 'daily', externalUserId: 'ada' }, 0);
    const ben = await play({ challenge: 'daily', externalUserId: 'ben', displayName: 'Ben' }, 3);
    expect(ada.seed).toBe(ben.seed);
    // A second try by Ada doesn't replace her first attempt.
    await play({ challenge: 'daily', externalUserId: 'ada' }, 5);

    const board = await env.api.get(`/v2/challenges/${daily.body.challengeId}/leaderboard`).set(auth(key));
    expect(board.status).toBe(200);
    expect(board.body.entries.map((e: { externalUserId: string }) => e.externalUserId)).toEqual(['ada', 'ben']);
    expect(board.body.entries[0].score).toBe(ada.result.score);
    expect(ada.result.progress.achievements.map((a: { id: string }) => a.id)).toContain('daily_done');

    // Challenge games stay off the game's general board.
    const general = await env.api.get('/v2/leaderboards/game_memory_001').set(auth(key));
    expect(general.body.entries ?? general.body).toHaveLength(0);

    // The next day brings a new challenge.
    env.clock.advance(DAY);
    const tomorrow = await env.api.get('/v2/challenges/daily/game_memory_001').set(auth(key));
    expect(tomorrow.body.challengeId).not.toBe(daily.body.challengeId);
  });

  it('refuses config with a challenge', async () => {
    const res = await env.api
      .post('/v2/sessions')
      .set(auth(key))
      .send({ gameId: 'game_memory_001', externalUserId: 'u', challenge: 'daily', config: { pairs: 6 } });
    expect(res.status).toBe(400);
  });

  it('turns a finished game into a beat-my-score challenge', async () => {
    const ada = await play({ externalUserId: 'ada', displayName: 'Ada' }, 2);
    const made = await env.api.post(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ kind: 'friend', targetScore: ada.result.score, createdBy: { externalUserId: 'ada', displayName: 'Ada' } });
    // Asking again returns the same challenge.
    const again = await env.api.post(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));
    expect(again.body.challengeId).toBe(made.body.challengeId);

    const ben = await play({ challengeId: made.body.challengeId, externalUserId: 'ben', displayName: 'Ben' }, 0);
    expect(ben.seed).toBe(ada.seed);
    expect(ben.result.score).toBeGreaterThan(ada.result.score);
    expect(ben.result.progress.achievements.map((a: { id: string }) => a.id)).toContain('challenge_beaten');

    const mine = await env.api.get(`/v2/sessions/${ben.sessionId}/challenge`).set(auth(ben.sessionToken));
    expect(mine.status).toBe(200);
    expect(mine.body.beat).toBe(true);
    expect(mine.body.you).toMatchObject({ rank: 1, externalUserId: 'ben' });
    expect(mine.body.entries.map((e: { externalUserId: string }) => e.externalUserId)).toEqual(['ben', 'ada']);

    // A game that isn't part of a challenge has none.
    const none = await env.api.get(`/v2/sessions/${ada.sessionId}/challenge`).set(auth(ada.sessionToken));
    expect(none.status).toBe(404);

    // Ended challenges can't be played.
    env.clock.advance(15 * DAY);
    const late = await env.api.post('/v2/sessions').set(auth(key)).send({ gameId: 'game_memory_001', externalUserId: 'cy', challengeId: made.body.challengeId });
    expect(late.status).toBe(410);
  });

  it('keeps streaks, XP, personal bests and badges', async () => {
    const first = await play({ externalUserId: 'ada' }, 3);
    expect(first.result.progress).toMatchObject({ streak: 1, bestStreak: 1, xpGained: 10, xp: 10, level: 1, personalBest: false });
    expect(first.result.progress.achievements.map((a: { id: string }) => a.id)).toContain('first_game');

    // Same day: the streak holds; a better score is a personal best.
    const better = await play({ externalUserId: 'ada' }, 0);
    expect(better.result.progress).toMatchObject({ streak: 1, personalBest: true, xpGained: 15, xp: 25 });
    expect(better.result.progress.achievements.map((a: { id: string }) => a.id)).not.toContain('first_game');

    env.clock.advance(DAY);
    expect((await play({ externalUserId: 'ada' }, 4)).result.progress.streak).toBe(2);
    env.clock.advance(DAY);
    const third = await play({ externalUserId: 'ada' }, 4);
    expect(third.result.progress).toMatchObject({ streak: 3, bestStreak: 3 });
    expect(third.result.progress.achievements.map((a: { id: string }) => a.id)).toContain('streak_3');

    // A missed day starts the streak again, keeping the best.
    env.clock.advance(3 * DAY);
    const progress = await env.api.get('/v2/users/ada/progress').set(auth(key));
    expect(progress.status).toBe(200);
    expect(progress.body).toMatchObject({ externalUserId: 'ada', streak: 0, bestStreak: 3, xp: 45, level: 1, xpToNextLevel: 5 });
    expect(progress.body.achievements.map((a: { id: string }) => a.id)).toEqual(expect.arrayContaining(['first_game', 'streak_3']));
    expect((await play({ externalUserId: 'ada' }, 4)).result.progress).toMatchObject({ streak: 1, bestStreak: 3 });

    // The stored completion carries the same progress.
    const stored = await env.api.get(`/v2/sessions/${third.sessionId}`).set(auth(key));
    expect(stored.body.result.progress.streak).toBe(3);
  });

  it('keeps practice games unranked and out of progress', async () => {
    const practice = await play({ externalUserId: 'ada', ranked: false }, 0);
    expect(practice.result.valid).toBe(true);
    expect(practice.result.progress).toBeNull();
    const board = await env.api.get('/v2/leaderboards/game_memory_001').set(auth(key));
    expect(board.body.entries ?? board.body).toHaveLength(0);
    const progress = await env.api.get('/v2/users/ada/progress').set(auth(key));
    expect(progress.body).toMatchObject({ xp: 0, streak: 0, achievements: [] });
  });
});
