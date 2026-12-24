/** Exporting and deleting a player's data. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutPlayer } from '../src/services/players';
import { auth, createSession, playAndComplete, playMemory, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

const PIC = 'https://cdn.example.test/ada.png';
const ADA = { externalUserId: 'ada', displayName: 'Ada', avatarUrl: PIC };
const BEN = { externalUserId: 'ben', displayName: 'Ben' };

/** Every table's rows as text, to look for anything left behind. */
const TABLES = [
  'sagegames_game_sessions', 'sagegames_session_logs', 'sagegames_game_results', 'sagegames_player_stats', 'sagegames_player_progress',
  'sagegames_player_achievements', 'sagegames_player_profiles', 'sagegames_challenges', 'sagegames_matches', 'sagegames_match_players',
  'sagegames_match_moves', 'sagegames_tournaments', 'sagegames_tournament_players', 'sagegames_tournament_games', 'sagegames_webhook_deliveries',
] as const;

describe('player data', () => {
  let env: TestEnv;
  let key: string;
  let appId: string;
  let dev: { token: string };
  beforeEach(async () => {
    env = await createTestEnv();
    ({ key, appId, dev } = await setupApp(env));
    await env.api.put(`/portal/api/apps/${appId}/webhook`).set(auth(dev.token)).send({ url: 'https://example.test/hooks' });
    await env.api.patch(`/portal/api/apps/${appId}`).set(auth(dev.token)).send({ webhookEvents: ['match.turn', 'match.created'] });
  });
  afterEach(async () => {
    await env.close();
  });

  const everything = async () => {
    let text = '';
    for (const t of TABLES) text += `${t}: ${JSON.stringify(await env.db.selectFrom(t).selectAll().execute())}\n`;
    return text;
  };
  const remove = (user: string, k = key) => env.api.delete(`/v2/users/${user}`).set(auth(k));
  const exported = async (user: string, k = key) => (await env.api.get(`/v2/users/${user}/export`).set(auth(k))).body;
  const post = (path: string, body: unknown = {}, token = key) => env.api.post(path).set(auth(token)).send(body as object);
  const friend = async (k = key) => (await post('/v2/matches', { gameId: 'game_ayo_001', kind: 'turns', players: [ADA, BEN] }, k)).body;
  const resign = async (matchId: string, user: string) => {
    const s = (await post(`/v2/matches/${matchId}/tokens`, { externalUserId: user })).body;
    expect((await post(`/v2/sessions/${s.playerId}/turn/resign`, {}, s.playerToken)).status).toBe(200);
  };
  const cup = async () => (await post('/v2/tournaments', { gameId: 'game_ayo_001', name: 'Cup', players: [ADA, BEN] })).body;

  /** Ada: solo games, a challenge Ben took on and one he didn't, a finished friend game, a finished and an open tournament. */
  async function history() {
    const made: string[] = [];
    for (let i = 0; i < 2; i++) {
      const s = await createSession(env, key, { ...ADA, metadata: { phone: 'ada-private' } });
      const { log } = await playMemory(env, s, i);
      await post(`/v2/sessions/${s.sessionId}/complete`, { log }, s.sessionToken);
      made.push((await post(`/v2/sessions/${s.sessionId}/challenge`, {}, s.sessionToken)).body.challengeId);
    }
    await createSession(env, key, { ...ADA });
    const taken = await post('/v2/sessions', { ...BEN, gameId: 'game_memory_001', challengeId: made[0] });
    expect(taken.status).toBe(201);
    await playAndComplete(env, key, BEN);
    const played = await friend();
    await resign(played.matchId, 'ben');
    const done = await cup();
    const started = (await post(`/v2/tournaments/${done.tournamentId}/start`)).body;
    await resign(started.games[0].matchId, 'ben');
    const open = await cup();
    return { challenges: made, matchId: played.matchId as string, tournamentId: done.tournamentId as string, openCup: open.tournamentId as string };
  }

  it('exports everything held about a player and nobody else', async () => {
    const h = await history();
    const data = await exported('ada');
    expect(data).toMatchObject({ externalUserId: 'ada', profile: { displayName: 'Ada', avatarUrl: PIC }, stats: { externalUserId: 'ada' }, progress: { externalUserId: 'ada' } });
    expect(data.games).toHaveLength(5);
    const solo = data.games.filter((g: { mode: string }) => g.mode === 'solo');
    expect(solo[0]).toMatchObject({ metadata: { phone: 'ada-private' }, result: { status: 'verified' } });
    expect(solo[0].log.actions.length).toBeGreaterThan(0);
    expect(solo[2]).toMatchObject({ status: 'created', result: null, config: null });
    expect(data.matches.map((m: { matchId: string }) => m.matchId)).toContain(h.matchId);
    expect(data.challenges).toHaveLength(2);
    expect(data.tournaments.map((t: { won: boolean }) => t.won).sort()).toEqual([false, true]);
    expect(data.webhooks.length).toBeGreaterThan(2);
    const text = JSON.stringify(data);
    expect(text).not.toMatch(/"ben"|"Ben"/);
    // Never the seed of a game still to be played, nor anything to sign in with.
    expect(text).not.toMatch(/"seed"|token/i);
    expect((await exported('nobody')).games).toEqual([]);
  });

  it("deletes a player and leaves no trace, but keeps the friend's history", async () => {
    const h = await history();
    const benBefore = await exported('ben');
    const res = await remove('ada');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ externalUserId: 'ada', deleted: { sessions: 3, results: 4, challenges: 1 }, anonymised: { matches: 2, tournaments: 1 } });
    const alias = res.body.replacedWith as string;
    expect(alias).toMatch(/^deleted_[0-9a-f]{24}$/);
    const left = await everything();
    expect(left).not.toMatch(/"ada"|Ada|ada-private|ada\.png/);

    // Ben's side still reads as before, against someone with no name.
    const ben = await exported('ben');
    expect({ ...ben, webhooks: null }).toEqual({ ...benBefore, webhooks: null });
    const match = (await env.api.get(`/v2/matches/${h.matchId}`).set(auth(key))).body;
    expect(match.players[0]).toMatchObject({ externalUserId: alias, displayName: null, avatarUrl: null });
    expect(match).toMatchObject({ status: 'finished', winner: 0 });
    const t = (await env.api.get(`/v2/tournaments/${h.tournamentId}`).set(auth(key))).body;
    expect(t.winner).toBe(alias);
    expect(t.players.find((p: { externalUserId: string }) => p.externalUserId === alias).displayName).toBeNull();
    expect((await env.api.get(`/v2/tournaments/${h.openCup}`).set(auth(key))).body.players.map((p: { externalUserId: string }) => p.externalUserId)).toEqual(['ben']);
    // The challenge Ben took on is still there, without a name.
    const c = (await env.api.get(`/v2/challenges/${h.challenges[0]}/leaderboard`).set(auth(key))).body;
    expect(c.challenge.createdBy).toBeNull();
    expect((await env.api.get(`/v2/challenges/${h.challenges[1]}/leaderboard`).set(auth(key))).status).toBe(404);

    expect((await env.api.get('/v2/leaderboards/game_memory_001').set(auth(key))).body.entries.map((e: { externalUserId: string }) => e.externalUserId)).toEqual(['ben']);
    // Asking again is harmless, and the player can start afresh.
    expect((await remove('ada')).body).toMatchObject({ replacedWith: null, deleted: { sessions: 0, results: 0 } });
    expect((await playAndComplete(env, key, ADA)).body.progress).toMatchObject({ streak: 1 });
  });

  it('gives up games against friends first, and waits for a live battle', async () => {
    const m = await friend();
    const live = (await post('/v2/matches', { gameId: 'game_memory_001', players: [ADA, BEN] })).body;
    const busy = await remove('ada');
    expect(busy.status).toBe(409);
    expect(busy.body.code).toBe('player_busy');
    expect((await env.api.get(`/v2/matches/${m.matchId}`).set(auth(key))).body.status).toBe('in_progress');
    await env.db.updateTable('sagegames_matches').set({ status: 'cancelled' }).where('id', '=', live.matchId).execute();

    expect((await remove('ada')).status).toBe(200);
    expect((await env.api.get(`/v2/matches/${m.matchId}`).set(auth(key))).body).toMatchObject({ status: 'finished', winner: 1, ending: 'resigned' });
    expect(await everything()).not.toMatch(/"ada"|Ada/);
  });

  it('carries a running tournament on without them', async () => {
    const t = (await post('/v2/tournaments', { gameId: 'game_ayo_001', name: 'League', format: 'league', players: [ADA, BEN, { externalUserId: 'chi' }] })).body;
    await post(`/v2/tournaments/${t.tournamentId}/start`);
    expect((await remove('ada')).status).toBe(200);
    const view = (await env.api.get(`/v2/tournaments/${t.tournamentId}`).set(auth(key))).body;
    expect(view.players).toHaveLength(3);
    expect(JSON.stringify(view)).not.toMatch(/"ada"/);
  });

  it('a test key only reaches test data, and an app only its own players', async () => {
    const test = (await post(`/portal/api/apps/${appId}/keys`, { mode: 'test' }, dev.token)).body.key;
    const other = await setupApp(env, { name: 'Other' });
    await playAndComplete(env, key, ADA);
    await playAndComplete(env, test, ADA);
    await playAndComplete(env, other.key, ADA);
    expect((await exported('ada', test)).games).toHaveLength(1);
    expect((await exported('ada', test)).stats).toBeUndefined();
    expect((await remove('ada', test)).body.deleted).toMatchObject({ sessions: 1, webhooks: 0 });
    expect((await exported('ada')).games).toHaveLength(1);
    expect((await exported('ada')).stats.gamesCompleted).toBe(1);
    await remove('ada');
    expect((await exported('ada', other.key)).games).toHaveLength(1);
    expect((await env.api.delete('/v2/users/ada')).status).toBe(401);
  });

  it('only replaces fields that hold a player id', () => {
    const data = { gameId: 'x', status: 'x', players: ['x', { externalUserId: 'x', displayName: 'X' }, 'y'], result: { vs: 'x', outcome: 'x' }, winner: 'x', requestedBy: 'x' };
    expect(withoutPlayer(data, 'x', 'gone')).toEqual({
      gameId: 'x', status: 'x', players: ['gone', { externalUserId: 'gone', displayName: null }, 'y'], result: { vs: 'gone', outcome: 'x' }, winner: 'gone', requestedBy: 'gone',
    });
  });
});
