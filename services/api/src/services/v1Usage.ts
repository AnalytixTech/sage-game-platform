/**
 * The v1 API is kept for SDK 1.x hosts. Every v1 response carries Deprecation and, once an end date
 * is announced (V1_SUNSET_DATE), a Sunset header; each call is counted per app, day and route, so
 * the portal can show which apps still use v1 before it is switched off.
 */
import { NextFunction, Request, Response } from 'express';
import { sql } from 'kysely';
import { Db, onConflictUpdate } from '../db/db';
import { Logger } from '../observability/logger';

/** RFC 8594 Sunset value: the end of the announced day in UTC, as an HTTP date. */
export function sunsetHeader(date: string): string {
  return new Date(`${date}T23:59:59Z`).toUTCString();
}

export async function recordV1Call(db: Db, tenantId: string, route: string, now: Date): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  const calls = sql.ref<number>('sagegames_v1_usage.calls');
  await onConflictUpdate(
    db,
    db.insertInto('sagegames_v1_usage').values({ tenant_id: tenantId, day, route: route.slice(0, 128), calls: 1, last_called_at: now }),
    ['tenant_id', 'day', 'route'],
    { calls: sql`${calls} + 1`, last_called_at: now }
  ).execute();
}

/** Middleware for /v1: headers on every response, and a count once the caller's app is known. */
export function v1Tracking(deps: { db: Db; now: () => Date; logger: Logger; sunsetDate?: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Deprecation', 'true');
    res.setHeader('Link', '</v2>; rel="successor-version"');
    if (deps.sunsetDate) res.setHeader('Sunset', sunsetHeader(deps.sunsetDate));
    res.on('finish', () => {
      const host = res.locals.host as { tenantId?: string } | undefined;
      const session = res.locals.session as { tenant_id?: string } | undefined;
      const tenantId = host?.tenantId ?? session?.tenant_id;
      if (!tenantId) return;
      const route = `${req.method} /v1${req.route?.path ?? req.path}`;
      recordV1Call(deps.db, tenantId, route, deps.now()).catch((err) => deps.logger.warn('v1 call could not be counted', { err, route }));
    });
    next();
  };
}

/** Per-route v1 calls over the last days, for the portal. */
export async function v1UsageSummary(q: Db, tenantId: string, days: number, now: Date, sunsetDate?: string) {
  const since = new Date(now.getTime() - days * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const rows = await q
    .selectFrom('sagegames_v1_usage')
    .select((eb) => ['route', eb.fn.sum<number>('calls').as('calls'), eb.fn.max('last_called_at').as('lastCalledAt')])
    .where('tenant_id', '=', tenantId)
    .where('day', '>=', since)
    .groupBy('route')
    .orderBy('route')
    .execute();
  const routes = rows.map((r) => ({
    route: r.route,
    calls: Number(r.calls),
    lastCalledAt: r.lastCalledAt ? new Date(r.lastCalledAt as unknown as string | Date).toISOString() : null,
  }));
  return { sunsetDate: sunsetDate ?? null, calls: routes.reduce((n, r) => n + r.calls, 0), routes };
}
