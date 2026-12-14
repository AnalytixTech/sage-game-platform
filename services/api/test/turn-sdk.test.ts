import http from 'http';
import { AddressInfo } from 'net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { MatchSeat, TurnController, WebSocketLike } from '@sagegames/core';
import { ayoPlayablePits, ayoRules } from '@sagegames/game-ayo';
import { createApp } from '../src/app';
import { MatchHub } from '../src/realtime/MatchRoom';
import { TurnHub } from '../src/realtime/TurnHub';
import { attachRealtime } from '../src/realtime/wsServer';
import { createTestEnv, TestEnv } from './support/setup';

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(predicate: () => boolean, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out');
    await sleep(10);
  }
}

describe('SDK TurnController against the real server', () => {
  let env: TestEnv;
  let server: http.Server;
  let baseUrl: string;
  let apiKey: string;
  let realtime: { close(): Promise<void> };
  let api: TestEnv['api'];
  const controllers: TurnController[] = [];

  beforeEach(async () => {
    env = await createTestEnv();
    env.ctx.now = () => new Date();
    const app = createApp(env.ctx);
    server = http.createServer(app);
    realtime = attachRealtime(server, env.ctx, app.locals.matchHub as MatchHub, app.locals.turnHub as TurnHub);
    await new Promise<void>((r) => server.listen(0, r));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    api = (await import('supertest')).default(app) as unknown as TestEnv['api'];
    const dev = await env.signIn();
    const created = await api.post('/portal/api/apps').set(auth(dev.token)).send({ name: 'Japabudz' });
    apiKey = (await api.post(`/portal/api/apps/${created.body.id}/keys`).set(auth(dev.token)).send({})).body.key;
  });

  afterEach(async () => {
    controllers.splice(0).forEach((c) => c.dispose());
    await realtime.close();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await env.close();
  });

  const controller = (opts: { seat?: MatchSeat; watchToken?: string }) => {
    const c = new TurnController({
      baseUrl,
      ...opts,
      resolveRules: (id) => (id === ayoRules.gameId ? ayoRules : undefined),
      createSocket: (url) => new WebSocket(url) as unknown as WebSocketLike,
      reconnectDelaysMs: [50, 100],
    });
    controllers.push(c);
    void c.connect();
    return c;
  };

  it('plays Ayo between two controllers, with a watcher, then rematches', async () => {
    const m = await api
      .post('/v2/matches')
      .set(auth(apiKey))
      .send({ gameId: 'game_ayo_001', kind: 'turns', allowSpectators: true, players: [{ externalUserId: 'ada', displayName: 'Ada' }, { externalUserId: 'bayo', displayName: 'Bayo' }] });
    const seat = async (externalUserId: string): Promise<MatchSeat> => {
      const t = await api.post(`/v2/matches/${m.body.matchId}/tokens`).set(auth(apiKey)).send({ externalUserId });
      return { matchId: t.body.matchId, playerToken: t.body.playerToken };
    };
    const watchToken = (await api.post(`/v2/matches/${m.body.matchId}/watch`).set(auth(apiKey))).body.watchToken;
    const [a, b, w] = [controller({ seat: await seat('ada') }), controller({ seat: await seat('bayo') }), controller({ watchToken })];
    await until(() => [a, b, w].every((c) => c.getSnapshot().phase === 'playing'));
    expect(w.getSnapshot().watching).toBe(true);
    expect(b.move('SOW', { pit: 0 })).toBe(false); // not Bayo's turn

    // Play a few moves through the board's runtime, as a tap would.
    for (let i = 0; i < 6; i++) {
      const mover = [a, b].find((c) => c.getSnapshot().match!.yourTurn)!;
      const s = mover.getSnapshot();
      const seq = s.match!.seq;
      s.runtime!.dispatch('SOW', { pit: ayoPlayablePits(s.runtime!.getSnapshot().state as never)[0] });
      await until(() => [a, b, w].every((c) => c.getSnapshot().match!.seq > seq));
    }

    a.react('👏');
    await until(() => b.getSnapshot().reactions.some((r) => r.emoji === '👏'));
    b.resign();
    await until(() => [a, b, w].every((c) => c.getSnapshot().phase === 'finished'));
    expect(a.getSnapshot().match).toMatchObject({ winner: 0, ending: 'resigned' });

    const fromBayo = await b.rematch();
    await until(() => a.getSnapshot().match!.rematch === fromBayo.matchId);
    const fromAda = await a.rematch();
    expect(fromAda.matchId).toBe(fromBayo.matchId);
    const next = controller({ seat: fromBayo });
    await until(() => next.getSnapshot().phase === 'playing');
    expect(next.getSnapshot().match!.yourTurn).toBe(true);
  });
});
