/**
 * Webhooks about a match itself (Play a friend turns, rematches, and matches that end without a
 * result). Apps turn each of these on; see OPTIONAL_EVENTS.
 */
import { Db, forUpdate } from '../db/db';
import { AppContext } from '../http/context';
import { enqueueWebhook } from '../webhooks/outbox';
import { profilesOf, shownName } from './profiles';

/** What these events need from a match row. */
export interface EventMatch {
  id: string;
  tenant_id: string;
  game_id: string;
  is_test: boolean;
  context_id: string | null;
  kind?: 'race' | 'turns';
  rematch_of?: string | null;
  tournament_id?: string | null;
}

export type AbortReason = 'server_restart' | 'rules_changed' | 'tournament_cancelled';

async function matchData(q: Db, match: EventMatch) {
  const rows = await q
    .selectFrom('sagegames_match_players')
    .select(['external_user_id', 'display_name', 'status'])
    .where('match_id', '=', match.id)
    .orderBy('joined_at')
    .orderBy('external_user_id')
    .execute();
  const profiles = await profilesOf(q, { tenantId: match.tenant_id, isTest: match.is_test }, rows.map((r) => r.external_user_id));
  return {
    matchId: match.id,
    kind: match.kind ?? 'race',
    gameId: match.game_id,
    contextId: match.context_id,
    tournamentId: match.tournament_id ?? null,
    rematchOf: match.rematch_of ?? null,
    players: rows.map((r) => ({
      externalUserId: r.external_user_id,
      displayName: shownName(profiles.get(r.external_user_id)?.displayName, r.display_name),
      status: r.status,
    })),
  };
}

/**
 * A rematch was made, so the host has not seen this match before. `requestedBy` is the player who
 * asked for it, or null when a tournament plays a drawn knockout game again.
 */
export async function matchCreated(q: Db, match: EventMatch, extra: { requestedBy: string | null; turnTimeoutSec: number | null }, now: Date): Promise<void> {
  if (match.is_test) return;
  const { players, ...data } = await matchData(q, match);
  const seats = players.map(({ status: _status, ...p }, seat) => ({ ...p, seat }));
  await enqueueWebhook(q, match.tenant_id, 'match.created', { ...data, players: seats, ...extra, createdAt: now.toISOString() }, now);
}

/** It became someone's turn, or their time is running out (`reminder`). */
export async function matchTurn(q: Db, match: EventMatch, turn: { seat: number; seq: number; deadline: Date | null; reminder?: boolean }, now: Date): Promise<void> {
  if (match.is_test) return;
  const { players, rematchOf: _rematchOf, ...data } = await matchData(q, match);
  const person = (i: number) => ({ externalUserId: players[i].externalUserId, displayName: players[i].displayName });
  await enqueueWebhook(
    q,
    match.tenant_id,
    'match.turn',
    {
      ...data,
      turn: { ...person(turn.seat), seat: turn.seat },
      opponent: person(1 - turn.seat),
      seq: turn.seq,
      deadline: turn.deadline?.toISOString() ?? null,
      reminder: !!turn.reminder,
    },
    now
  );
}

export async function matchAborted(q: Db, match: EventMatch, reason: AbortReason, now: Date): Promise<void> {
  if (match.is_test) return;
  await enqueueWebhook(q, match.tenant_id, 'match.aborted', { ...(await matchData(q, match)), reason, abortedAt: now.toISOString() }, now);
}

/** Close a lobby that ran out before enough players were ready. False if it had already moved on. */
export async function cancelLobby(db: Db, matchId: string, now: Date): Promise<boolean> {
  return db.transaction().execute(async (q) => {
    const match = await forUpdate(q, q.selectFrom('sagegames_matches').selectAll().where('id', '=', matchId)).executeTakeFirst();
    if (!match || match.status !== 'lobby') return false;
    await q.updateTable('sagegames_matches').set({ status: 'cancelled', finished_at: now }).where('id', '=', matchId).execute();
    if (!match.is_test) {
      await enqueueWebhook(q, match.tenant_id, 'match.cancelled', { ...(await matchData(q, match)), reason: 'lobby_expired', cancelledAt: now.toISOString() }, now);
    }
    return true;
  });
}

/** A room closes its own lobby on time. This long after, nobody is holding it, so the clock does. */
const LOBBY_MARGIN_MS = 60_000;

/** Close lobbies nobody opened, or whose server restarted. */
export async function cancelExpiredLobbies(ctx: AppContext, now: Date): Promise<number> {
  const rows = await ctx.db
    .selectFrom('sagegames_matches')
    .select('id')
    .where('status', '=', 'lobby')
    .where('lobby_expires_at', '<=', new Date(now.getTime() - LOBBY_MARGIN_MS))
    .orderBy('lobby_expires_at')
    .limit(200)
    .execute();
  let closed = 0;
  for (const { id } of rows) if (await cancelLobby(ctx.db, id, now)) closed++;
  return closed;
}

/** Every so often: close lobbies nobody is holding and send turn reminders. Safe on every instance. */
export function startMatchClock(ctx: AppContext, remind: (ctx: AppContext, now: Date) => Promise<unknown>, everyMs = 30_000): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    for (const job of [cancelExpiredLobbies, remind]) {
      await job(ctx, ctx.now()).catch((err) => ctx.logger.error('match clock failed', { component: 'matches', err }));
    }
    running = false;
  };
  const timer = setInterval(tick, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
