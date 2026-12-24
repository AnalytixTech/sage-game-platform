/**
 * The tournament bracket, worked out from a TournamentView (GET /v2/sessions/:id/tournament on the
 * player's seat, or GET /v2/tournaments/:id on your backend): every round of a knockout with the
 * rounds still to come filled in as far as they're known, and a league's table and games.
 * Pure functions, so the web and React Native screens draw the same thing.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TournamentView, TurnMatchView } from '@sagegames/types';
import { playerName } from './board';
import { fmt, SageLabels } from './labels';
import { useSage } from './provider';
import { useInterval } from './hooks';

export type TournamentGame = TournamentView['games'][number];
export type TournamentPlayer = TournamentView['players'][number];

/** One side of a game on the bracket. */
export interface BracketSide {
  /** The player's externalUserId; null while it isn't known yet, or for a bye. */
  id: string | null;
  /** Display name, "Bye" or "To be decided". */
  name: string;
  seed: number | null;
  /** 'won' and 'lost' once the game is over; 'tbd' for a place a game still to finish will fill. */
  result: 'won' | 'lost' | 'draw' | 'playing' | 'waiting' | 'bye' | 'tbd';
  you: boolean;
}

export type BracketGameStatus = TournamentGame['status'] | 'upcoming';

export interface BracketGame {
  key: string;
  round: number;
  slot: number;
  status: BracketGameStatus;
  sides: [BracketSide, BracketSide];
  matchId: string | null;
  dueAt: string | null;
  /** You're one of the two players. */
  yours: boolean;
  /** The game as the API sent it; null for a game of a round not drawn yet. */
  game: TournamentGame | null;
}

export interface BracketRound {
  round: number;
  name: string;
  /** The round being played now. */
  current: boolean;
  games: BracketGame[];
}

/** Knockout rounds in all: known from the players before the start too. */
export function knockoutRoundCount(view: TournamentView): number {
  if (view.totalRounds) return view.totalRounds;
  return Math.max(1, Math.ceil(Math.log2(Math.max(2, view.players.length))));
}

/** "Final", "Semi-finals", "Quarter-finals", else "Round 2". */
export function roundName(labels: SageLabels, round: number, total: number, format: TournamentView['format'] = 'knockout'): string {
  if (format === 'knockout') {
    const fromEnd = total - round;
    if (fromEnd === 0) return labels.tournamentFinal;
    if (fromEnd === 1) return labels.tournamentSemiFinals;
    if (fromEnd === 2) return labels.tournamentQuarterFinals;
  }
  return fmt(labels, labels.tournamentRound, { n: round });
}

function playerIndex(view: TournamentView) {
  return new Map(view.players.map((p) => [p.externalUserId, p]));
}

/** A player's name: their display name, else "Player". */
export function tournamentPlayerName(view: TournamentView, id: string | null, labels: SageLabels, you?: string | null): string {
  if (!id) return labels.tournamentTbd;
  if (you && id === you) return labels.you;
  const p = view.players.find((x) => x.externalUserId === id);
  return playerName(labels, p);
}

function sideOf(
  view: TournamentView,
  players: Map<string, TournamentPlayer>,
  labels: SageLabels,
  id: string | null,
  status: BracketGameStatus,
  winner: string | null,
  you: string | null | undefined,
  missing: 'bye' | 'tbd'
): BracketSide {
  if (!id) return { id: null, name: missing === 'bye' ? labels.tournamentBye : labels.tournamentTbd, seed: null, result: missing, you: false };
  const result: BracketSide['result'] =
    status === 'playing'
      ? 'playing'
      : status === 'finished' || status === 'forfeit'
        ? winner === null
          ? 'draw'
          : winner === id
            ? 'won'
            : 'lost'
        : status === 'bye'
          ? 'won'
          : 'waiting';
  const p = players.get(id);
  return { id, name: p?.displayName?.trim() || id, seed: p?.seed ?? null, result, you: !!you && id === you };
}

/** Who goes through from a game, when that's known. */
function through(g: TournamentGame | undefined): string | null {
  if (!g) return null;
  if (g.status === 'bye' || g.status === 'finished' || g.status === 'forfeit') return g.winner;
  return null;
}

