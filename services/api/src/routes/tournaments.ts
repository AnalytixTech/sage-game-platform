import { Router } from 'express';
import { z } from 'zod';
import { createAuth } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { playerInput } from '../services/profiles';
import { asyncHandler, parse } from '../http/errors';
import {
  cancelTournament,
  createTournament,
  getTournament,
  joinTournament,
  leaveTournament,
  listTournaments,
  MAX_TOURNAMENT_PLAYERS,
  MIN_TOURNAMENT_PLAYERS,
  startTournament,
  tournamentSeat,
} from '../services/tournaments';

const id = z.string().trim().min(1).max(128);

/** Host (API key) endpoints for tournaments: a knockout or a league of Play a friend games. */
export function tournamentRoutes(ctx: AppContext, auth: ReturnType<typeof createAuth>): Router {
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
          name: z.string().trim().min(1).max(80),
          format: z.enum(['knockout', 'league']).default('knockout'),
          config: z.record(z.string(), z.unknown()).optional(),
          contextId: id.optional(),
          maxPlayers: z.number().int().min(MIN_TOURNAMENT_PLAYERS).max(MAX_TOURNAMENT_PLAYERS).optional(),
          roundHours: z.number().int().min(1).max(24 * 14).optional(),
          startsAt: z.string().datetime({ offset: true }).optional(),
          players: z.array(player).max(MAX_TOURNAMENT_PLAYERS).optional(),
        }),
        req.body
      );
      res.status(201).json(await createTournament(ctx, host(res), body));
    })
  );

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const q = parse(z.object({ status: z.enum(['open', 'running', 'finished', 'cancelled']).optional() }), req.query);
      res.json({ tournaments: await listTournaments(ctx, host(res), q.status) });
    })
  );

  router.get(
    '/:tournamentId',
    asyncHandler(async (req, res) => {
      res.json(await getTournament(ctx, host(res), req.params.tournamentId));
    })
  );

  router.post(
    '/:tournamentId/players',
    asyncHandler(async (req, res) => {
      res.json(await joinTournament(ctx, host(res), req.params.tournamentId, parse(player, req.body)));
    })
  );

  router.delete(
    '/:tournamentId/players/:externalUserId',
    asyncHandler(async (req, res) => {
      res.json(await leaveTournament(ctx, host(res), req.params.tournamentId, req.params.externalUserId));
    })
  );

  router.post(
    '/:tournamentId/start',
    asyncHandler(async (req, res) => {
      res.json(await startTournament(ctx, host(res), req.params.tournamentId));
    })
  );

  router.post(
    '/:tournamentId/cancel',
    asyncHandler(async (req, res) => {
      res.json(await cancelTournament(ctx, host(res), req.params.tournamentId));
    })
  );

  router.post(
    '/:tournamentId/seats',
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ externalUserId: id }), req.body);
      res.status(201).json(await tournamentSeat(ctx, host(res), req.params.tournamentId, body.externalUserId));
    })
  );

  return router;
}
