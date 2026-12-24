import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { createAuth, SessionRow } from '../http/auth';
import { AppContext, HostAuth } from '../http/context';
import { asyncHandler, HttpError, parse } from '../http/errors';
import { appTimeZone, leaderboard, leaderboardFor, playerStats } from '../services/leaderboards';
import { isTimeZone, PERIODS } from '../services/periods';
import { listResults } from '../services/results';
import { deleteQuizBank, getQuizBank, listQuizBanks, quizBankBody, saveQuizBank } from '../services/quizBanks';
import { catalogHandlers } from './catalogHandlers';
import { challengeShareUrl, challengeView, createFriendChallenge, dailyChallenge, hostChallengeBoard, sessionChallenge } from '../services/challenges';
import { TurnHub } from '../realtime/TurnHub';
import { deletePlayer, exportPlayer } from '../services/players';
import { playerProgress } from '../services/progress';
import { TurnOptions } from '../services/turns';
import { avatarUrl, displayName, getProfile, updateProfile } from '../services/profiles';
import { casualBoards } from '../services/ranking';
import { COMPLETE_GRACE_MS, completeSession, createSession, LATE_WINDOW_MS, loadCompletion, playPayload, startSession } from '../services/sessions';

const id = z.string().trim().min(1).max(128);
const jsonObject = z.record(z.string(), z.unknown());

const createSessionBody = (production: boolean) => z.object({
  gameId: z.string().trim().min(1).max(64),
  externalUserId: id,
  displayName: displayName.optional(),
  avatarUrl: avatarUrl(production).nullable().optional(),
  contextId: id.optional(),
  config: jsonObject.optional(),
  metadata: jsonObject.optional(),
  /** 'daily': today's daily challenge for the game. */
  challenge: z.literal('daily').optional(),
  /** Play a "beat my score" (or daily) challenge by id. */
  challengeId: id.optional(),
  /** False for practice: the game is kept but never ranked and earns no progress. */
  ranked: z.boolean().optional(),
});