/**
 * Every round of a knockout, first round to final. Rounds not drawn yet are filled in from the
 * games before them: a place shows its player as soon as the game that feeds it is over.
 */
export function knockoutBracket(view: TournamentView, labels: SageLabels, you?: string | null): BracketRound[] {
  const total = knockoutRoundCount(view);
  const players = playerIndex(view);
  const rounds: BracketRound[] = [];
  let previous: (string | null)[] | null = null;
  for (let round = 1; round <= total; round++) {
    const count = 2 ** (total - round);
    const drawn = new Map(view.games.filter((g) => g.round === round).map((g) => [g.slot, g]));
    const games: BracketGame[] = [];
    const winners: (string | null)[] = [];
    for (let slot = 0; slot < count; slot++) {
      const g = drawn.get(slot);
      if (g) {
        const sides: [BracketSide, BracketSide] = [
          sideOf(view, players, labels, g.players[0], g.status, g.winner, you, 'bye'),
          sideOf(view, players, labels, g.players[1], g.status, g.winner, you, 'bye'),
        ];
        games.push({ key: `${round}-${slot}`, round, slot, status: g.status, sides, matchId: g.matchId, dueAt: g.dueAt, yours: sides.some((s) => s.you), game: g });
        winners.push(through(g));
        continue;
      }
      // Not drawn yet: the winners of the two games before it, as far as they're known. Before
      // the start there's no draw at all, so every place is still to be decided.
      const a = previous?.[slot * 2] ?? null;
      const b = previous?.[slot * 2 + 1] ?? null;
      const sides: [BracketSide, BracketSide] = [
        sideOf(view, players, labels, a, 'upcoming', null, you, 'tbd'),
        sideOf(view, players, labels, b, 'upcoming', null, you, 'tbd'),
      ];
      games.push({ key: `${round}-${slot}`, round, slot, status: 'upcoming', sides, matchId: null, dueAt: null, yours: sides.some((s) => s.you), game: null });
      winners.push(null);
    }
    rounds.push({ round, name: roundName(labels, round, total), current: view.status === 'running' && view.currentRound === round, games });
    previous = winners;
  }
  return rounds;
}

/** A league's games, round by round (only the rounds drawn so far). */
export function leagueRounds(view: TournamentView, labels: SageLabels, you?: string | null): BracketRound[] {
  const players = playerIndex(view);
  const byRound = new Map<number, TournamentGame[]>();
  for (const g of view.games) byRound.set(g.round, [...(byRound.get(g.round) ?? []), g]);
  return [...byRound.keys()]
    .sort((a, b) => a - b)
    .map((round) => ({
      round,
      name: roundName(labels, round, view.totalRounds ?? round, 'league'),
      current: view.status === 'running' && view.currentRound === round,
      games: byRound
        .get(round)!
        .sort((a, b) => a.slot - b.slot)
        .map((g) => {
          const sides: [BracketSide, BracketSide] = [
            sideOf(view, players, labels, g.players[0], g.status, g.winner, you, 'bye'),
            sideOf(view, players, labels, g.players[1], g.status, g.winner, you, 'bye'),
          ];
          return { key: `${round}-${g.slot}`, round, slot: g.slot, status: g.status, sides, matchId: g.matchId, dueAt: g.dueAt, yours: sides.some((s) => s.you), game: g };
        }),
    }));
}

/** Your game being played now, if you have one. */
export function yourLiveGame(view: TournamentView, you: string | null | undefined): TournamentGame | null {
  if (!you || view.status !== 'running') return null;
  return view.games.find((g) => g.status === 'playing' && g.players.includes(you)) ?? null;
}

