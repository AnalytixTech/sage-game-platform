import crypto from 'crypto';
import { Db, json } from '../db/db';

/** Events added after apps were already receiving webhooks: sent only to apps that turn them on. */
export const OPTIONAL_EVENTS = ['match.turn', 'match.created', 'match.cancelled', 'match.aborted'] as const;
export type OptionalEvent = (typeof OPTIONAL_EVENTS)[number];

export type WebhookEvent = 'session.completed' | 'match.finished' | 'tournament.round_started' | 'tournament.finished' | OptionalEvent;

/**
 * Queue an event for the tenant (no-op when the tenant has no webhook URL, or hasn't turned an optional event on). Call inside the business transaction.
 * `now` is the app clock (not the database's), so it's due on the same clock the dispatcher checks.
 */
export async function enqueueWebhook(q: Db, tenantId: string, event: WebhookEvent, data: unknown, now: Date): Promise<void> {
  const tenant = await q.selectFrom('sagegames_tenants').select(['webhook_url', 'webhook_events']).where('id', '=', tenantId).executeTakeFirst();
  if (!tenant?.webhook_url) return;
  if ((OPTIONAL_EVENTS as readonly string[]).includes(event) && !tenant.webhook_events?.includes(event)) return;
  await q
    .insertInto('sagegames_webhook_deliveries')
    .values({ tenant_id: tenantId, event_type: event, payload: json(data), created_at: now, next_attempt_at: now })
    .execute();
}

/** Signature header value: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<body>")>. */
export function signWebhook(secret: string, body: string, timestamp: number): string {
  const mac = crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

/** Verify a signature (for hosts; also used in tests). Rejects signatures older than toleranceSec. */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  header: string,
  nowSec = Math.floor(Date.now() / 1000),
  toleranceSec = 300
): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > toleranceSec || !parts.v1) return false;
  const expected = signWebhook(secret, body, t).split('v1=')[1];
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(parts.v1, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
