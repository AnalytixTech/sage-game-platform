import { Router } from 'express';
import { z } from 'zod';
import { createAuth } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { playerInput } from '../services/profiles';
import { asyncHandler, HttpError, parse } from '../http/errors';
import { MatchHub } from '../realtime/MatchRoom';
import { createMatch, getMatchView, joinMatch, loadMatch, mintPlayerToken } from '../services/matches';
import { TurnHub } from '../realtime/TurnHub';
import { createTurnMatch, issueWatchToken, MAX_TURN_TIMEOUT_SEC, MIN_TURN_TIMEOUT_SEC, readTurnGame, TurnMatchRow, TurnOptions } from '../services/turns';

const id = z.string().trim().min(1).max(128);

/** Host (API key) endpoints for online battles. Players connect to /v2/ws with their seat token. */
export function matchRoutes(ctx: AppContext, auth: ReturnType<typeof createAuth>, hub: MatchHub, turns: TurnHub, turnOptions: TurnOptions = {}): Router {
  const router = Router();
  router.use(auth.requireHost);
  const player = playerInput(ctx.config.env === 'production');
  const host = (res: { locals: Record<string, unknown> }) => res.locals.host as HostAuth;

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parse(
        z.object({
          gameId: z.string().trim().min(1).max(64),
          players: z.array(player).max(16).default([]),
          allowJoin: z.boolean().optional(),
          minPlayers: z.number().int().min(2).max(16).optional(),
          maxPlayers: z.number().int().min(2).max(16).optional(),
          lobbyTimeoutSec: z.number().int().min(15).max(600).optional(),
          contextId: id.optional(),
          config: z.record(z.string(), z.unknown()).optional(),
          kind: z.enum(['race', 'turns']).default('race'),
          turnTimeoutSec: z.number().int().min(MIN_TURN_TIMEOUT_SEC).max(MAX_TURN_TIMEOUT_SEC).optional(),
          allowSpectators: z.boolean().optional(),
        }),
        req.body
      );
      if (body.kind === 'turns') {
        // Play a friend: the game lives in the database, so a restarting server doesn't matter.
        if (body.allowJoin) throw new HttpError(400, 'Play a friend games have exactly two named players', 'invalid_request');
        const made = await createTurnMatch(ctx, host(res), body);
        res.status(201).json(await readTurnGame(ctx, made.id, null, turnOptions));
        return;
      }
      if (body.turnTimeoutSec !== undefined || body.allowSpectators !== undefined) {
        throw new HttpError(400, "turnTimeoutSec and allowSpectators are for kind 'turns'", 'invalid_request');
      }
      if (hub.isDraining) {
        res.setHeader('Retry-After', '5');
        throw new HttpError(503, 'This server is restarting; try again in a few seconds', 'server_restarting');
      }
      if (body.minPlayers && body.maxPlayers && body.minPlayers > body.maxPlayers) {
        throw new HttpError(400, 'minPlayers cannot exceed maxPlayers', 'invalid_request');
      }
      res.status(201).json(await createMatch(ctx, host(res), body));
    })
  );

  router.get(
    '/:matchId',
    asyncHandler(async (req, res) => {
      const row = (await loadMatch(ctx.db, host(res).tenantId, req.params.matchId)) as TurnMatchRow | null;
      if (row?.kind === 'turns') {
        res.json(await readTurnGame(ctx, row.id, null, turnOptions));
        return;
      }
      const stored = await getMatchView(ctx.db, host(res).tenantId, req.params.matchId);
      if (!stored) throw new HttpError(404, 'Match not found', 'match_not_found');
      // A live room knows connections, progress and scores; fall back to what's stored.
      const live = await hub.loadedRoom(req.params.matchId);
      res.json(live ? live.view() : stored);
    })
  );

  router.post(
    '/:matchId/tokens',
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ externalUserId: id }), req.body);
      res.status(201).json(await mintPlayerToken(ctx, host(res), req.params.matchId, body.externalUserId));
    })
  );

  router.post(
    '/:matchId/players',
    asyncHandler(async (req, res) => {
      const body = parse(player, req.body);
      const { token, added } = await joinMatch(ctx, host(res), req.params.matchId, body);
      if (added) (await hub.loadedRoom(req.params.matchId))?.addPlayer(added);
      res.status(201).json(token);
    })
  );

  router.post(
    '/:matchId/watch',
    asyncHandler(async (req, res) => {
      res.status(201).json(await issueWatchToken(ctx, host(res), req.params.matchId));
    })
  );

  return router;
}
