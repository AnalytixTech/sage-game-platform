import crypto from 'crypto';
import { sql } from 'kysely';
import { generateApiKey, hashKeySecret, KeyMode, keyPreview, randomId } from '../auth/keys';
import { ALL_GAME_IDS } from '../catalog';
import { changed, Db, json, onConflictUpdate, utcDay } from '../db/db';
import { HttpError } from '../http/errors';

export interface TenantSummary {
  id: string;
  name: string;
  status: string;
  role: 'owner' | 'admin';
  gameIds: string[];
  webhookUrl: string | null;
  /** IANA zone for calendar leaderboard periods and daily challenges. */
  timeZone: string;
  /** The app's own web address for Challenge a friend links, with {challengeId} in it. */
  challengeUrl: string | null;
  /** "Show casual scores on leaderboards": solo results of games with hidden information count. */
  casualBoards: boolean;
  /** The optional webhook events the app turned on. */
  webhookEvents: string[];
  /** Minutes before a Play a friend turn runs out to send a reminder; null for none. */
  turnReminderMinutes: number | null;
  createdAt: string;
}

export async function createTenant(
  q: Db,
  input: { name: string; ownerUserId?: string; gameIds: string[]; id?: string },
  now: Date
): Promise<string> {
  const id = input.id ?? randomId('app', 8);
  await q.insertInto('sagegames_tenants').values({ id, name: input.name, created_at: now, updated_at: now }).execute();
  if (input.ownerUserId) {
    await q.insertInto('sagegames_tenant_members').values({ tenant_id: id, user_id: input.ownerUserId, role: 'owner', created_at: now }).execute();
  }
  await setGameAccess(q, id, input.gameIds);
  return id;
}

/** Enable exactly `gameIds` for the tenant, keeping per-game default configs. */
export async function setGameAccess(q: Db, tenantId: string, gameIds: string[]): Promise<void> {
  const known = gameIds.filter((g) => ALL_GAME_IDS.includes(g));
  await q.updateTable('sagegames_tenant_game_access').set({ is_enabled: false }).where('tenant_id', '=', tenantId).execute();
  for (const gameId of known) {
    await onConflictUpdate(
      q,
      q.insertInto('sagegames_tenant_game_access').values({ tenant_id: tenantId, game_id: gameId, is_enabled: true, allowed_configurations: json({}) }),
      ['tenant_id', 'game_id'],
      { is_enabled: true }
    ).execute();
  }
}

/** Tenants named in SAGE_TENANT_KEYS must exist so their bootstrap keys can create sessions. */
export async function ensureBootstrapTenants(db: Db, tenantIds: string[], now: Date): Promise<void> {
  for (const id of tenantIds) {
    const exists = await db.selectFrom('sagegames_tenants').select('id').where('id', '=', id).executeTakeFirst();
    if (!exists) {
      await db.transaction().execute((q) => createTenant(q, { id, name: id, gameIds: ALL_GAME_IDS }, now));
    }
  }
}

export async function requireMembership(q: Db, tenantId: string, userId: string): Promise<'owner' | 'admin'> {
  const row = await q
    .selectFrom('sagegames_tenant_members')
    .select('role')
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!row) throw new HttpError(404, 'App not found', 'app_not_found');
  return row.role;
}

export async function listTenantsForUser(q: Db, userId: string): Promise<TenantSummary[]> {
  const rows = await q
    .selectFrom('sagegames_tenants as t')
    .innerJoin('sagegames_tenant_members as m', 'm.tenant_id', 't.id')
    .select(['t.id', 't.name', 't.status', 'm.role', 't.webhook_url', 't.time_zone', 't.challenge_url', 't.casual_boards', 't.webhook_events', 't.turn_reminder_min', 't.created_at'])
    .where('m.user_id', '=', userId)
    .orderBy('t.created_at')
    .orderBy('t.id')
    .execute();
  if (rows.length === 0) return [];
  const access = await q
    .selectFrom('sagegames_tenant_game_access')
    .select(['tenant_id', 'game_id'])
    .where(
      'tenant_id',
      'in',
      rows.map((r) => r.id)
    )
    .where('is_enabled', '=', true)
    .orderBy('game_id')
    .execute();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    role: r.role,
    gameIds: access.filter((a) => a.tenant_id === r.id).map((a) => a.game_id),
    webhookUrl: r.webhook_url,
    timeZone: r.time_zone,
    challengeUrl: r.challenge_url,
    casualBoards: r.casual_boards,
    webhookEvents: r.webhook_events ?? [],
    turnReminderMinutes: r.turn_reminder_min,
    createdAt: r.created_at.toISOString(),
  }));
}

