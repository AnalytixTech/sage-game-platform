/**
 * Portal teams: an app's owner or an admin invites a teammate by email as an admin. The invitee
 * signs in (or signs up) with that email and accepts. Admins manage everything except deleting the
 * app and removing other people, which only the owner can do.
 */
import crypto from 'crypto';
import { randomId, sha256Hex } from '../auth/keys';
import { Db } from '../db/db';
import { teamInvite } from '../email/templates';
import { AppContext } from '../http/context';
import { HttpError } from '../http/errors';

export const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;
export const MAX_TEAM_SIZE = 20;

export interface TeamMember {
  userId: string;
  email: string;
  role: 'owner' | 'admin';
  joinedAt: string;
}

export interface PendingInvite {
  id: string;
  email: string;
  role: 'admin';
  invitedBy: string | null;
  expiresAt: string;
  createdAt: string;
}

export async function listTeam(q: Db, tenantId: string, now: Date): Promise<{ members: TeamMember[]; invites: PendingInvite[] }> {
  const members = await q
    .selectFrom('sagegames_tenant_members as m')
    .innerJoin('sagegames_users as u', 'u.id', 'm.user_id')
    .select(['m.user_id', 'u.email', 'm.role', 'm.created_at'])
    .where('m.tenant_id', '=', tenantId)
    .orderBy('m.created_at')
    .execute();
  const invites = await q
    .selectFrom('sagegames_tenant_invites as i')
    .leftJoin('sagegames_users as u', 'u.id', 'i.invited_by')
    .select(['i.id', 'i.email', 'i.role', 'u.email as inviter', 'i.expires_at', 'i.created_at'])
    .where('i.tenant_id', '=', tenantId)
    .where('i.accepted_at', 'is', null)
    .where('i.revoked_at', 'is', null)
    .where('i.expires_at', '>', now)
    .orderBy('i.created_at')
    .execute();
  return {
    members: members.map((m) => ({ userId: m.user_id, email: m.email, role: m.role, joinedAt: m.created_at.toISOString() })),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      invitedBy: i.inviter ?? null,
      expiresAt: i.expires_at.toISOString(),
      createdAt: i.created_at.toISOString(),
    })),
  };
}

/** Invite someone as an admin and email them a link. Re-inviting the same email replaces the old link. */
export async function inviteMember(ctx: AppContext, tenantId: string, invitedBy: { id: string; email: string }, rawEmail: string): Promise<PendingInvite> {
  const email = rawEmail.trim().toLowerCase();
  const now = ctx.now();
  const team = await listTeam(ctx.db, tenantId, now);
  if (team.members.some((m) => m.email === email)) throw new HttpError(409, `${email} is already on this app's team`, 'already_member');
  const others = team.invites.filter((i) => i.email !== email);
  if (team.members.length + others.length >= MAX_TEAM_SIZE) {
    throw new HttpError(409, `An app can have at most ${MAX_TEAM_SIZE} people, counting pending invites`, 'team_full');
  }
  const app = await ctx.db.selectFrom('sagegames_tenants').select('name').where('id', '=', tenantId).executeTakeFirstOrThrow();
  const token = `inv_${crypto.randomBytes(32).toString('hex')}`;
  const hash = sha256Hex(token);
  const id = randomId('inv');
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

  await ctx.db.transaction().execute(async (q) => {
    await q
      .updateTable('sagegames_tenant_invites')
      .set({ revoked_at: now })
      .where('tenant_id', '=', tenantId)
      .where('email', '=', email)
      .where('accepted_at', 'is', null)
      .where('revoked_at', 'is', null)
      .execute();
    await q
      .insertInto('sagegames_tenant_invites')
      .values({ id, tenant_id: tenantId, email, role: 'admin', token_hash: hash, invited_by: invitedBy.id, expires_at: expiresAt, created_at: now })
      .execute();
  });

  const url = `${ctx.config.publicBaseUrl}/portal/invite?token=${encodeURIComponent(token)}`;
  await ctx.mailer.send({ to: email, ...teamInvite(email, app.name, invitedBy.email, url) });
  return { id, email, role: 'admin', invitedBy: invitedBy.email, expiresAt: expiresAt.toISOString(), createdAt: now.toISOString() };
}

export async function revokeInvite(q: Db, tenantId: string, inviteId: string, now: Date): Promise<void> {
  const res = await q
    .updateTable('sagegames_tenant_invites')
    .set({ revoked_at: now })
    .where('id', '=', inviteId)
    .where('tenant_id', '=', tenantId)
    .where('accepted_at', 'is', null)
    .where('revoked_at', 'is', null)
    .executeTakeFirst();
  if (Number(res.numUpdatedRows) === 0) throw new HttpError(404, 'Invite not found', 'invite_not_found');
}

/** Accept an invite as the signed-in user, whose email must match the invite. Returns the app id. */
export async function acceptInvite(ctx: AppContext, user: { id: string; email: string }, token: string): Promise<string> {
  const now = ctx.now();
  return ctx.db.transaction().execute(async (q) => {
    const invite = await q.selectFrom('sagegames_tenant_invites').selectAll().where('token_hash', '=', sha256Hex(token)).executeTakeFirst();
    if (!invite || invite.revoked_at || invite.accepted_at || invite.expires_at.getTime() <= now.getTime()) {
      throw new HttpError(404, 'This invite has expired or was withdrawn. Ask for a new one.', 'invite_not_found');
    }
    if (invite.email !== user.email.toLowerCase()) {
      throw new HttpError(403, `This invite is for ${invite.email}. Sign in with that email to accept it.`, 'invite_wrong_account');
    }
    const existing = await q
      .selectFrom('sagegames_tenant_members')
      .select('role')
      .where('tenant_id', '=', invite.tenant_id)
      .where('user_id', '=', user.id)
      .executeTakeFirst();
    if (!existing) {
      await q.insertInto('sagegames_tenant_members').values({ tenant_id: invite.tenant_id, user_id: user.id, role: invite.role, created_at: now }).execute();
    }
    await q.updateTable('sagegames_tenant_invites').set({ accepted_at: now }).where('id', '=', invite.id).execute();
    return invite.tenant_id;
  });
}

/** Remove someone from an app. The owner can remove anyone but themselves; an admin can only leave. */
export async function removeMember(q: Db, tenantId: string, actor: { id: string; role: 'owner' | 'admin' }, userId: string): Promise<void> {
  const target = await q
    .selectFrom('sagegames_tenant_members')
    .select('role')
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!target) throw new HttpError(404, 'Not a member of this app', 'member_not_found');
  if (target.role === 'owner') throw new HttpError(409, "The app's owner can't be removed", 'owner_cannot_leave');
  if (actor.role !== 'owner' && actor.id !== userId) throw new HttpError(403, 'Only the owner can remove other people', 'forbidden');
  await q.deleteFrom('sagegames_tenant_members').where('tenant_id', '=', tenantId).where('user_id', '=', userId).execute();
}