/** A short time: "2d 4h", "5h 20m", "12m". */
export function shortDuration(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

/** The line under the title: where the tournament stands. */
export function tournamentStatusLine(view: TournamentView, labels: SageLabels, you?: string | null, now = Date.now()): string {
  switch (view.status) {
    case 'open': {
      if (view.startsAt) {
        let time = view.startsAt;
        try {
          time = new Intl.DateTimeFormat(labels.locale || 'en', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(view.startsAt));
        } catch {
          // Keep the ISO time.
        }
        return fmt(labels, labels.tournamentStartsAt, { time });
      }
      return labels.tournamentOpen;
    }
    case 'running': {
      const total = view.totalRounds;
      const name = view.format === 'knockout' ? roundName(labels, view.currentRound, total ?? view.currentRound) : null;
      const of = total ? fmt(labels, labels.tournamentRoundOf, { n: view.currentRound, total }) : fmt(labels, labels.tournamentRound, { n: view.currentRound });
      const due = view.games.filter((g) => g.round === view.currentRound && g.status === 'playing' && g.dueAt).map((g) => Date.parse(g.dueAt!));
      const left = due.length ? ` · ${fmt(labels, labels.tournamentTimeLeft, { time: shortDuration(Math.max(...due) - now) })}` : '';
      return `${name && name !== fmt(labels, labels.tournamentRound, { n: view.currentRound }) ? `${name} · ` : ''}${of}${left}`;
    }
    case 'finished':
      if (!view.winner) return labels.tournamentFinished;
      return you && view.winner === you ? labels.tournamentYouWon : fmt(labels, labels.tournamentWinner, { name: tournamentPlayerName(view, view.winner, labels) });
    default:
      return labels.tournamentCancelled;
  }
}

/** A player's tournament seat: the token from POST /v2/tournaments/:id/seats (or any of their tournament games). */
export interface TournamentSeat {
  playerId: string;
  playerToken: string;
}

export interface UseTournamentOptions {
  /** Read it as a player: their seat in any game of the tournament… */
  seat?: TournamentSeat | null;
  /** …or hand it over yourself (from GET /v2/tournaments/:id on your backend). */
  tournament?: TournamentView | null;
  /** Fetch a fresh copy (your backend), for refreshing a `tournament` you passed in. */
  load?: () => Promise<TournamentView>;
  /** The player looking, by externalUserId. With a seat it's worked out from the seat. */
  you?: string | null;
  /** Look again this often while the tournament is open or running (ms, default 30 s; 0 for never). */
  refreshMs?: number;
}

/** A tournament for the bracket screen, kept fresh while it's being played. */
export function useTournament(options: UseTournamentOptions) {
  const { client } = useSage();
  const [view, setView] = useState<TournamentView | null>(options.tournament ?? null);
  const [you, setYou] = useState<string | null>(options.you ?? null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(!options.tournament);
  const opts = useRef(options);
  opts.current = options;
  const seatKey = options.seat ? `${options.seat.playerId}:${options.seat.playerToken}` : null;

  useEffect(() => {
    if (options.tournament) setView(options.tournament);
  }, [options.tournament]);
  useEffect(() => {
    if (options.you !== undefined) setYou(options.you);
  }, [options.you]);

  const refresh = useCallback(async () => {
    const o = opts.current;
    try {
      setLoading(true);
      if (o.seat) {
        const session = client.forSession(o.seat.playerToken);
        const [t, turn] = await Promise.all([
          session.tournament(o.seat.playerId),
          o.you === undefined ? session.turn(o.seat.playerId).catch(() => null as TurnMatchView | null) : Promise.resolve(null),
        ]);
        setView(t);
        if (turn && turn.seat !== null) setYou(turn.players[turn.seat].externalUserId);
      } else if (o.load) {
        setView(await o.load());
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    if (seatKey || (!opts.current.tournament && opts.current.load)) void refresh();
  }, [seatKey, refresh]);

  const live = !!view && (view.status === 'open' || view.status === 'running') && (!!options.seat || !!options.load);
  const every = options.refreshMs ?? 30_000;
  useInterval(() => void refresh(), every || 30_000, live && every > 0);
  // Tick each minute so "time left" stays right between refreshes.
  const [, setTick] = useState(0);
  useInterval(() => setTick((n) => n + 1), 60_000, view?.status === 'running');

  return { tournament: view, you, error, loading, refresh };
}

/** Sizes the bracket screens share: a game card, the room each first-round game gets, the gap the lines cross. */
export const BRACKET_LAYOUT = { cardWidth: 188, rowHeight: 30, cellHeight: 96, gap: 32 } as const;

/** Where a column of the bracket starts, so the screen can scroll to the round being played. */
export function bracketColumnX(roundIndex: number): number {
  return roundIndex * (BRACKET_LAYOUT.cardWidth + BRACKET_LAYOUT.gap);
}