export interface ApiKeySummary {
  id: string;
  mode: KeyMode;
  label: string;
  preview: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

const MAX_ACTIVE_KEYS = 10;

export async function createApiKey(
  db: Db,
  input: { tenantId: string; mode: KeyMode; label: string; userId: string | null; pepper: string },
  now: Date
): Promise<ApiKeySummary & { key: string }> {
  const active = await db
    .selectFrom('sagegames_api_keys')
    .select((eb) => eb.fn.countAll<number>().as('n'))
    .where('tenant_id', '=', input.tenantId)
    .where('revoked_at', 'is', null)
    .executeTakeFirst();
  if (Number(active?.n ?? 0) >= MAX_ACTIVE_KEYS) {
    throw new HttpError(409, `An app can have at most ${MAX_ACTIVE_KEYS} active keys. Revoke one first.`, 'too_many_keys');
  }

  const generated = generateApiKey(input.mode);
  await db
    .insertInto('sagegames_api_keys')
    .values({
      id: generated.id,
      tenant_id: input.tenantId,
      mode: input.mode,
      key_hash: hashKeySecret(generated.secret, input.pepper),
      label: input.label,
      created_by: input.userId,
      created_at: now,
    })
    .execute();
  return {
    id: generated.id,
    mode: input.mode,
    label: input.label,
    preview: keyPreview(input.mode, generated.id),
    createdAt: now.toISOString(),
    lastUsedAt: null,
    revokedAt: null,
    key: generated.key,
  };
}

export async function listApiKeys(q: Db, tenantId: string): Promise<ApiKeySummary[]> {
  const rows = await q
    .selectFrom('sagegames_api_keys')
    .select(['id', 'mode', 'label', 'created_at', 'last_used_at', 'revoked_at'])
    .where('tenant_id', '=', tenantId)
    .orderBy('created_at', 'desc')
    .orderBy('id')
    .execute();
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    label: r.label,
    preview: keyPreview(r.mode, r.id),
    createdAt: r.created_at.toISOString(),
    lastUsedAt: iso(r.last_used_at),
    revokedAt: iso(r.revoked_at),
  }));
}

export async function revokeApiKey(q: Db, tenantId: string, keyId: string, now: Date): Promise<void> {
  const result = await q
    .updateTable('sagegames_api_keys')
    .set({ revoked_at: now })
    .where('tenant_id', '=', tenantId)
    .where('id', '=', keyId)
    .where('revoked_at', 'is', null)
    .executeTakeFirst();
  if (changed(result) === 0) throw new HttpError(404, 'Key not found or already revoked', 'key_not_found');
}

/**
 * Webhook URLs must be public https endpoints (http allowed outside production), so the platform
 * cannot be used to probe internal addresses.
 */
export function validateWebhookUrl(raw: string, production: boolean): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, 'Webhook URL is not a valid URL', 'invalid_webhook_url');
  }
  if (url.protocol !== 'https:' && (production || url.protocol !== 'http:')) {
    throw new HttpError(400, 'Webhook URL must use https', 'invalid_webhook_url');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const privateHost =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^0\./.test(host) ||
    host === '::1' ||
    /^f[cd][0-9a-f]{2}:/.test(host) ||
    /^fe80:/.test(host);
  if (production && privateHost) {
    throw new HttpError(400, 'Webhook URL must point to a public host', 'invalid_webhook_url');
  }
  return url.toString();
}

export async function setWebhook(
  db: Db,
  tenantId: string,
  url: string | null,
  now: Date
): Promise<{ webhookUrl: string | null; webhookSecret: string | null }> {
  return db.transaction().execute(async (q) => {
    await q
      .updateTable('sagegames_tenants')
      .set(
        url === null
          ? { webhook_url: null, webhook_secret: null, updated_at: now }
          : { webhook_url: url, webhook_secret: sql<string>`coalesce(${sql.ref('webhook_secret')}, ${newWebhookSecret()})`, updated_at: now }
      )
      .where('id', '=', tenantId)
      .execute();
    const row = await q.selectFrom('sagegames_tenants').select(['webhook_url', 'webhook_secret']).where('id', '=', tenantId).executeTakeFirstOrThrow();
    return { webhookUrl: row.webhook_url, webhookSecret: row.webhook_secret };
  });
}

