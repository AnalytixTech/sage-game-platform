import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { ServerMessage } from '@sagegames/types';
import { sha256Hex } from '../auth/keys';
import { AppContext } from '../http/context';
import { MatchHub, parseClientMessage, RoomSocket } from './MatchRoom';
import { TurnConnection, TurnHub } from './TurnHub';
import { verifyWatchToken } from '../services/turns';

export const WS_PATH = '/v2/ws';
const AUTH_TIMEOUT_MS = 5000;
/**
 * Ping every 25 seconds: well inside the idle timeouts of Railway's and Render's proxies (and most
 * load balancers, typically 60 seconds or more), so quiet lobbies stay connected. A socket that
 * misses a whole interval without a pong is closed.
 */
export const HEARTBEAT_MS = 25_000;
/** More than this many messages in one second closes the connection. */
const MAX_MESSAGES_PER_SECOND = 40;

/**
 * Battle connections on /v2/ws. The first message must be { type: 'auth', token } with a match
 * seat token (never in the URL, so it doesn't end up in logs). Play a friend games take the same
 * seat tokens, and watchers authenticate with a watch token from POST /v2/matches/:id/watch.
 */
export function attachRealtime(server: http.Server, ctx: AppContext, hub: MatchHub, turns: TurnHub = new TurnHub(ctx, hub.bus)) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== WS_PATH) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const alive = new WeakMap<WebSocket, boolean>();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    // Behind a proxy, the client's address is in X-Forwarded-For (first entry).
    const clientIp = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress;
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));

    const socket: RoomSocket = {
      send: (message: ServerMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(message)),
      close: (code, reason) => ws.close(code, reason),
    };
    const fail = (code: string, message: string, closeCode = 4001) => {
      socket.send({ type: 'error', code, message });
      ws.close(closeCode, code);
    };

    let seat: { sessionId: string; matchId: string } | null = null;
    let turn: { matchId: string; conn: TurnConnection } | null = null;
    let authenticating = false;
    const authTimer = setTimeout(() => !seat && !turn && fail('auth_timeout', 'Authenticate within 5 seconds'), AUTH_TIMEOUT_MS);
    let windowStart = Date.now();
    let count = 0;

    ws.on('message', async (data) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > MAX_MESSAGES_PER_SECOND) return fail('rate_limited', 'Too many messages', 4008);

      const msg = parseClientMessage(data.toString());
      if (!msg) return socket.send({ type: 'error', code: 'malformed', message: 'Unrecognised message' });

      if (turn) return turns.handle(turn.matchId, turn.conn, msg as { type: string });

      if (!seat) {
        if (msg.type !== 'auth' || authenticating) return fail('unauthenticated', 'Send { type: "auth", token } first');
        authenticating = true;
        if (msg.token.startsWith('w.')) {
          const matchId = verifyWatchToken(ctx, msg.token);
          if (!matchId) return fail('invalid_token', 'Invalid or expired watch token');
          clearTimeout(authTimer);
          turn = { matchId, conn: { socket, seat: null, lastReactionAt: 0 } };
          return turns.attach(matchId, turn.conn).catch(() => fail('match_closed', 'This game cannot be watched', 4004));
        }
        const session = await ctx.db
          .selectFrom('sagegames_game_sessions')
          .selectAll()
          .where('session_token_hash', '=', sha256Hex(msg.token))
          .executeTakeFirst();
        if (!session || session.mode !== 'match' || !session.match_id) return fail('invalid_token', 'Invalid match token');
        if (session.expires_at.getTime() <= ctx.now().getTime()) return fail('token_expired', 'This match seat has expired');
        const match = await ctx.db.selectFrom('sagegames_matches').select(['kind']).where('id', '=', session.match_id).executeTakeFirst();
        if (match?.kind === 'turns') {
          clearTimeout(authTimer);
          const players = await ctx.db
            .selectFrom('sagegames_match_players')
            .select(['session_id'])
            .where('match_id', '=', session.match_id)
            .orderBy('joined_at')
            .execute();
          const index = players.findIndex((p) => p.session_id === session.id);
          turn = {
            matchId: session.match_id,
            conn: {
              socket,
              seat: { sessionId: session.id, seat: index === 1 ? 1 : 0, name: session.display_name, userId: session.external_user_id },
              lastReactionAt: 0,
            },
          };
          return turns.attach(turn.matchId, turn.conn).catch(() => fail('match_closed', 'This game is no longer available', 4004));
        }
        const room = await hub.room(session.match_id);
        if (!room) return fail('match_closed', 'This match is no longer running', 4004);
        clearTimeout(authTimer);
        seat = { sessionId: session.id, matchId: session.match_id };
        room.attach(seat.sessionId, socket);
        return;
      }

      const room = await hub.room(seat.matchId);
      room?.handle(seat.sessionId, socket, msg);
    });

    ws.on('close', async () => {
      clearTimeout(authTimer);
      if (turn) return turns.detach(turn.matchId, turn.conn);
      if (!seat) return;
      const room = await hub.loadedRoom(seat.matchId);
      room?.detach(seat.sessionId, socket);
    });

    ws.on('error', (err) => ctx.logger.warn('websocket error', { component: 'ws', err, clientIp }));
  });

  return {
    close: async () => {
      clearInterval(heartbeat);
      turns.shutdown();
      await hub.shutdown();
      wss.close();
    },
  };
}