const boardQuery = z.object({
  period: z.enum(PERIODS).optional(),
  /** IANA zone for today, this_week and this_month; defaults to the app's time zone. */
  timeZone: z.string().trim().refine(isTimeZone, 'Unknown time zone').optional(),
  contextId: id.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

export function v2Routes(ctx: AppContext, auth: ReturnType<typeof createAuth>, turns: TurnHub, turnOptions: TurnOptions = {}): Router {
  const router = Router();
  const isTest = ctx.config.env === 'test';
  const production = ctx.config.env === 'production';
  const sessionBody = createSessionBody(production);
  const profileBody = z
    .object({ displayName: displayName.min(1).nullable().optional(), avatarUrl: avatarUrl(production).nullable().optional() })
    .refine((b) => b.displayName !== undefined || b.avatarUrl !== undefined, 'Send displayName, avatarUrl or both');
  const limiter = (max: number, keyFrom?: (token: string | undefined, ip: string) => string) =>
    rateLimit({
      windowMs: 60_000,
      limit: max,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: () => isTest,
      keyGenerator: keyFrom ? (req) => keyFrom(req.headers.authorization, ipKeyGenerator(req.ip ?? '')) : undefined,
      message: { error: 'Too many requests', code: 'rate_limited' },
    });
  const hostLimit = limiter(600, (auth, ip) => auth ?? ip);
  /** Reading or deleting everything about a player is slow, and rare. */
  const dataLimit = limiter(60, (auth, ip) => auth ?? ip);
  const playerLimit = limiter(120);
  const completeLimit = limiter(30);

  // ---- Catalog (public; narrowed to the app's games when a host key is sent) ----

  const catalog = catalogHandlers(ctx);
  router.get('/games', auth.optionalHost, catalog.list);
  router.get('/games/:gameId/thumbnail.svg', catalog.thumbnail);
  router.get('/games/:gameId', auth.optionalHost, catalog.get);

  // ---- Host (server-to-server, API key) ----

  router.post(
    '/sessions',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      const body = parse(sessionBody, req.body);
      res.status(201).json(await createSession(ctx, res.locals.host, body));
    })
  );

  router.get(
    '/sessions/:sessionId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      const host: HostAuth = res.locals.host;
      const s = await ctx.db
        .selectFrom('sagegames_game_sessions')
        .selectAll()
        .where('id', '=', req.params.sessionId)
        .where('tenant_id', '=', host.tenantId)
        .executeTakeFirst();
      if (!s) throw new HttpError(404, 'Session not found', 'session_not_found');
      const result = s.status === 'completed' ? await loadCompletion(ctx.db, s.id) : null;
      res.json({
        id: s.id,
        gameId: s.game_id,
        externalUserId: s.external_user_id,
        displayName: s.display_name,
        contextId: s.context_id,
        status: s.status,
        isTest: s.is_test,
        metadata: s.metadata,
        expiresAt: new Date(s.expires_at).toISOString(),
        startedAt: s.started_at ? new Date(s.started_at).toISOString() : null,
        completedAt: s.completed_at ? new Date(s.completed_at).toISOString() : null,
        result,
      });
    })
  );

  router.get(
    '/results',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      const query = parse(
        z.object({
          externalUserId: id.optional(),
          gameId: id.optional(),
          contextId: id.optional(),
          since: z.coerce.date().optional(),
          limit: z.coerce.number().int().min(1).max(200).default(50),
        }),
        req.query
      );
      res.json(await listResults(ctx.db, (res.locals.host as HostAuth).tenantId, query));
    })
  );

  router.get(
    '/leaderboards/:gameId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      // With externalUserId, the board also says where that player stands (`you`).
      const query = parse(boardQuery.extend({ externalUserId: id.optional() }), req.query);
      const host: HostAuth = res.locals.host;
      const filter = {
        tenantId: host.tenantId,
        gameId: req.params.gameId,
        period: query.period,
        contextId: query.contextId,
        timeZone: query.timeZone ?? (await appTimeZone(ctx.db, host.tenantId)),
        casualBoards: await casualBoards(ctx.db, host.tenantId),
      };
      res.json(
        query.externalUserId
          ? await leaderboardFor(ctx.db, filter, query.externalUserId, query, ctx.now())
          : await leaderboard(ctx.db, filter, query, ctx.now())
      );
    })
  );

  // ---- Players (host): their current name and picture ----

  router.get(
    '/users/:externalUserId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await getProfile(ctx.db, res.locals.host, parse(id, req.params.externalUserId)));
    })
  );

  router.patch(
    '/users/:externalUserId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      const externalUserId = parse(id, req.params.externalUserId);
      res.json(await updateProfile(ctx.db, res.locals.host, externalUserId, parse(profileBody, req.body), ctx.now()));
    })
  );

  /** Everything held about a player, to hand to them. */
  router.get(
    '/users/:externalUserId/export',
    dataLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json(await exportPlayer(ctx, res.locals.host, parse(id, req.params.externalUserId)));
    })
  );

  /** Delete a player. Games they shared stay in the other players' history, without their id or name. */
  router.delete(
    '/users/:externalUserId',
    dataLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await deletePlayer(ctx, res.locals.host, parse(id, req.params.externalUserId), { ...turnOptions, changed: (matchId) => turns.changed(matchId) }));
    })
  );

  router.get(
    '/users/:externalUserId/stats',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await playerStats(ctx.db, (res.locals.host as HostAuth).tenantId, req.params.externalUserId));
    })
  );

  router.get(
    '/users/:externalUserId/progress',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await playerProgress(ctx.db, (res.locals.host as HostAuth).tenantId, req.params.externalUserId, ctx.now()));
    })
  );

  // ---- Challenges (host) ----

  router.get(
    '/challenges/daily/:gameId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await challengeView(ctx.db, await dailyChallenge(ctx, res.locals.host, req.params.gameId)));
    })
  );

  router.get(
    '/challenges/:challengeId/leaderboard',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await hostChallengeBoard(ctx, res.locals.host, req.params.challengeId));
    })
  );

  // ---- Quiz banks (host) ----

  const tenantOf = (res: { locals: Record<string, unknown> }) => (res.locals.host as HostAuth).tenantId;

  router.get(
    '/quiz-banks',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (_req, res) => {
      res.json(await listQuizBanks(ctx.db, tenantOf(res)));
    })
  );

  router.get(
    '/quiz-banks/:bankId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      res.json(await getQuizBank(ctx.db, tenantOf(res), req.params.bankId));
    })
  );

  router.put(
    '/quiz-banks/:bankId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      const body = parse(quizBankBody, req.body);
      res.json(await saveQuizBank(ctx.db, tenantOf(res), req.params.bankId, body, ctx.now()));
    })
  );

  router.delete(
    '/quiz-banks/:bankId',
    hostLimit,
    auth.requireHost,
    asyncHandler(async (req, res) => {
      await deleteQuizBank(ctx.db, tenantOf(res), req.params.bankId);
      res.status(204).end();
    })
  );

  // ---- Player (session token) ----

  router.get(
    '/sessions/:sessionId/play',
    playerLimit,
    auth.requireSession(),
    asyncHandler(async (_req, res) => {
      res.json(await playPayload(ctx, res.locals.session));
    })
  );

  router.post(
    '/sessions/:sessionId/start',
    playerLimit,
    auth.requireSession(),
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ rulesVersion: z.number().int().positive().optional() }), req.body ?? {});
      res.json(await startSession(ctx, res.locals.session, body.rulesVersion));
    })
  );

  router.post(
    '/sessions/:sessionId/complete',
    completeLimit,
    auth.requireSession(LATE_WINDOW_MS),
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ log: z.unknown() }), req.body);
      const outcome = await completeSession(ctx, (res.locals.session as SessionRow).id, body.log);
      res.status(outcome.status === 'rejected' ? 422 : 200).json(outcome);
    })
  );

  router.get(
    '/sessions/:sessionId/leaderboard',
    playerLimit,
    auth.requireSession(COMPLETE_GRACE_MS, { afterResult: true }),
    asyncHandler(async (req, res) => {
      const s: SessionRow = res.locals.session;
      const query = parse(boardQuery.extend({ scope: z.enum(['context', 'game']).default('context') }), req.query);
      const contextId = query.scope === 'context' ? s.context_id : null;
      res.json(
        await leaderboardFor(
          ctx.db,
          {
            tenantId: s.tenant_id,
            gameId: s.game_id,
            period: query.period,
            contextId,
            timeZone: query.timeZone ?? (await appTimeZone(ctx.db, s.tenant_id)),
            casualBoards: await casualBoards(ctx.db, s.tenant_id),
          },
          s.external_user_id,
          query,
          ctx.now()
        )
      );
    })
  );

  router.get(
    '/sessions/:sessionId/challenge',
    playerLimit,
    auth.requireSession(COMPLETE_GRACE_MS, { afterResult: true }),
    asyncHandler(async (_req, res) => {
      res.json(await sessionChallenge(ctx, res.locals.session));
    })
  );

  /** Beat my score: turn this finished game into a challenge for friends. */
  router.post(
    '/sessions/:sessionId/challenge',
    playerLimit,
    auth.requireSession(COMPLETE_GRACE_MS, { afterResult: true }),
    asyncHandler(async (_req, res) => {
      const s: SessionRow = res.locals.session;
      const c = await createFriendChallenge(ctx, s);
      res.status(201).json(await challengeView(ctx.db, c, await challengeShareUrl(ctx, c)));
    })
  );

  return router;
}
