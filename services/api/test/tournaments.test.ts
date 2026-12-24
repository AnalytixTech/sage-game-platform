import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runTournamentClock, tournamentHook, leagueRound } from '../src/services/tournaments';
import { TurnMatchRow } from '../src/services/turns';
import { createTestEnv, TestEnv } from './support/setup';
import { auth, setupApp } from './support/play';

const HOUR = 3_600_000;

describe('Tournaments', () => {
  let env: TestEnv;
  let key: string;
  let app: Awaited<ReturnType<typeof setupApp>>;
  beforeEach(async () => {
    env = await createTestEnv();
    app = await setupApp(env);
    key = app.key;
  });
  afterEach(async () => {
    await env.close();
  });

  const players = (...ids: string[]) => ids.map((id) => ({ externalUserId: id, displayName: id.toUpperCase() }));

  async function create(body: Record<string, unknown>) {
    const res = await env.api
      .post('/v2/tournaments')
      .set(auth(key))
      .send({ gameId: 'game_ayo_001', name: 'Friday cup', ...body });
    expect(res.status).toBe(201);
    return res.body;
  }

  const get = async (id: string) => (await env.api.get(`/v2/tournaments/${id}`).set(auth(key))).body;

  /** The player whose game this is resigns it, so the other player wins. */
  async function lose(tournamentId: string, loser: string) {
    const seat = await env.api.post(`/v2/tournaments/${tournamentId}/seats`).set(auth(key)).send({ externalUserId: loser });
    expect(seat.status).toBe(201);
    const res = await env.api.post(`/v2/sessions/${seat.body.playerId}/turn/resign`).set(auth(seat.body.playerToken)).send({});
    expect(res.status).toBe(200);
    return seat.body;
  }

  it('runs a knockout with a bye to a winner', async () => {
    await env.db.updateTable('sagegames_tenants').set({ webhook_url: 'https://example.test/hooks' }).execute();
    const t = await create({ format: 'knockout', players: players('ada', 'ben', 'chi') });
    expect(t).toMatchObject({ status: 'open', players: expect.any(Array), totalRounds: null });
    // Joining twice changes nothing; a fourth player can join and leave while it is open.
    await env.api.post(`/v2/tournaments/${t.tournamentId}/players`).set(auth(key)).send({ externalUserId: 'ada' });
    await env.api.post(`/v2/tournaments/${t.tournamentId}/players`).set(auth(key)).send({ externalUserId: 'dee' });
    const left = await env.api.delete(`/v2/tournaments/${t.tournamentId}/players/dee`).set(auth(key));
    expect(left.body.players).toHaveLength(3);

    const started = (await env.api.post(`/v2/tournaments/${t.tournamentId}/start`).set(auth(key))).body;
    expect(started).toMatchObject({ status: 'running', currentRound: 1, totalRounds: 2 });
    const round1 = started.games.filter((g: { round: number }) => g.round === 1);
    expect(round1).toHaveLength(2);
    const bye = round1.find((g: { status: string }) => g.status === 'bye');
    const game = round1.find((g: { status: string }) => g.status === 'playing');
    expect(bye.winner).toBeTruthy();
    expect(game.matchId).toBeTruthy();

    // Joining is closed once it starts.
    expect((await env.api.post(`/v2/tournaments/${t.tournamentId}/players`).set(auth(key)).send({ externalUserId: 'eze' })).status).toBe(409);

    // The round-1 game ends: round 2 (the final) starts by itself.
    const [a] = game.players;
    const seat = await lose(t.tournamentId, a);
    const view = await env.api.get(`/v2/sessions/${seat.playerId}/tournament`).set(auth(seat.playerToken));
    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({ currentRound: 2 });
    const final = view.body.games.find((g: { round: number }) => g.round === 2);
    expect(final.status).toBe('playing');
    expect(final.players).toContain(bye.winner);

    await lose(t.tournamentId, bye.winner);
    const done = await get(t.tournamentId);
    expect(done.status).toBe('finished');
    expect(done.winner).toBe(final.players.find((p: string) => p !== bye.winner));
    expect(done.players[0]).toMatchObject({ rank: 1, externalUserId: done.winner, eliminatedRound: null });
    expect(done.players[1]).toMatchObject({ rank: 2, eliminatedRound: 2 });
    expect(done.players[2]).toMatchObject({ rank: 3, eliminatedRound: 1 });

    const events = (await env.db.selectFrom('sagegames_webhook_deliveries').select('event_type').execute()).map((r) => r.event_type);
    expect(events.filter((e) => e === 'tournament.round_started')).toHaveLength(2);
    expect(events.filter((e) => e === 'tournament.finished')).toHaveLength(1);
  });

  it('replays a drawn knockout game, then sends the higher seed through', async () => {
    await env.api.put(`/portal/api/apps/${app.appId}/webhook`).set(auth(app.dev.token)).send({ url: 'https://example.test/hooks' });
    await env.api.patch(`/portal/api/apps/${app.appId}`).set(auth(app.dev.token)).send({ webhookEvents: ['match.created'] });
    const t = await create({ format: 'knockout', players: players('ada', 'ben') });
    const started = (await env.api.post(`/v2/tournaments/${t.tournamentId}/start`).set(auth(key))).body;
    const hook = tournamentHook(env.ctx);
    const draw = async () => {
      const g = (await get(t.tournamentId)).games[0];
      const match = (await env.db.selectFrom('sagegames_matches').selectAll().where('id', '=', g.matchId).executeTakeFirst()) as unknown as TurnMatchRow;
      await env.db.transaction().execute((q) => hook(q, match, null, env.ctx.now()));
      return g.matchId as string;
    };
    const first = started.games[0].matchId;
    const second = await draw();
    expect(second).toBe(first);
    const replay = (await get(t.tournamentId)).games[0];
    expect(replay.matchId).not.toBe(first);
    expect(replay.status).toBe('playing');
    // Announced like a rematch, but nobody asked for it.
    const made = await env.db.selectFrom('sagegames_webhook_deliveries').select('payload').where('event_type', '=', 'match.created').execute();
    expect(made.map((r) => (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload))).toEqual([expect.objectContaining({ matchId: replay.matchId, rematchOf: first, requestedBy: null })]);
    await draw();
    await draw();
    const done = await get(t.tournamentId);
    expect(done.status).toBe('finished');
    expect(done.winner).toBe(done.players.find((p: { seed: number }) => p.seed === 1).externalUserId);
  });

  it('plays a league: everyone meets once, points decide', async () => {
    const t = await create({ format: 'league', players: players('ada', 'ben', 'chi'), roundHours: 168 });
    let view = (await env.api.post(`/v2/tournaments/${t.tournamentId}/start`).set(auth(key))).body;
    expect(view.totalRounds).toBe(3);
    const met = new Set<string>();
    for (let round = 1; round <= 3; round++) {
      expect(view.currentRound).toBe(round);
      const games = view.games.filter((g: { round: number }) => g.round === round);
      expect(games.filter((g: { status: string }) => g.status === 'bye')).toHaveLength(1);
      const game = games.find((g: { status: string }) => g.status === 'playing');
      met.add([...game.players].sort().join('-'));
      // Ada always wins; otherwise the first-listed player loses.
      const loser = game.players.includes('ada') ? game.players.find((p: string) => p !== 'ada') : game.players[0];
      await lose(t.tournamentId, loser);
      view = await get(t.tournamentId);
    }
    expect([...met].sort()).toEqual(['ada-ben', 'ada-chi', 'ben-chi']);
    expect(view.status).toBe('finished');
    expect(view.winner).toBe('ada');
    expect(view.players[0]).toMatchObject({ externalUserId: 'ada', points: 6, wins: 2, losses: 0 });
  });

  it('pairs everyone with everyone exactly once', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const pairs = new Set<string>();
    for (let r = 1; r <= 5; r++) for (const [x, y] of leagueRound(ids, r)) pairs.add([x, y].sort().join());
    expect(pairs.size).toBe(15);
  });

  it('starts on time and ends games still going at the deadline', async () => {
    const startsAt = new Date(env.clock.ms() + HOUR).toISOString();
    const t = await create({ format: 'knockout', players: players('ada', 'ben'), roundHours: 2, startsAt });
    const empty = await create({ format: 'knockout', players: players('solo'), startsAt });
    const hook = tournamentHook(env.ctx);

    expect(await runTournamentClock(env.ctx, env.ctx.now(), hook)).toEqual({ started: 0, ended: [] });
    env.clock.advance(HOUR);
    expect((await runTournamentClock(env.ctx, env.ctx.now(), hook)).started).toBe(1);
    expect((await get(t.tournamentId)).status).toBe('running');
    expect((await get(empty.tournamentId)).status).toBe('cancelled');

    env.clock.advance(2 * HOUR + 1000);
    const { ended } = await runTournamentClock(env.ctx, env.ctx.now(), hook);
    expect(ended).toHaveLength(1);
    const done = await get(t.tournamentId);
    expect(done.status).toBe('finished');
    // The first seed moves first in Ayo, so they ran out of time and the other player won.
    const firstToMove = done.players.find((p: { seed: number }) => p.seed === 1).externalUserId;
    expect(done.winner).not.toBe(firstToMove);
    expect((await env.api.get('/v2/tournaments?status=finished').set(auth(key))).body.tournaments).toHaveLength(1);
  });

  it('refuses one-player games and other apps', async () => {
    const res = await env.api.post('/v2/tournaments').set(auth(key)).send({ gameId: 'game_memory_001', name: 'x', format: 'league' });
    expect(res.status).toBe(400);
    const t = await create({ players: players('ada') });
    expect((await env.api.post(`/v2/tournaments/${t.tournamentId}/start`).set(auth(key))).status).toBe(409);
    expect((await env.api.post(`/v2/tournaments/${t.tournamentId}/cancel`).set(auth(key))).body.status).toBe('cancelled');
  });
});
