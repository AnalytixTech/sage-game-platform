/** Each player's current name and picture, as the host last gave them. */
import { z } from 'zod';
import { Db, onConflictUpdate } from '../db/db';
import { invalidateTenantBoards } from './leaderboards';
import { HostAuth } from '../http/context';

export interface Profile {
  displayName: string | null;
  avatarUrl: string | null;
}

/** What a host can send. Leaving a field out keeps what is stored; null clears it. */
export interface ProfileInput {
  displayName?: string | null;
  avatarUrl?: string | null;
}

/** A picture other players' devices will load, so it has to be a plain https address (http only outside production). */
export const avatarUrl = (production: boolean) =>
  z
    .string()
    .trim()
    .max(2048)
    .refine((raw) => {
      try {
        const url = new URL(raw);
        return (url.protocol === 'https:' || (!production && url.protocol === 'http:')) && !url.username && !url.password;
      } catch {
        return false;
      }
    }, 'avatarUrl must be an https web address');

export const displayName = z.string().trim().max(64);

/** A player in a match or tournament request. */
export const playerInput = (production: boolean) =>
  z.object({ externalUserId: z.string().trim().min(1).max(128), displayName: displayName.optional(), avatarUrl: avatarUrl(production).nullable().optional() });

type App = Pick<HostAuth, 'tenantId' | 'isTest'>;

/** A cleared name is stored as '', so it isn't mistaken for one that was never given. */
const CLEARED = '';

/** The name to show: the profile's, or the one stored with the row when the profile has none. */
export const shownName = (profileName: string | null | undefined, stored: string | null): string | null =>
  profileName === CLEARED ? null : (profileName ?? stored);

/** Store a name or picture the host sent. An empty name counts as not sent; null clears it. */
export async function saveProfile(q: Db, app: App, externalUserId: string, input: ProfileInput, now: Date): Promise<void> {
  const set: { display_name?: string | null; avatar_url?: string | null } = {};
  if (input.displayName === null) set.display_name = CLEARED;
  else if (input.displayName) set.display_name = input.displayName;
  if (input.avatarUrl !== undefined) set.avatar_url = input.avatarUrl;
  if (Object.keys(set).length === 0) return;
  await onConflictUpdate(
    q,
    q.insertInto('sagegames_player_profiles').values({ tenant_id: app.tenantId, external_user_id: externalUserId, is_test: app.isTest, ...set, updated_at: now }),
    ['tenant_id', 'external_user_id', 'is_test'],
    { ...set, updated_at: now }
  ).execute();
}

/** Save every listed player's name and picture (a match or tournament the host is making). */
export async function saveProfiles(q: Db, app: App, players: ({ externalUserId: string } & ProfileInput)[], now: Date): Promise<void> {
  for (const p of players) await saveProfile(q, app, p.externalUserId, p, now);
}

export async function getProfile(q: Db, app: App, externalUserId: string, storedName: string | null = null): Promise<Profile & { externalUserId: string }> {
  const p = (await profilesOf(q, app, [externalUserId])).get(externalUserId);
  return { externalUserId, displayName: shownName(p?.displayName, storedName), avatarUrl: p?.avatarUrl ?? null };
}

/** The host changed a player's name or picture: boards show it at once. */
export async function updateProfile(q: Db, app: App, externalUserId: string, input: ProfileInput, now: Date) {
  await saveProfile(q, app, externalUserId, input, now);
  invalidateTenantBoards(app.tenantId);
  return getProfile(q, app, externalUserId);
}

/** Players' stored profiles by id. Read names through shownName. */

export async function profilesOf(q: Db, app: App, players: string[]): Promise<Map<string, Profile>> {
  if (players.length === 0) return new Map();
  const rows = await q
    .selectFrom('sagegames_player_profiles')
    .select(['external_user_id', 'display_name', 'avatar_url'])
    .where('tenant_id', '=', app.tenantId)
    .where('is_test', '=', app.isTest)
    .where('external_user_id', 'in', [...new Set(players)])
    .execute();
  return new Map(rows.map((r) => [r.external_user_id, { displayName: r.display_name, avatarUrl: r.avatar_url }]));
}