export async function rotateWebhookSecret(q: Db, tenantId: string, now: Date): Promise<string> {
  const secret = newWebhookSecret();
  const result = await q
    .updateTable('sagegames_tenants')
    .set({ webhook_secret: secret, updated_at: now })
    .where('id', '=', tenantId)
    .where('webhook_url', 'is not', null)
    .executeTakeFirst();
  if (changed(result) === 0) throw new HttpError(409, 'Set a webhook URL first', 'webhook_not_configured');
  return secret;
}

const newWebhookSecret = () => `whsec_${crypto.randomBytes(24).toString('hex')}`;

export async function usage(q: Db, tenantId: string, days: number, now: Date) {
  const since = new Date(now.getTime() - days * 24 * 3600 * 1000);
  const day = utcDay(q, 's.created_at');
  const rows = await q
    .selectFrom('sagegames_game_sessions as s')
    .leftJoin('sagegames_game_results as r', 'r.session_id', 's.id')
    .select((eb) => [
      day.as('day'),
      eb.fn.count<number>('s.id').as('sessions'),
      eb.fn.count<number>('r.id').as('completed'),
      sql<number>`sum(case when ${sql.ref('r.is_valid')} then 1 else 0 end)`.as('verified'),
    ])
    .where('s.tenant_id', '=', tenantId)
    .where('s.created_at', '>=', since)
    .groupBy(day)
    .orderBy(day)
    .execute();
  return rows.map((r) => ({ day: r.day, sessions: Number(r.sessions), completed: Number(r.completed), verified: Number(r.verified ?? 0) }));
}

/**
 * What players played over the last days: per game and per rule set and level, with unique
 * players, how many games were finished, and how many results were rejected (a log that failed
 * the replay) or flagged (verified but kept off boards, for example suspiciously fast play).
 */
export async function usageBreakdown(q: Db, tenantId: string, days: number, now: Date) {
  const since = new Date(now.getTime() - days * 24 * 3600 * 1000);
  const rows = await q
    .selectFrom('sagegames_game_sessions as s')
    .leftJoin('sagegames_game_results as r', 'r.session_id', 's.id')
    .select((eb) => [
      's.game_id as gameId',
      's.variant as variant',
      eb.fn.count<number>('s.id').as('sessions'),
      sql<number>`sum(case when ${sql.ref('s.status')} <> 'created' then 1 else 0 end)`.as('started'),
      eb.fn.count<number>('r.id').as('completed'),
      sql<number>`sum(case when ${sql.ref('r.is_valid')} then 1 else 0 end)`.as('verified'),
      sql<number>`sum(case when ${sql.ref('r.status')} = 'rejected' then 1 else 0 end)`.as('rejected'),
      sql<number>`sum(case when ${sql.ref('r.status')} = 'verified' and not ${sql.ref('r.is_valid')} and not ${sql.ref('r.is_test')} then 1 else 0 end)`.as('flagged'),
      sql<number>`count(distinct ${sql.ref('s.external_user_id')})`.as('players'),
    ])
    .where('s.tenant_id', '=', tenantId)
    .where('s.created_at', '>=', since)
    .groupBy(['s.game_id', 's.variant'])
    .execute();

  const players = async (groupByGame: boolean) =>
    q
      .selectFrom('sagegames_game_sessions as s')
      .select((eb) => [
        ...(groupByGame ? (['s.game_id as gameId'] as const) : []),
        eb.fn.count<number>('s.external_user_id').distinct().as('players'),
      ])
      .where('s.tenant_id', '=', tenantId)
      .where('s.created_at', '>=', since)
      .$if(groupByGame, (b) => b.groupBy('s.game_id'))
      .execute();

  type Counts = { sessions: number; started: number; completed: number; verified: number; rejected: number; flagged: number };
  const counts = (r: Record<string, unknown>): Counts => ({
    sessions: Number(r.sessions ?? 0),
    started: Number(r.started ?? 0),
    completed: Number(r.completed ?? 0),
    verified: Number(r.verified ?? 0),
    rejected: Number(r.rejected ?? 0),
    flagged: Number(r.flagged ?? 0),
  });
  const add = (a: Counts, b: Counts): Counts => ({
    sessions: a.sessions + b.sessions,
    started: a.started + b.started,
    completed: a.completed + b.completed,
    verified: a.verified + b.verified,
    rejected: a.rejected + b.rejected,
    flagged: a.flagged + b.flagged,
  });
  const zero: Counts = { sessions: 0, started: 0, completed: 0, verified: 0, rejected: 0, flagged: 0 };
  // Share of started games that were finished (0..1); null before any game started.
  const rate = (c: Counts) => (c.started ? Math.round((c.completed / c.started) * 1000) / 1000 : null);

  const perGamePlayers = new Map((await players(true)).map((r) => [String((r as { gameId: string }).gameId), Number(r.players)]));
  const byGame = new Map<string, Counts>();
  for (const r of rows) byGame.set(r.gameId, add(byGame.get(r.gameId) ?? zero, counts(r)));
  const totals = [...byGame.values()].reduce(add, zero);
  const totalPlayers = Number((await players(false))[0]?.players ?? 0);

  return {
    totals: { ...totals, players: totalPlayers, completionRate: rate(totals) },
    games: [...byGame.entries()]
      .map(([gameId, c]) => ({ gameId, ...c, players: perGamePlayers.get(gameId) ?? 0, completionRate: rate(c) }))
      .sort((a, b) => b.sessions - a.sessions || a.gameId.localeCompare(b.gameId)),
    variants: rows
      .filter((r) => r.variant !== null)
      .map((r) => ({ gameId: r.gameId, variant: r.variant as string, ...counts(r), players: Number(r.players), completionRate: rate(counts(r)) }))
      .sort((a, b) => b.sessions - a.sessions || a.gameId.localeCompare(b.gameId) || a.variant.localeCompare(b.variant)),
  };
}

