import http from 'http';
import { AddressInfo } from 'net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { ServerMessage, TurnMatchView } from '@sagegames/types';
import { ayoPlayablePits } from '@sagegames/game-ayo';
import { whotPlayableCards, WHOT_DECK } from '@sagegames/game-whot';
import { createApp } from '../src/app';
import { attachRealtime } from '../src/realtime/wsServer';
import { MatchHub } from '../src/realtime/MatchRoom';
import { TurnHub } from '../src/realtime/TurnHub';
import { createTestEnv, TestEnv } from './support/setup';

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Socket {
  messages: ServerMessage[] = [];
  ws: WebSocket;
  opened: Promise<void>;
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.opened = new Promise((resolve) => this.ws.on('open', () => resolve()));
    this.ws.on('message', (d) => this.messages.push(JSON.parse(d.toString())));
  }
  send(msg: unknown) {
    this.ws.send(JSON.stringify(msg));
  }
  async auth(token: string) {
    await this.opened;
    this.send({ type: 'auth', token });
    return this.next('turn');
  }
  async next<T extends ServerMessage['type']>(type: T, predicate: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true, timeoutMs = 4000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const found = this.messages.find((m) => m.type === type && predicate(m as Extract<ServerMessage, { type: T }>));
      if (found) return found as Extract<ServerMessage, { type: T }>;
      await sleep(10);
    }
    throw new Error(`Timed out waiting for ${type}; got ${this.messages.map((m) => m.type).join(',')}`);
  }
}

