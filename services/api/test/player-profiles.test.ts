/** A player's name and picture: given with a game, changed later, shown everywhere at once. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as chatApps from '../src/db/migrations/0005_chat_apps';
import { avatarUrl } from '../src/services/profiles';
import { auth, playAndComplete, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

const GAME = 'game_memory_001';
const PIC = 'https://cdn.example.test/ada.png';

describe('player profiles', () => {
  let env: TestEnv;
  let key: string;
  let dev: { token: string };
  let appId: string;
  beforeEach(async () => {
    env = await createTestEnv();
    ({ key, dev, appId } = await setupApp(env));
  });
  afterEach(async () => {
    await env.close();
  });

  const get = async (user: string, k = key) => (await env.api.get(`/v2/users/${user}`).set(auth(k))).body;
  const patch = (user: string, body: Record<string, unknown>, k = key) => env.api.patch(`/v2/users/${user}`).set(auth(k)).send(body);
  const board = async (query = '') => (await env.api.get(`/v2/leaderboards/${GAME}${query}`).set(auth(key))).body;

  it('takes a picture with a game and shows both on the board', async () => {
    await playAndComplete(env, key, { avatarUrl: PIC });
    expect(await get('user_1')).toEqual({ externalUserId: 'user_1', displayName: 'Ada', avatarUrl: PIC });
    expect((await board()).entries[0]).toMatchObject({ username: 'Ada', avatarUrl: PIC });
    // A later game that says nothing about them changes nothing.
    await env.api.post('/v2/sessions').set(auth(key)).send({ gameId: GAME, externalUserId: 'user_1' });
    expect(await get('user_1')).toMatchObject({ displayName: 'Ada', avatarUrl: PIC });
  });

  it('updates either field, clears with null, and refreshes cached boards at once', async () => {
    await playAndComplete(env, key, { avatarUrl: PIC });
    await board();
    const res = await patch('user_1', { displayName: 'Ada O.' });
    expect(res.body).toEqual({ externalUserId: 'user_1', displayName: 'Ada O.', avatarUrl: PIC });
    expect((await board()).entries[0]).toMatchObject({ username: 'Ada O.', avatarUrl: PIC });
    expect((await patch('user_1', { avatarUrl: null })).body).toMatchObject({ displayName: 'Ada O.', avatarUrl: null });
    expect((await patch('user_1', { displayName: null })).body.displayName).toBeNull();
    // A cleared name doesn't fall back to the one an old game was played under.
    expect((await board()).entries[0].username).toBeUndefined();
  });

  it('refuses an empty update and pictures that are not plain https addresses', async () => {
    expect((await patch('user_1', {})).status).toBe(400);
    expect((await patch('user_1', { displayName: ' ' })).status).toBe(400);
    for (const bad of ['javascript:alert(1)', 'data:image/png;base64,AA', '/ada.png', 'https://user:pw@example.test/a.png', `https://example.test/${'a'.repeat(2048)}`]) {
      expect((await patch('user_1', { avatarUrl: bad })).status, bad).toBe(400);
      expect((await env.api.post('/v2/sessions').set(auth(key)).send({ gameId: GAME, externalUserId: 'x', avatarUrl: bad })).status, bad).toBe(400);
    }
    expect(avatarUrl(true).safeParse('http://example.test/a.png').success).toBe(false);
    expect(avatarUrl(false).safeParse('http://example.test/a.png').success).toBe(true);
    expect((await env.api.patch('/v2/users/user_1').send({ displayName: 'x' })).status).toBe(401);
  });

  it('keeps test and live players, and different apps, apart', async () => {
    const test = (await env.api.post(`/portal/api/apps/${appId}/keys`).set(auth(dev.token)).send({ mode: 'test' })).body.key;
    const other = await setupApp(env, { name: 'Other' });
    await patch('user_1', { displayName: 'Live' });
    await patch('user_1', { displayName: 'Test' }, test);
    expect((await get('user_1')).displayName).toBe('Live');
    expect((await get('user_1', test)).displayName).toBe('Test');
    expect((await get('user_1', other.key)).displayName).toBeNull();
  });

  it('shows the current name and picture in lobbies, Play a friend, tournaments and challenges', async () => {
    const players = [{ externalUserId: 'ada', displayName: 'Ada', avatarUrl: PIC }, { externalUserId: 'ben', displayName: 'Ben' }];
    const lobby = await env.api.post('/v2/matches').set(auth(key)).send({ gameId: GAME, players });
    expect(lobby.body.players[0]).toMatchObject({ displayName: 'Ada', avatarUrl: PIC });
    expect(lobby.body.players[1].avatarUrl).toBeNull();
    const friend = await env.api.post('/v2/matches').set(auth(key)).send({ gameId: 'game_ayo_001', kind: 'turns', players });
    expect(friend.body.players[0]).toMatchObject({ displayName: 'Ada', avatarUrl: PIC });
    const cup = await env.api.post('/v2/tournaments').set(auth(key)).send({ gameId: 'game_ayo_001', name: 'Cup', players });
    expect(cup.body.players[0]).toMatchObject({ displayName: 'Ada', avatarUrl: PIC });

    await patch('ada', { displayName: 'Adaeze', avatarUrl: `${PIC}?2` });
    const now = { displayName: 'Adaeze', avatarUrl: `${PIC}?2` };
    expect((await env.api.get(`/v2/matches/${lobby.body.matchId}`).set(auth(key))).body.players[0]).toMatchObject(now);
    expect((await env.api.get(`/v2/matches/${friend.body.matchId}`).set(auth(key))).body.players[0]).toMatchObject(now);
    // Starting the tournament makes games from its stored names, which must not bring the old one back.
    await env.api.post(`/v2/tournaments/${cup.body.tournamentId}/start`).set(auth(key));
    expect((await env.api.get(`/v2/tournaments/${cup.body.tournamentId}`).set(auth(key))).body.players.find((p: { externalUserId: string }) => p.externalUserId === 'ada')).toMatchObject(now);
    expect(await get('ada')).toMatchObject(now);
  });

  it('says where one player stands on a board outside a game', async () => {
    await playAndComplete(env, key, { externalUserId: 'top', displayName: 'Top' });
    await playAndComplete(env, key, { externalUserId: 'low', displayName: 'Low' }, 3);
    expect((await board()).you).toBeUndefined();
    const view = await board('?limit=1&externalUserId=low');
    expect(view.entries).toHaveLength(1);
    expect(view.you).toMatchObject({ rank: 2, externalUserId: 'low', username: 'Low' });
    expect((await board('?externalUserId=nobody')).you).toBeNull();
  });

  it('fills in the last name each player used when the database is upgraded', async () => {
    await playAndComplete(env, key, { displayName: 'Old' });
    env.clock.advance(1000);
    await playAndComplete(env, key, { displayName: 'New' });
    env.clock.advance(1000);
    await env.api.post('/v2/sessions').set(auth(key)).send({ gameId: GAME, externalUserId: 'user_1' });
    await chatApps.down(env.db);
    await chatApps.up(env.db);
    expect(await get('user_1')).toEqual({ externalUserId: 'user_1', displayName: 'New', avatarUrl: null });
  });
});
