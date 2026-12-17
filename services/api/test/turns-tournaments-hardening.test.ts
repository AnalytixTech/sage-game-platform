/**
 * Edge cases in Play a friend games and tournaments: late moves and resignations, rule changes
 * under a game in progress, the tournament clock meeting bad rows, test keys, and replay workers
 * that fail while a battle is saved.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { json } from '../src/db/db';
import { finalizeMatch } from '../src/services/matches';
import { runTournamentClock, tournamentHook } from '../src/services/tournaments';
import { TurnMatchRow } from '../src/services/turns';
import { createTestEnv, TestEnv } from './support/setup';
import { auth, setupApp } from './support/play';

const HOUR = 3_600_000;

describe('Play a friend and tournaments: edge cases', () => {
  let env: TestEnv;
  let key: string;
  let testKey: string;

  beforeEach(async () => {
    env = await createTestEnv();
    const app = await setupApp(env);
    key = app.key;
    const made = await env.api.post(`/portal/api/apps/${app.appId}/keys`).set(auth(app.dev.token)).send({ label: 'test', mode: 'test' });
    expect(made.status).toBe(201);
    testKey = made.body.key;
  });
  afterEach(async () => {
    await env.close();
  });

  const players = (...ids: string[]) => ids.map((id) => ({ externalUserId: id, displayName: id.toUpperCase() }));

  /** An Ayo game between ada (seat 0, moves first) and ben, with a one-minute move clock. */
  async function newGame(body: Record<string, unknown> = {}) {
    const res = await env.api
      .post('/v2/matches')
      .set(auth(key))
      .send({ gameId: 'game_ayo_001', kind: 'turns', players: players('ada', 'ben'), turnTimeoutSec: 60, ...body });
    expect(res.status).toBe(201);
    const matchId = res.body.matchId as string;
    const seat = async (externalUserId: string) => {
      const t = await env.api.post(`/v2/matches/${matchId}/tokens`).set(auth(key)).send({ externalUserId });
      expect(t.status).toBe(201);
      return t.body as { playerId: string; playerToken: string };
    };
    return { matchId, ada: await seat('ada'), ben: await seat('ben') };
  }

  const matchRow = async (id: string) => env.db.selectFrom('sagegames_matches').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

  /** Store a move the current rules can't replay, as if the rules changed after it was played. */
  async function outdate(matchId: string, sessionId: string) {
    await env.db
      .insertInto('sagegames_match_moves')
      .values({ match_id: matchId, seq: 0, seat: 0, session_id: sessionId, action: json(['NOT_A_MOVE', {}]), played_at: env.ctx.now() })
      .execute();
  }

  it('keeps the timeout when a late move is refused', async () => {
    const { matchId, ada } = await newGame();
    env.clock.advance(61_000);
    const late = await env.api.post(`/v2/sessions/${ada.playerId}/turn/moves`).set(auth(ada.playerToken)).send({ seq: 0, action: ['SOW', { pit: 0 }] });
    expect(late.status).toBe(409);
    expect(late.body.error?.code ?? late.body.code).toBe('game_over');
    // The timeout was stored, not rolled back with the refusal.
    expect((await matchRow(matchId)).status).toBe('finished');
    const moves = await env.db.selectFrom('sagegames_match_moves').select('action').where('match_id', '=', matchId).execute();
    expect(moves.map((m) => (typeof m.action === 'string' ? JSON.parse(m.action) : m.action)[0])).toEqual(['$timeout']);
  });

  it("doesn't let a player resign their way past the other player's timeout", async () => {
    const { ben } = await newGame();
    env.clock.advance(61_000);
    // Ada (to move) ran out of time, so ben has already won; resigning now changes nothing.
    const resign = await env.api.post(`/v2/sessions/${ben.playerId}/turn/resign`).set(auth(ben.playerToken)).send({});
    expect(resign.status).toBe(409);
    const view = (await env.api.get(`/v2/sessions/${ben.playerId}/turn`).set(auth(ben.playerToken))).body;
    expect(view).toMatchObject({ winner: 1, ending: 'timeout', status: 'finished' });
  });

  it('ends a game whose moves no longer replay, instead of failing on every call', async () => {
    const { matchId, ada } = await newGame();
    await outdate(matchId, ada.playerId);
    const read = await env.api.get(`/v2/sessions/${ada.playerId}/turn`).set(auth(ada.playerToken));
    expect(read.status).toBe(409);
    expect((await matchRow(matchId)).status).toBe('aborted');
    // Later calls get the same clear answer, never a 500.
    expect((await env.api.post(`/v2/sessions/${ada.playerId}/turn/resign`).set(auth(ada.playerToken)).send({})).status).toBe(409);
  });

  async function tournament(body: Record<string, unknown>) {
    const res = await env.api.post('/v2/tournaments').set(auth(key)).send({ gameId: 'game_ayo_001', name: 'Cup', format: 'knockout', ...body });
    expect(res.status).toBe(201);
    return res.body as { tournamentId: string };
  }
  const getT = async (id: string) => (await env.api.get(`/v2/tournaments/${id}`).set(auth(key))).body;
  const start = async (id: string) => (await env.api.post(`/v2/tournaments/${id}/start`).set(auth(key))).body;

  it('gives a replayed knockout game a fresh deadline', async () => {
    const t = await tournament({ players: players('ada', 'ben'), roundHours: 2 });
    const first = (await start(t.tournamentId)).games[0];
    // The game is drawn a minute before the round ends.
    env.clock.advance(2 * HOUR - 60_000);
    const match = (await matchRow(first.matchId)) as unknown as TurnMatchRow;
    await env.db.transaction().execute((q) => tournamentHook(env.ctx)(q, match, null, env.ctx.now()));
    const replay = (await getT(t.tournamentId)).games[0];
    expect(replay.matchId).not.toBe(first.matchId);
    expect(new Date(replay.dueAt).getTime()).toBe(env.ctx.now().getTime() + 2 * HOUR);
    // So the clock leaves it alone at the old deadline.
    env.clock.advance(2 * 60_000);
    expect((await runTournamentClock(env.ctx, env.ctx.now(), tournamentHook(env.ctx))).ended).toEqual([]);
  });

  it('keeps the clock going when one tournament cannot start', async () => {
    const startsAt = new Date(env.clock.ms() + HOUR).toISOString();
    const broken = await tournament({ players: players('ada', 'ben'), startsAt });
    const fine = await tournament({ players: players('chi', 'dee'), startsAt });
    // The broken one's game can no longer host a tournament (a one-player game).
    await env.db.updateTable('sagegames_tournaments').set({ game_id: 'game_memory_001' }).where('id', '=', broken.tournamentId).execute();
    env.clock.advance(HOUR);
    const { started } = await runTournamentClock(env.ctx, env.ctx.now(), tournamentHook(env.ctx));
    expect(started).toBe(1);
    expect((await getT(fine.tournamentId)).status).toBe('running');
    // A refusal won't fix itself, so the broken one is cancelled rather than retried every tick.
    expect((await getT(broken.tournamentId)).status).toBe('cancelled');
  });

  it('closes a cancelled tournament\'s games so the clock skips them', async () => {
    const t = await tournament({ players: players('ada', 'ben'), roundHours: 1 });
    const game = (await start(t.tournamentId)).games[0];
    const cancelled = (await env.api.post(`/v2/tournaments/${t.tournamentId}/cancel`).set(auth(key))).body;
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.games[0].status).toBe('forfeit');
    expect((await matchRow(game.matchId)).status).toBe('aborted');
    env.clock.advance(2 * HOUR);
    expect((await runTournamentClock(env.ctx, env.ctx.now(), tournamentHook(env.ctx))).ended).toEqual([]);
  });

  it('ends an outdated tournament game on time and moves the bracket on', async () => {
    const t = await tournament({ players: players('ada', 'ben'), roundHours: 1 });
    const game = (await start(t.tournamentId)).games[0];
    const seat = await env.api.post(`/v2/tournaments/${t.tournamentId}/seats`).set(auth(key)).send({ externalUserId: game.players[0] });
    await outdate(game.matchId, seat.body.playerId);
    env.clock.advance(HOUR + 1000);
    const { ended } = await runTournamentClock(env.ctx, env.ctx.now(), tournamentHook(env.ctx));
    expect(ended).toEqual([game.matchId]);
    // Counted as a draw, so the knockout game is replayed under the current rules.
    const replay = (await getT(t.tournamentId)).games[0];
    expect(replay.status).toBe('playing');
    expect(replay.matchId).not.toBe(game.matchId);
  });

  it("doesn't let a test key change or watch live games", async () => {
    const t = await tournament({ players: players('ada', 'ben') });
    for (const path of ['cancel', 'start']) {
      expect((await env.api.post(`/v2/tournaments/${t.tournamentId}/${path}`).set(auth(testKey))).status).toBe(404);
    }
    expect((await env.api.post(`/v2/tournaments/${t.tournamentId}/players`).set(auth(testKey)).send({ externalUserId: 'eve' })).status).toBe(404);
    expect((await env.api.delete(`/v2/tournaments/${t.tournamentId}/players/ada`).set(auth(testKey))).status).toBe(404);
    const live = await getT(t.tournamentId);
    expect(live.status).toBe('open');
    expect(live.players).toHaveLength(2);

    const { matchId } = await newGame({ allowSpectators: true });
    expect((await env.api.post(`/v2/matches/${matchId}/watch`).set(auth(testKey))).status).toBe(404);
    expect((await env.api.post(`/v2/matches/${matchId}/watch`).set(auth(key))).status).toBe(201);
  });

  it('saves a battle when the replay worker fails', async () => {
    const res = await env.api.post('/v2/matches').set(auth(key)).send({ gameId: 'game_memory_001', players: players('ada', 'ben') });
    expect(res.status).toBe(201);
    const matchId = res.body.matchId as string;
    const seats = await env.db.selectFrom('sagegames_match_players').select('session_id').where('match_id', '=', matchId).execute();
    const errors: string[] = [];
    await finalizeMatch(
      env.db,
      matchId,
      [],
      seats.map((s) => ({ sessionId: s.session_id, status: 'finished' as const, log: { v: 1, actions: [] }, finishedMs: 1000 })),
      1000,
      env.ctx.now(),
      async () => {
        throw new Error('worker exited');
      },
      (_err, sessionId) => errors.push(sessionId)
    );
    expect(errors).toHaveLength(2);
    expect((await matchRow(matchId)).status).toBe('finished');
  });
});