describe('Play a friend', () => {
  let env: TestEnv;
  let server: http.Server;
  let wsUrl: string;
  let apiKey: string;
  let realtime: { close(): Promise<void> };
  let api: TestEnv['api'];
  const sockets: Socket[] = [];

  beforeEach(async () => {
    env = await createTestEnv();
    env.ctx.now = () => new Date();
    const app = createApp(env.ctx);
    server = http.createServer(app);
    realtime = attachRealtime(server, env.ctx, app.locals.matchHub as MatchHub, app.locals.turnHub as TurnHub);
    await new Promise<void>((r) => server.listen(0, r));
    wsUrl = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v2/ws`;
    api = (await import('supertest')).default(app) as unknown as TestEnv['api'];
    const dev = await env.signIn();
    const created = await api.post('/portal/api/apps').set(auth(dev.token)).send({ name: 'Japabudz' });
    apiKey = (await api.post(`/portal/api/apps/${created.body.id}/keys`).set(auth(dev.token)).send({})).body.key;
  });

  afterEach(async () => {
    sockets.splice(0).forEach((s) => s.ws.close());
    await realtime.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await env.close();
  });

  const socket = () => {
    const s = new Socket(wsUrl);
    sockets.push(s);
    return s;
  };

  const create = async (body: Record<string, unknown> = {}) => {
    const res = await api
      .post('/v2/matches')
      .set(auth(apiKey))
      .send({
        gameId: 'game_ayo_001',
        kind: 'turns',
        players: [{ externalUserId: 'ada', displayName: 'Ada' }, { externalUserId: 'bayo', displayName: 'Bayo' }],
        contextId: 'dm:1',
        ...body,
      });
    expect(res.status).toBe(201);
    return res.body as TurnMatchView;
  };

  const seatToken = async (matchId: string, externalUserId: string) => {
    const res = await api.post(`/v2/matches/${matchId}/tokens`).set(auth(apiKey)).send({ externalUserId });
    expect(res.status).toBe(201);
    return res.body as { playerId: string; playerToken: string };
  };

  const turnOf = async (seat: { playerId: string; playerToken: string }) => {
    const res = await api.get(`/v2/sessions/${seat.playerId}/turn`).set(auth(seat.playerToken));
    expect(res.status).toBe(200);
    return res.body as TurnMatchView;
  };

  const move = (seat: { playerId: string; playerToken: string }, seq: number, action: [string, unknown?]) =>
    api.post(`/v2/sessions/${seat.playerId}/turn/moves`).set(auth(seat.playerToken)).send({ seq, action });

  it('plays an Ayo game to the end over HTTP, one move at a time', async () => {
    const created = await create();
    expect(created).toMatchObject({ kind: 'turns', status: 'in_progress', seat: null, turn: 0, seq: 0, winner: null });
    expect(created.players.map((p) => p.externalUserId)).toEqual(['ada', 'bayo']);
    const seats = [await seatToken(created.matchId, 'ada'), await seatToken(created.matchId, 'bayo')];

    const first = await turnOf(seats[0]);
    expect(first).toMatchObject({ seat: 0, yourTurn: true });
    expect((await turnOf(seats[1])).yourTurn).toBe(false);

    // Out of turn, stale and illegal moves are refused.
    expect((await move(seats[1], 0, ['SOW', { pit: 0 }])).body.code).toBe('not_your_turn');
    expect((await move(seats[0], 5, ['SOW', { pit: 0 }])).body.code).toBe('stale_seq');
    expect((await move(seats[0], 0, ['SOW', { pit: 99 }])).status).toBe(422);

    let view = first;
    for (let i = 0; i < 400 && view.winner === null; i++) {
      const mine = seats[view.turn!];
      const own = await turnOf(mine);
      const pits = ayoPlayablePits(own.state as never);
      const res = await move(mine, own.seq, ['SOW', { pit: pits[i % pits.length] }]);
      expect(res.status).toBe(200);
      view = res.body;
    }
    expect(view.winner).not.toBeNull();
    expect(view.status).toBe('finished');
    expect((await move(seats[0], view.seq, ['SOW', { pit: 0 }])).body.code).toBe('game_over');

    // Both players get a ranked result, and match.finished is queued.
    const sessions = await env.db.selectFrom('sagegames_game_sessions').selectAll().where('match_id', '=', created.matchId).execute();
    expect(sessions.map((s) => s.status)).toEqual(['completed', 'completed']);
    const hosted = await api.get(`/v2/matches/${created.matchId}`).set(auth(apiKey));
    expect(hosted.body).toMatchObject({ kind: 'turns', status: 'finished', seat: null });
  });

  it('resigns, then makes one rematch with the seats swapped', async () => {
    const created = await create();
    const [ada, bayo] = [await seatToken(created.matchId, 'ada'), await seatToken(created.matchId, 'bayo')];
    const resigned = await api.post(`/v2/sessions/${bayo.playerId}/turn/resign`).set(auth(bayo.playerToken));
    expect(resigned.body).toMatchObject({ winner: 0, ending: 'resigned', status: 'finished' });

    const r1 = await api.post(`/v2/sessions/${ada.playerId}/turn/rematch`).set(auth(ada.playerToken));
    expect(r1.status).toBe(201);
    const r2 = await api.post(`/v2/sessions/${bayo.playerId}/turn/rematch`).set(auth(bayo.playerToken));
    expect(r2.status).toBe(200);
    expect(r2.body.matchId).toBe(r1.body.matchId);

    const rematch = await turnOf({ playerId: r2.body.playerId, playerToken: r2.body.playerToken });
    expect(rematch.players.map((p) => p.externalUserId)).toEqual(['bayo', 'ada']);
    expect(rematch).toMatchObject({ yourTurn: true, rematchOf: created.matchId });
    expect((await turnOf(ada)).rematch).toBe(r1.body.matchId);
  });

  it('loses a player on time when the clock runs out', async () => {
    const created = await create({ turnTimeoutSec: 60 });
    const ada = await seatToken(created.matchId, 'ada');
    const later = new Date(Date.now() + 61_000);
    env.ctx.now = () => later;
    const view = await turnOf(ada);
    expect(view).toMatchObject({ winner: 1, ending: 'timeout', status: 'finished' });
  });

  it('refuses kind turns for a game without two-person rules', async () => {
    const res = await api
      .post('/v2/matches')
      .set(auth(apiKey))
      .send({ gameId: 'game_memory_001', kind: 'turns', players: [{ externalUserId: 'a' }, { externalUserId: 'b' }] });
    expect(res.body.code).toBe('not_a_turn_game');
  });

  it('keeps Whot hands hidden from the other seat and from watchers', async () => {
    const created = await create({ gameId: 'game_whot_001', allowSpectators: true });
    const [ada, bayo] = [await seatToken(created.matchId, 'ada'), await seatToken(created.matchId, 'bayo')];
    const a = (await turnOf(ada)).state as { hands: number[][] };
    const b = (await turnOf(bayo)).state as { hands: number[][] };
    expect(a.hands[0].every((c) => c >= 0)).toBe(true);
    expect(a.hands[1].every((c) => c < 0)).toBe(true);
    expect(b.hands[0].every((c) => c >= 0)).toBe(true);
    expect(b.hands[0]).not.toEqual(a.hands[0]);
    // The deck order (the seed) never reaches anyone.
    expect((created.state as { seed: string }).seed).toBe('');
    const watched = created.state as { hands: number[][] };
    expect(watched.hands.flat().every((c) => c < 0)).toBe(true);
  });

  it('plays live over the socket, with watchers and rate-limited reactions', async () => {
    const created = await create({ gameId: 'game_whot_001', allowSpectators: true });
    const [ada, bayo] = [await seatToken(created.matchId, 'ada'), await seatToken(created.matchId, 'bayo')];
    const watch = await api.post(`/v2/matches/${created.matchId}/watch`).set(auth(apiKey));
    expect(watch.status).toBe(201);

    const [sa, sb, sw] = [socket(), socket(), socket()];
    const va = await sa.auth(ada.playerToken);
    await sb.auth(bayo.playerToken);
    await sw.auth(watch.body.watchToken);
    await sa.next('watchers', (m) => m.count === 1);
    expect(va.match.yourTurn).toBe(true);

    const state = va.match.state as never;
    const playable = whotPlayableCards(state);
    const action = playable.length
      ? ['PLAY', WHOT_DECK[playable[0]].shape === 'whot' ? { card: playable[0], call: 'star' } : { card: playable[0] }]
      : ['DRAW', {}];
    sa.send({ type: 'move', seq: va.match.seq, a: action });
    const seen = await sb.next('turn', (m) => m.match.seq >= 1);
    expect(seen.match.seat).toBe(1);
    await sw.next('turn', (m) => m.match.seq >= 1 && m.match.seat === null);

    // Watchers can't move; reactions are limited to the list and to one every 2 seconds.
    sw.send({ type: 'move', seq: 1, a: ['DRAW', {}] });
    await sw.next('error', (m) => m.code === 'watching_only');
    sw.send({ type: 'react', emoji: '🔥' });
    await sa.next('reaction', (m) => m.emoji === '🔥' && m.watching);
    sw.send({ type: 'react', emoji: '🔥' });
    await sw.next('error', (m) => m.code === 'rate_limited');
    sb.send({ type: 'react', emoji: '🍕' });
    await sb.next('error', (m) => m.code === 'invalid_reaction');

    // A forged watch token is refused.
    const bad = socket();
    await bad.opened;
    bad.send({ type: 'auth', token: `w.${created.matchId}.9999999999.forged` });
    await bad.next('error', (m) => m.code === 'invalid_token');
  });
});
