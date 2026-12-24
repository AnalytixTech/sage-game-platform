/** The opt-in match webhooks, and endedBy in session.completed. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ayoPlayablePits } from '@sagegames/game-ayo';
import { TurnMatchView } from '@sagegames/types';
import { judgeJob } from '../src/services/judge';
import { cancelExpiredLobbies } from '../src/services/matchEvents';
import { abortStaleMatches } from '../src/services/matches';
import { sendTurnReminders } from '../src/services/turns';
import { auth, createSession, playAndComplete, playMemory, setupApp } from './support/play';
import { createTestEnv, TestEnv } from './support/setup';

const ALL = ['match.turn', 'match.created', 'match.cancelled', 'match.aborted'];
const PLAYERS = [{ externalUserId: 'ada', displayName: 'Ada' }, { externalUserId: 'ben', displayName: 'Ben' }];
type Seat = { playerId: string; playerToken: string };

describe('match webhooks', () => {
  let env: TestEnv;
  let key: string;
  let appId: string;
  let dev: { token: string };
  beforeEach(async () => {
    env = await createTestEnv();
    ({ key, appId, dev } = await setupApp(env));
    await env.api.put(`/portal/api/apps/${appId}/webhook`).set(auth(dev.token)).send({ url: 'https://example.test/hooks' });
  });
  afterEach(async () => {
    await env.close();
  });

  const settings = (body: Record<string, unknown>) => env.api.patch(`/portal/api/apps/${appId}`).set(auth(dev.token)).send(body);
  const events = async (type?: string) => {
    const rows = await env.db.selectFrom('sagegames_webhook_deliveries').select(['event_type', 'payload']).orderBy('id').execute();
    return rows.filter((r) => !type || r.event_type === type).map((r) => ({ type: r.event_type, ...(r.payload as Record<string, unknown>) })) as Record<string, unknown>[];
  };
  const friend = async (body: Record<string, unknown> = {}, k = key) =>
    (await env.api.post('/v2/matches').set(auth(k)).send({ gameId: 'game_ayo_001', kind: 'turns', players: PLAYERS, contextId: 'dm:1', ...body })).body as TurnMatchView;
  const seat = async (matchId: string, externalUserId: string) => (await env.api.post(`/v2/matches/${matchId}/tokens`).set(auth(key)).send({ externalUserId })).body as Seat;
  const post = (s: Seat, path: string, body: unknown = {}) => env.api.post(`/v2/sessions/${s.playerId}/turn/${path}`).set(auth(s.playerToken)).send(body as object);
  const view = async (s: Seat) => (await env.api.get(`/v2/sessions/${s.playerId}/turn`).set(auth(s.playerToken))).body as TurnMatchView;
  const sow = async (s: Seat) => {
    const v = await view(s);
    const res = await post(s, 'moves', { seq: v.seq, action: ['SOW', { pit: ayoPlayablePits(v.state as never)[0] }] });
    expect(res.status).toBe(200);
    return res.body as TurnMatchView;
  };

  it('sends nothing new until the app turns an event on', async () => {
    const app = (await env.api.get('/portal/api/me').set(auth(dev.token))).body.apps[0];
    expect(app).toMatchObject({ webhookEvents: [], turnReminderMinutes: null });
    const m = await friend({ turnTimeoutSec: 3600 });
    await sow(await seat(m.matchId, 'ada'));
    expect(await events()).toEqual([]);

    expect((await settings({ webhookEvents: ['match.nope'] })).status).toBe(400);
    const saved = await settings({ webhookEvents: ['match.turn'], turnReminderMinutes: 30 });
    expect(saved.body).toMatchObject({ webhookEvents: ['match.turn'], turnReminderMinutes: 30 });
    // Changing one keeps the other.
    expect((await settings({ turnReminderMinutes: null })).body).toMatchObject({ webhookEvents: ['match.turn'], turnReminderMinutes: null });
  });

  it('says whose move it is, with the deadline', async () => {
    await settings({ webhookEvents: ALL });
    const m = await friend({ turnTimeoutSec: 3600 });
    const [ada] = [await seat(m.matchId, 'ada')];
    const deadline = new Date(env.clock.ms() + 3600_000).toISOString();
    expect(await events()).toEqual([
      {
        type: 'match.turn', matchId: m.matchId, kind: 'turns', gameId: 'game_ayo_001', contextId: 'dm:1', tournamentId: null,
        turn: { externalUserId: 'ada', displayName: 'Ada', seat: 0 }, opponent: { externalUserId: 'ben', displayName: 'Ben' },
        seq: 0, deadline, reminder: false,
      },
    ]);
    env.clock.advance(60_000);
    const after = await sow(ada);
    const turns = await events('match.turn');
    // Only when the turn passes to the other player.
    expect(turns).toHaveLength(after.turn === 1 ? 2 : 1);
    expect(turns[1]).toMatchObject({ seq: 1, turn: { externalUserId: 'ben', seat: 1 }, deadline: new Date(env.clock.ms() + 3600_000).toISOString() });
    // An untimed game has no deadline.
    const untimed = await friend();
    expect((await events('match.turn')).at(-1)).toMatchObject({ matchId: untimed.matchId, deadline: null });
  });

  it('reminds once per turn, only inside the chosen time and only when the turn is longer', async () => {
    await settings({ webhookEvents: ['match.turn'], turnReminderMinutes: 30 });
    const m = await friend({ turnTimeoutSec: 3600 });
    await friend({ turnTimeoutSec: 1800 });
    const remind = async () => sendTurnReminders(env.ctx, env.clock.now());
    expect(await remind()).toBe(0);
    env.clock.advance(31 * 60_000);
    expect(await remind()).toBe(1);
    expect(await remind()).toBe(0);
    expect((await events('match.turn')).at(-1)).toMatchObject({ matchId: m.matchId, reminder: true, turn: { externalUserId: 'ada' }, seq: 0 });
    // The next turn gets its own; an overdue one gets none.
    await sow(await seat(m.matchId, 'ada'));
    expect(await remind()).toBe(0);
    env.clock.advance(31 * 60_000);
    expect(await remind()).toBe(1);
    await sow(await seat(m.matchId, 'ben'));
    env.clock.advance(61 * 60_000);
    expect(await remind()).toBe(0);
  });

  it('announces a rematch, with the match it follows and the same chat', async () => {
    await settings({ webhookEvents: ALL });
    const m = await friend({ turnTimeoutSec: 600 });
    const [ada, ben] = [await seat(m.matchId, 'ada'), await seat(m.matchId, 'ben')];
    await post(ben, 'resign');
    const made = await post(ada, 'rematch');
    await post(ben, 'rematch');
    const created = await events('match.created');
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      matchId: made.body.matchId, rematchOf: m.matchId, requestedBy: 'ada', contextId: 'dm:1', kind: 'turns', turnTimeoutSec: 600, tournamentId: null,
      players: [{ externalUserId: 'ben', displayName: 'Ben', seat: 0 }, { externalUserId: 'ada', displayName: 'Ada', seat: 1 }],
    });
    expect((await events('match.turn')).at(-1)).toMatchObject({ matchId: made.body.matchId, turn: { externalUserId: 'ben' } });
  });

  it('reports lobbies that ran out, once', async () => {
    await settings({ webhookEvents: ALL });
    const m = (await env.api.post('/v2/matches').set(auth(key)).send({ gameId: 'game_memory_001', players: PLAYERS, contextId: 'group:1', lobbyTimeoutSec: 60 })).body;
    env.clock.advance(70_000);
    expect(await cancelExpiredLobbies(env.ctx, env.clock.now())).toBe(0); // its room may still be closing it
    env.clock.advance(60_000);
    expect(await cancelExpiredLobbies(env.ctx, env.clock.now())).toBe(1);
    expect(await cancelExpiredLobbies(env.ctx, env.clock.now())).toBe(0);
    expect(await events()).toEqual([
      expect.objectContaining({ type: 'match.cancelled', matchId: m.matchId, reason: 'lobby_expired', contextId: 'group:1', kind: 'race', cancelledAt: env.clock.now().toISOString() }),
    ]);
    expect((await env.api.get(`/v2/matches/${m.matchId}`).set(auth(key))).body.status).toBe('cancelled');
  });

  it('reports matches cut off by a restart, by a tournament ending, and by changed rules', async () => {
    await settings({ webhookEvents: ALL });
    const race = (await env.api.post('/v2/matches').set(auth(key)).send({ gameId: 'game_memory_001', players: PLAYERS })).body;
    await env.db.updateTable('sagegames_matches').set({ status: 'in_progress' }).where('id', '=', race.matchId).execute();
    const turns = await friend();
    expect(await abortStaleMatches(env.db, env.clock.now())).toBe(1);
    expect(await abortStaleMatches(env.db, env.clock.now())).toBe(0);

    const cup = (await env.api.post('/v2/tournaments').set(auth(key)).send({ gameId: 'game_ayo_001', name: 'Cup', players: PLAYERS })).body;
    const started = (await env.api.post(`/v2/tournaments/${cup.tournamentId}/start`).set(auth(key))).body;
    expect((await env.api.post(`/v2/tournaments/${cup.tournamentId}/cancel`).set(auth(key))).status).toBeLessThan(300);

    const ada = await seat(turns.matchId, 'ada');
    await env.db
      .insertInto('sagegames_match_moves')
      .values({ match_id: turns.matchId, seq: 0, seat: 0, session_id: ada.playerId, action: JSON.stringify(['SOW', { pit: 99 }]), played_at: env.clock.now() })
      .execute();
    expect((await env.api.get(`/v2/matches/${turns.matchId}`).set(auth(key))).body.code).toBe('rules_changed');

    expect((await events('match.aborted')).map((e) => [e.matchId, e.reason, e.kind, e.tournamentId])).toEqual([
      [race.matchId, 'server_restart', 'race', null],
      [started.games[0].matchId, 'tournament_cancelled', 'turns', cup.tournamentId],
      [turns.matchId, 'rules_changed', 'turns', null],
    ]);
  });

  it('sends none for test matches', async () => {
    await settings({ webhookEvents: ALL, turnReminderMinutes: 5 });
    const test = (await env.api.post(`/portal/api/apps/${appId}/keys`).set(auth(dev.token)).send({ mode: 'test' })).body.key;
    await friend({ turnTimeoutSec: 600 }, test);
    await env.api.post('/v2/matches').set(auth(test)).send({ gameId: 'game_memory_001', players: PLAYERS, lobbyTimeoutSec: 60 });
    env.clock.advance(6 * 60_000);
    expect(await sendTurnReminders(env.ctx, env.clock.now())).toBe(0);
    expect(await cancelExpiredLobbies(env.ctx, env.clock.now())).toBe(1);
    expect(await events()).toEqual([]);
  });

  it('says how every game ended', async () => {
    const endings = async () => (await events('session.completed')).map((e) => e.endedBy);
    await playAndComplete(env, key);
    const quit = await createSession(env, key);
    const { log: played } = await playMemory(env, quit);
    await env.api.post(`/v2/sessions/${quit.sessionId}/complete`).set(auth(quit.sessionToken)).send({ log: { ...played, actions: played.actions.slice(0, 2), reason: 'quit' } });
    expect(await endings()).toEqual(['completed', 'quit']);
    // Stopped at the time limit with cards left: it ran out of time.
    const { resolved_config: config } = await env.db.selectFrom('sagegames_game_sessions').select('resolved_config').limit(1).executeTakeFirstOrThrow();
    const log = { v: 1, gameId: 'game_memory_001', rulesVersion: 1, actions: [], endT: 1000, reason: 'timeout' };
    expect(judgeJob({ gameId: 'game_memory_001', seed: 's', config: { ...(config as object) }, log } as never).endedBy).toBe('timeout');

    const m = await friend();
    await post(await seat(m.matchId, 'ada'), 'resign');
    expect((await endings()).slice(2)).toEqual(['quit', 'quit']);
    const timed = await friend({ turnTimeoutSec: 60 });
    const ben = await seat(timed.matchId, 'ben');
    env.clock.advance(61_000);
    await view(ben);
    expect((await endings()).slice(4)).toEqual(['timeout', 'timeout']);

    const bad = await createSession(env, key);
    await env.api.post(`/v2/sessions/${bad.sessionId}/start`).set(auth(bad.sessionToken)).send({});
    await env.api.post(`/v2/sessions/${bad.sessionId}/complete`).set(auth(bad.sessionToken)).send({ log: { nonsense: true } });
    expect((await endings()).at(-1)).toBeNull();
  });
});
