import fs from 'fs';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { dialectOf } from './db/db';
import { pendingMigrations } from './db/migrate';
import { BootstrapKey, createAuth } from './http/auth';
import { AppContext } from './http/context';
import { asyncHandler, errorMiddleware, HttpError } from './http/errors';
import { requestLog } from './observability/requestLog';
import { MatchHub, RealtimeOptions, DEFAULT_REALTIME } from './realtime/MatchRoom';
import { TurnHub } from './realtime/TurnHub';
import { matchRoutes } from './routes/matches';
import { turnPlayerRoutes } from './routes/turns';
import { tournamentRoutes } from './routes/tournaments';
import { tournamentHook } from './services/tournaments';
import { challengeLinkRoutes } from './routes/challengeLinks';
import { portalRoutes } from './routes/portal';
import { v1Routes } from './routes/v1';
import { v2Routes } from './routes/v2';

export interface AppOptions {
  bootstrapKeys?: BootstrapKey[];
  /** Built developer portal (services/portal/dist). Served at /portal when present. */
  portalDir?: string;
  /** Battle timings (tests shorten them). */
  realtime?: Partial<RealtimeOptions>;
}

/** Game API: bearer tokens only (no cookies), so any origin may call it. */
function cors(req: Request, res: Response, next: NextFunction) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

export function createApp(ctx: AppContext, options: AppOptions = {}) {
  const app = express();
  const auth = createAuth(ctx, options.bootstrapKeys ?? []);
  const hub = new MatchHub(
    ctx.db,
    () => ctx.now().getTime(),
    ctx.logger.child({ component: 'matches' }),
    { ...DEFAULT_REALTIME, ...options.realtime },
    undefined,
    ctx.judge
  );
  // server.ts attaches the WebSocket endpoint to the same hub.
  app.locals.matchHub = hub;
  // Tournament games move their tournament on when they end, however they end.
  const turnOptions = { onFinished: tournamentHook(ctx) };
  const turns = new TurnHub(ctx, hub.bus, turnOptions);
  app.locals.turnHub = turns;
  app.locals.turnOptions = turnOptions;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // The two sageanalytix.cloud hosts: visit counts and error reports, used on our own site only.
          connectSrc: ["'self'", 'https://analytics.sageanalytix.cloud', 'https://errors.sageanalytix.cloud'],
          imgSrc: ["'self'", 'data:', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'", 'https://analytics.sageanalytix.cloud'],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(requestLog(ctx.logger.child({ component: 'http' })));
  app.use(express.json({ limit: '256kb' }));
  // Express 5 leaves the body undefined when none was sent; the routes expect an object.
  app.use((req, _res, next) => {
    req.body ??= {};
    next();
  });

  // Health: the database answers and every migration is applied.
  app.get(
    '/healthz',
    asyncHandler(async (_req, res) => {
      const pending = await pendingMigrations(ctx.db);
      res.status(pending.length ? 503 : 200).json({
        ok: pending.length === 0,
        database: dialectOf(ctx.db),
        migrations: pending.length ? 'pending' : 'current',
        ...(pending.length ? { pending } : {}),
      });
    })
  );

  app.use('/v1', cors, v1Routes(ctx, auth));
  app.use('/v2/matches', cors, matchRoutes(ctx, auth, hub, turns, turnOptions));
  app.use('/v2/tournaments', cors, tournamentRoutes(ctx, auth));
  app.use('/v2/sessions', cors, turnPlayerRoutes(ctx, auth, turns, turnOptions));
  app.use('/v2', cors, v2Routes(ctx, auth, turns, turnOptions));
  app.use('/portal/api', portalRoutes(ctx, auth));
  // Challenge a friend short links: a preview page that opens the app.
  app.use('/c', challengeLinkRoutes(ctx));

  const portalDir = options.portalDir;
  if (portalDir && fs.existsSync(path.join(portalDir, 'index.html'))) {
    app.use('/portal', express.static(portalDir, { index: 'index.html', maxAge: '1h' }));
    // Single-page app: unknown /portal paths load the app shell.
    app.get(/^\/portal(\/.*)?$/, (_req, res) => res.sendFile(path.join(portalDir, 'index.html')));
    // Search engines and AI assistants look for these at the site root.
    const rootFile = (route: string, file: string, type: string) =>
      app.get(route, (_req, res) => res.type(type).sendFile(path.join(portalDir, file)));
    rootFile('/llms.txt', 'docs/llms.txt', 'text/plain');
    rootFile('/llms-full.txt', 'docs/llms-full.txt', 'text/plain');
    rootFile('/sitemap.xml', 'sitemap.xml', 'application/xml');
  }
  app.get('/robots.txt', (_req, res) =>
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /portal/',
        'Disallow: /portal/api/',
        'Disallow: /v1/',
        'Disallow: /v2/',
        '',
        `Sitemap: ${ctx.config.publicBaseUrl}/sitemap.xml`,
        '',
      ].join('\n'),
    ),
  );
  app.get('/', (_req, res) => res.redirect('/portal/'));

  app.use((_req, _res, next) => next(new HttpError(404, 'Not found', 'not_found')));
  app.use(errorMiddleware(ctx.logger));
  return app;
}
