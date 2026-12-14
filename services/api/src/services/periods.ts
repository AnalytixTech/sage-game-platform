/**
 * Leaderboard periods. The rolling ones (daily, weekly, monthly) are the last 24 hours, 7 days and
 * 30 days. The calendar ones (today, this_week, this_month) start at midnight in a time zone (the
 * app's, unless the request names one), so a "today" board resets at midnight where the players are.
 * Weeks start on Monday.
 */
import { LeaderboardPeriod } from '@sagegames/types';

const DAY_MS = 24 * 3600 * 1000;

export const PERIODS = ['all_time', 'daily', 'weekly', 'monthly', 'today', 'this_week', 'this_month'] as const;

/** True for an IANA time zone name this runtime knows (e.g. Africa/Lagos, UTC). */
export function isTimeZone(name: string): boolean {
  if (!name || name.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsIn(timeZone: string, at: number): { y: number; m: number; d: number; h: number; min: number; s: number; weekday: number } {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    });
    formatters.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(new Date(at))) p[part.type] = part.value;
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, s: +p.second, weekday };
}

/** How far the zone's wall clock is ahead of UTC at an instant, in ms. */
function offsetAt(timeZone: string, at: number): number {
  const p = partsIn(timeZone, at);
  const wall = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  return wall - Math.floor(at / 1000) * 1000;
}

/** The UTC instant of midnight at the start of a local calendar day in a zone. */
export function zonedMidnight(timeZone: string, y: number, m: number, d: number): Date {
  const wall = Date.UTC(y, m - 1, d);
  let at = wall - offsetAt(timeZone, wall);
  // A second pass settles days where the offset changes (daylight saving) near midnight.
  at = wall - offsetAt(timeZone, at);
  return new Date(at);
}

/** Where a period starts. Calendar periods use the given zone (UTC if none). */
export function periodStart(period: LeaderboardPeriod | undefined, now: Date, timeZone = 'UTC'): Date {
  switch (period) {
    case 'daily':
      return new Date(now.getTime() - DAY_MS);
    case 'weekly':
      return new Date(now.getTime() - 7 * DAY_MS);
    case 'monthly':
      return new Date(now.getTime() - 30 * DAY_MS);
    case 'today':
    case 'this_week':
    case 'this_month': {
      const p = partsIn(timeZone, now.getTime());
      if (period === 'today') return zonedMidnight(timeZone, p.y, p.m, p.d);
      if (period === 'this_month') return zonedMidnight(timeZone, p.y, p.m, 1);
      // Monday of this week: step back from today's local date (Date.UTC handles month edges).
      const back = (p.weekday + 6) % 7;
      const monday = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
      return zonedMidnight(timeZone, monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate());
    }
    default:
      return new Date(0);
  }
}

/** The local calendar date (YYYY-MM-DD) of an instant in a zone, e.g. for daily challenges and streaks. */
export function localDate(timeZone: string, at: Date): string {
  const p = partsIn(timeZone, at.getTime());
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
