/**
 * Streaks, XP levels and badges. Updated inside the transaction that stores a result, so a
 * player's progress always matches the results the server accepted.
 */
import { Db } from '../db/db';
import { SessionRow } from '../http/auth';
import { rulesFor } from '../catalog';
import { appTimeZone } from './leaderboards';
import { localDate } from './periods';

/** XP for each counted game, a win and a new personal best. */
export const XP_PER_GAME = 10;
export const XP_FOR_WIN = 5;
export const XP_FOR_BEST = 5;

/** Level 1 at 0 XP, 2 at 50, 3 at 200, 4 at 450… */
export function levelFor(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
}
/** XP needed to reach a level. */
export function xpForLevel(level: number): number {
  return 50 * (level - 1) ** 2;
}

export interface EarnedAchievement {
  id: string;
  name: string;
  description: string;
  /** Null for platform badges (streaks, first game…). */
  gameId: string | null;
}

export interface ProgressGain {
  /** Days in a row with at least one counted game, in the app's time zone. */
  streak: number;
  bestStreak: number;
  xp: number;
  xpGained: number;
  level: number;
  /** True when this game went up a level. */
  levelUp: boolean;
  /** XP still needed for the next level. */
  xpToNextLevel: number;
  /** A new highest score in this game for this player. */
  personalBest: boolean;
  /** Badges this game earned for the first time. */
  achievements: EarnedAchievement[];
}

export interface PlayerProgress {
  externalUserId: string;
  streak: number;
  bestStreak: number;
  lastPlayDay: string | null;
  xp: number;
  level: number;
  xpToNextLevel: number;
  achievements: Array<EarnedAchievement & { earnedAt: string; sessionId: string | null }>;
}

/** Badges every game can earn. */
export const PLATFORM_ACHIEVEMENTS: ReadonlyArray<{ id: string; name: string; description: string }> = [
  { id: 'first_game', name: 'First game', description: 'Finish your first game' },
  { id: 'streak_3', name: 'On a roll', description: 'Play 3 days in a row' },
  { id: 'streak_7', name: 'Week strong', description: 'Play 7 days in a row' },
  { id: 'streak_30', name: 'Month strong', description: 'Play 30 days in a row' },
  { id: 'friend_win', name: 'Friendly rival', description: 'Win a game against a friend' },
  { id: 'daily_done', name: 'Daily player', description: 'Finish a daily challenge' },
  { id: 'challenge_beaten', name: 'Score beaten', description: "Beat a friend's challenge score" },
];
const PLATFORM = new Map(PLATFORM_ACHIEVEMENTS.map((a) => [a.id, a]));