/** Set the app's time zone (an IANA name such as Africa/Lagos). */
export async function setTimeZone(q: Db, tenantId: string, timeZone: string, now: Date): Promise<void> {
  await q.updateTable('sagegames_tenants').set({ time_zone: timeZone, updated_at: now }).where('id', '=', tenantId).execute();
}

/** Where {challengeId} goes in an app's challenge link address. */
export const CHALLENGE_ID_PLACEHOLDER = '{challengeId}';

/**
 * The app's own web address for Challenge a friend links, e.g.
 * `https://myapp.ng/play?challenge={challengeId}`. Without {challengeId}, the id is added as a
 * `challenge` query parameter. https only in production (http is fine for local testing).
 */
export function validateChallengeUrl(raw: string, production: boolean): string {
  const value = raw.trim();
  let url: URL;
  try {
    url = new URL(value.split(CHALLENGE_ID_PLACEHOLDER).join('chal_example'));
  } catch {
    throw new HttpError(400, 'Challenge link address is not a valid web address', 'invalid_challenge_url');
  }
  if (url.protocol !== 'https:' && (production || url.protocol !== 'http:')) {
    throw new HttpError(400, 'Challenge link address must start with https://', 'invalid_challenge_url');
  }
  if (url.username || url.password) {
    throw new HttpError(400, 'Challenge link address cannot hold a user name or password', 'invalid_challenge_url');
  }
  return value;
}

/** The app's address for one challenge: {challengeId} filled in, or added as ?challenge=. */
export function challengeAppLink(template: string, challengeId: string): string {
  const id = encodeURIComponent(challengeId);
  if (template.includes(CHALLENGE_ID_PLACEHOLDER)) return template.split(CHALLENGE_ID_PLACEHOLDER).join(id);
  const url = new URL(template);
  url.searchParams.set('challenge', challengeId);
  return url.toString();
}

/** Set or clear (null) the app's challenge link address. */
export async function setChallengeUrl(q: Db, tenantId: string, challengeUrl: string | null, now: Date): Promise<void> {
  await q.updateTable('sagegames_tenants').set({ challenge_url: challengeUrl, updated_at: now }).where('id', '=', tenantId).execute();
}

/** Which optional webhook events the app gets, and when to remind a player whose turn is running out. */
export async function setWebhookOptions(q: Db, tenantId: string, input: { events?: string[]; turnReminderMinutes?: number | null }, now: Date): Promise<void> {
  await q
    .updateTable('sagegames_tenants')
    .set({
      ...(input.events ? { webhook_events: json([...new Set(input.events)]) } : {}),
      ...(input.turnReminderMinutes !== undefined ? { turn_reminder_min: input.turnReminderMinutes } : {}),
      updated_at: now,
    })
    .where('id', '=', tenantId)
    .execute();
}

/** Turn "Show casual scores on leaderboards" on or off. Stored results follow at once, either way. */
export async function setCasualBoards(q: Db, tenantId: string, on: boolean, now: Date): Promise<void> {
  await q.updateTable('sagegames_tenants').set({ casual_boards: on, updated_at: now }).where('id', '=', tenantId).execute();
}

/** The app's challenge link address, if it has set one. */
export async function tenantChallengeUrl(q: Db, tenantId: string): Promise<string | null> {
  const row = await q.selectFrom('sagegames_tenants').select('challenge_url').where('id', '=', tenantId).executeTakeFirst();
  return row?.challenge_url ?? null;
}
