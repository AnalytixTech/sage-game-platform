import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultLabels, knockoutBracket } from '@sagegames/react-headless';
import type { TournamentView } from '@sagegames/types';
import { createTestEnv, TestEnv } from './support/setup';
import { auth, setupApp } from './support/play';

/** The bracket screen against a real tournament: every game sits where the server feeds its winner. */
describe('Tournament bracket screen data', () => {
  let env: TestEnv;
  let key: string;
  beforeEach(async () => {
    env = await createTestEnv();
    key = (await setupApp(env)).key;
  });
  afterEach(async () => {
    await env.close();
  });

  const get = async (id: string): Promise<TournamentView> => (await env.api.get(`/v2/tournaments/${id}`).set(auth(key))).body;

  async function lose(tournamentId: string, loser: string) {
    const seat = await env.api.post(`/v2/tournaments/${tournamentId}/seats`).set(auth(key)).send({ externalUserId: loser });
    expect(seat.status).toBe(201);
    const res = await env.api.post(`/v2/sessions/${seat.body.playerId}/turn/resign`).set(auth(seat.body.playerToken)).send({});
    expect(res.status).toBe(200);
  }

  /** Each player of a drawn game came through one of the two games that feed its place. */
  function expectFedFromBefore(view: TournamentView) {
    const rounds = knockoutBracket(view, defaultLabels);
    for (let r = 1; r < rounds.length; r++) {
      for (const g of rounds[r].games) {
        if (!g.game) continue;
        const feeders = [rounds[r - 1].games[g.slot * 2], rounds[r - 1].games[g.slot * 2 + 1]];
        const winners = feeders.map((f) => f?.game?.winner ?? null);
        for (const id of g.game.players) if (id) expect(winners).toContain(id);
      }
    }
    return rounds;
  }

  it('lines a six-player knockout up round by round, byes and all', async () => {
    const ids = ['ada', 'ben', 'chi', 'dee', 'eze', 'femi'];
    const created = (
      await env.api
        .post('/v2/tournaments')
        .set(auth(key))
        .send({ gameId: 'game_ayo_001', name: 'Cup', format: 'knockout', players: ids.map((id) => ({ externalUserId: id, displayName: id.toUpperCase() })) })
    ).body;
    const open = knockoutBracket(created, defaultLabels);
    expect(open.map((r) => r.games.length)).toEqual([4, 2, 1]);
    expect(open.every((r) => r.games.every((g) => g.status === 'upcoming'))).toBe(true);

    let view: TournamentView = (await env.api.post(`/v2/tournaments/${created.tournamentId}/start`).set(auth(key))).body;
    let rounds = expectFedFromBefore(view);
    expect(rounds.map((r) => r.name)).toEqual(['Quarter-finals', 'Semi-finals', 'Final']);
    expect(rounds[0].games.filter((g) => g.status === 'bye')).toHaveLength(2);
    expect(rounds[0].current).toBe(true);

    // One quarter-final ends: its winner shows in the semi-final before that round is drawn.
    const playing = view.games.filter((g) => g.round === 1 && g.status === 'playing');
    expect(playing).toHaveLength(2);
    await lose(created.tournamentId, playing[0].players[0]!);
    view = await get(created.tournamentId);
    rounds = expectFedFromBefore(view);
    const through = playing[0].players[1];
    const semi = rounds[1].games[Math.floor(playing[0].slot / 2)];
    expect(semi.status).toBe('upcoming');
    expect(semi.sides.map((s) => s.id)).toContain(through);

    // Play it out to the end: every round still lines up with the one before.
    while (view.status === 'running') {
      const game = view.games.find((g) => g.status === 'playing');
      await lose(created.tournamentId, game!.players[0]!);
      view = await get(created.tournamentId);
      rounds = expectFedFromBefore(view);
    }
    expect(view.status).toBe('finished');
    const final = rounds[2].games[0];
    expect(final.sides.find((s) => s.result === 'won')?.id).toBe(view.winner);
  });
});
