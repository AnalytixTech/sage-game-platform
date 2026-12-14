import { Router } from 'express';
import { z } from 'zod';
import { createAuth, SessionRow } from '../http/auth';
import { AppContext } from '../http/context';
import { asyncHandler, HttpError, parse } from '../http/errors';
import { TurnHub } from '../realtime/TurnHub';
import { playTurn, readTurnGame, rematchTurn, resignTurn, TurnOptions } from '../services/turns';
import { sessionTournament } from '../services/tournaments';

/** Player endpoints for Play a friend, authenticated with the seat token like any session. */
export function turnPlayerRoutes(ctx: AppContext, auth: ReturnType<typeof createAuth>, turns: TurnHub, turnOptions: TurnOptions = {}): Router {
  const router = Router();
  const seat = (res: { locals: Record<string, unknown> }) => {
    const session = res.locals.session as SessionRow;
    if (session.mode !== 'match' || !session.match_id) throw new HttpError(409, 'This session is not part of a match', 'not_a_turn_game');
    return { session, matchId: session.match_id };
  };

  router.get(
    '/:sessionId/turn',
    auth.requireSession(),
    asyncHandler(async (_req, res) => {
      const { session, matchId } = seat(res);
      res.json(await readTurnGame(ctx, matchId, { sessionId: session.id }, turnOptions));
    })
  );

  router.get(
    '/:sessionId/tournament',
    auth.requireSession(30 * 86_400_000),
    asyncHandler(async (_req, res) => {
      const { session } = seat(res);
      res.json(await sessionTournament(ctx, session));
    })
  );

  router.post(
    '/:sessionId/turn/moves',
    auth.requireSession(),
    asyncHandler(async (req, res) => {
      const body = parse(
        z.object({ seq: z.number().int().min(0), action: z.tuple([z.string().min(1).max(32)]).rest(z.unknown()) }),
        req.body
      );
      const { session, matchId } = seat(res);
      const view = await playTurn(ctx, session.id, matchId, { seq: body.seq, action: [body.action[0], body.action[1]] }, turnOptions);
      await turns.changed(matchId);
      res.json(view);
    })
  );

  router.post(
    '/:sessionId/turn/resign',
    auth.requireSession(),
    asyncHandler(async (_req, res) => {
      const { session, matchId } = seat(res);
      const view = await resignTurn(ctx, session.id, matchId, turnOptions);
      await turns.changed(matchId);
      res.json(view);
    })
  );

  router.post(
    '/:sessionId/turn/rematch',
    auth.requireSession(30 * 86_400_000),
    asyncHandler(async (_req, res) => {
      const { session, matchId } = seat(res);
      const token = await rematchTurn(ctx, session, matchId);
      // Tell both players' screens that a rematch is waiting.
      await turns.changed(matchId);
      res.status(token.created ? 201 : 200).json(token);
    })
  );

  return router;
}