function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Practice games (unranked by the player's choice) earn nothing, and test keys earn nothing. Solo games with hidden
 * information are unranked by the game's own rules and challenge games are ranked on their own board, so both still count.
 */
export function isPractice(s: Pick<SessionRow, 'ranked' | 'practice' | 'challenge_id' | 'mode' | 'game_id'>): boolean {
  if (s.practice) return true;
  // Sessions made before practice was stored: clear for every game that is normally ranked.
  if (s.ranked || s.challenge_id || s.mode === 'match') return false;
  return rulesFor(s.game_id)?.soloRanked !== false;
}

export function countsForProgress(s: SessionRow): boolean {
  return !s.is_test && !isPractice(s);
}

/** Look up a badge's display text (game badges come from the game's rules). */
export function describeAchievement(id: string, gameId: string | null): EarnedAchievement {
  const platform = PLATFORM.get(id);
  if (platform) return { ...platform, gameId: null };
  const game = gameId ? rulesFor(gameId)?.achievements?.find((a) => a.id === id) : undefined;
  return { id, name: game?.name ?? id, description: game?.description ?? '', gameId };
}

/**
 * Update the player's streak, XP and badges for one accepted result. Call before the
 * player_stats upsert so a personal best compares against earlier games only.
 *
 * A late result (its play time couldn't be checked) counts for the day the server saw the game
 * start, and earns nothing for how good the score was: no personal best, no game badges.
 */
export async function applyProgress(
  q: Db,
  s: SessionRow,
  score: number,
  result: unknown,
  now: Date,
  late = false
): Promise<ProgressGain> {
  const tz = await appTimeZone(q, s.tenant_id);
  const today = localDate(tz, late && s.started_at ? new Date(s.started_at) : now);
  const key = { tenant_id: s.tenant_id, external_user_id: s.external_user_id };

  const before = await q
    .selectFrom('sagegames_player_progress')
    .selectAll()
    .where('tenant_id', '=', s.tenant_id)
    .where('external_user_id', '=', s.external_user_id)
    .executeTakeFirst();
  const stats = await q
    .selectFrom('sagegames_player_stats')
    .select(['highest_score', 'games_completed'])
    .where('tenant_id', '=', s.tenant_id)
    .where('external_user_id', '=', s.external_user_id)
    .where('game_id', '=', s.game_id)
    .executeTakeFirst();

  const last = before?.last_play_day ?? null;
  const oldStreak = Number(before?.current_streak ?? 0);
  // A late game from before the last counted day changes nothing: that streak has moved on.
  const counted = last !== null && last >= today;
  const streak = counted ? Math.max(1, oldStreak) : last === dayBefore(today) ? oldStreak + 1 : 1;
  const lastPlayDay = counted ? last : today;
  const bestStreak = Math.max(Number(before?.best_streak ?? 0), streak);

  const r = (result ?? {}) as Record<string, unknown>;
  const won = r.outcome === 'win' || r.won === true;
  const personalBest = !late && !!stats && Number(stats.games_completed) > 0 && score > Number(stats.highest_score);
  const xpGained = XP_PER_GAME + (won ? XP_FOR_WIN : 0) + (personalBest ? XP_FOR_BEST : 0);
  const oldXp = Number(before?.xp ?? 0);
  const xp = oldXp + xpGained;

  if (before) {
    await q
      .updateTable('sagegames_player_progress')
      .set({ current_streak: streak, best_streak: bestStreak, last_play_day: lastPlayDay, xp, updated_at: now })
      .where('tenant_id', '=', s.tenant_id)
      .where('external_user_id', '=', s.external_user_id)
      .execute();
  } else {
    await q
      .insertInto('sagegames_player_progress')
      .values({ ...key, current_streak: streak, best_streak: bestStreak, last_play_day: today, xp, updated_at: now })
      .execute();
  }

  // Candidate badges, then keep the ones this player doesn't have yet.
  const candidates: Array<{ id: string; gameId: string | null }> = [];
  const add = (id: string, gameId: string | null = null) => candidates.push({ id, gameId });
  if (!before) add('first_game');
  if (streak >= 3) add('streak_3');
  if (streak >= 7) add('streak_7');
  if (streak >= 30) add('streak_30');
  if (won && typeof r.vs === 'string') add('friend_win');
  if (s.challenge_id) {
    const c = await q
      .selectFrom('sagegames_challenges')
      .select(['kind', 'target_score', 'created_by'])
      .where('id', '=', s.challenge_id)
      .executeTakeFirst();
    if (c?.kind === 'daily') add('daily_done');
    if (!late && c?.kind === 'friend' && c.target_score !== null && score > c.target_score && c.created_by !== s.external_user_id) {
      add('challenge_beaten');
    }
  }
  for (const a of late ? [] : (rulesFor(s.game_id)?.achievements ?? [])) {
    let earned = false;
    try {
      earned = a.earned(result as never, score);
    } catch {
      earned = false;
    }
    if (earned) add(a.id, s.game_id);
  }

  let fresh: EarnedAchievement[] = [];
  if (candidates.length) {
    const have = await q
      .selectFrom('sagegames_player_achievements')
      .select('achievement_id')
      .where('tenant_id', '=', s.tenant_id)
      .where('external_user_id', '=', s.external_user_id)
      .where('achievement_id', 'in', candidates.map((c) => c.id))
      .execute();
    const owned = new Set(have.map((h) => h.achievement_id));
    const newOnes = candidates.filter((c, i) => !owned.has(c.id) && candidates.findIndex((d) => d.id === c.id) === i);
    if (newOnes.length) {
      await q
        .insertInto('sagegames_player_achievements')
        .values(newOnes.map((c) => ({ ...key, achievement_id: c.id, game_id: c.gameId, session_id: s.id, earned_at: now })))
        .execute();
    }
    fresh = newOnes.map((c) => describeAchievement(c.id, c.gameId));
  }

  const level = levelFor(xp);
  return {
    streak,
    bestStreak,
    xp,
    xpGained,
    level,
    levelUp: level > levelFor(oldXp),
    xpToNextLevel: xpForLevel(level + 1) - xp,
    personalBest,
    achievements: fresh,
  };
}

/**
 * A player's progress as it stands. The streak reads 0 once a whole day has gone by with no
 * counted game, though the stored row only changes on the next game.
 */
export async function playerProgress(q: Db, tenantId: string, externalUserId: string, now: Date): Promise<PlayerProgress> {
  const row = await q
    .selectFrom('sagegames_player_progress')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('external_user_id', '=', externalUserId)
    .executeTakeFirst();
  const badges = await q
    .selectFrom('sagegames_player_achievements')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('external_user_id', '=', externalUserId)
    .orderBy('earned_at', 'asc')
    .orderBy('achievement_id', 'asc')
    .execute();
  const today = localDate(await appTimeZone(q, tenantId), now);
  const last = row?.last_play_day ?? null;
  const alive = last === today || (last !== null && last === dayBefore(today));
  const xp = Number(row?.xp ?? 0);
  const level = levelFor(xp);
  return {
    externalUserId,
    streak: alive ? Number(row?.current_streak ?? 0) : 0,
    bestStreak: Number(row?.best_streak ?? 0),
    lastPlayDay: last,
    xp,
    level,
    xpToNextLevel: xpForLevel(level + 1) - xp,
    achievements: badges.map((b) => ({
      ...describeAchievement(b.achievement_id, b.game_id),
      earnedAt: new Date(b.earned_at).toISOString(),
      sessionId: b.session_id,
    })),
  };
}
