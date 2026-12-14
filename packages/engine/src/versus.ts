import { AnyGameRules, RulesAction, Seat } from '@sagegames/types';

/**
 * Play a friend: the shared position (oriented to seat 0), whose turn it is and how it ended.
 * The server rebuilds it from the stored moves; clients only ever see `versusView`.
 */
export interface VersusMatch<S = unknown> {
  s: S;
  turn: Seat;
  /** Moves applied so far, both seats. */
  plies: number;
  /** Null while the game goes on. */
  winner: Seat | 'draw' | null;
  /** Set when the game ended without being played out. */
  ending?: 'resigned' | 'timeout';
}

export interface VersusMove {
  seat: Seat;
  action: [type: string, payload?: unknown];
}

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export function supportsVersus(rules: AnyGameRules): boolean {
  return !!rules.versus;
}

function needVersus(rules: AnyGameRules) {
  if (!rules.versus) throw new Error(`${rules.gameId} has no two-person mode`);
  return rules.versus;
}

/** The seat's own view of a position oriented to seat 0. */
function orient(rules: AnyGameRules, s: unknown, seat: Seat) {
  return seat === 0 ? s : needVersus(rules).flip(s);
}

export function versusInit(rules: AnyGameRules, seed: string, config: unknown): VersusMatch {
  needVersus(rules);
  return { s: rules.init(seed, config), turn: 0, plies: 0, winner: null };
}

/** Apply one seat's move. Null when it isn't that seat's turn, the game is over or the move is illegal. */
export function versusMove(rules: AnyGameRules, match: VersusMatch, move: VersusMove): VersusMatch | null {
  const versus = needVersus(rules);
  if (match.winner !== null || move.seat !== match.turn) return null;
  const action = rules.parseAction(move.action[0], move.action[1]) as RulesAction | null;
  if (!action) return null;
  const played = versus.ply(orient(rules, match.s, move.seat), action);
  if (!played) return null;
  const s = orient(rules, played.state, move.seat);
  const outcome = versus.outcome(s);
  const winner: VersusMatch['winner'] = outcome === null ? null : outcome === 'draw' ? 'draw' : outcome === 'win' ? 0 : 1;
  return { s, turn: winner === null && played.turnOver ? other(move.seat) : move.seat, plies: match.plies + 1, winner };
}

/** Rebuild a game from its stored moves. Throws if a stored move no longer applies. */
export function versusReplay(rules: AnyGameRules, seed: string, config: unknown, moves: readonly VersusMove[]): VersusMatch {
  let match = versusInit(rules, seed, config);
  moves.forEach((move, i) => {
    const next = versusMove(rules, match, move);
    if (!next) throw new Error(`Stored move ${i} no longer applies`);
    match = next;
  });
  return match;
}

/** The seat gives up, or ran out of time: the other seat wins. */
export function versusForfeit(match: VersusMatch, seat: Seat, ending: 'resigned' | 'timeout'): VersusMatch {
  if (match.winner !== null) return match;
  return { ...match, winner: other(seat), ending };
}

/** The game as `seat` sees it, from their side of the board with the opponent's secrets hidden. */
export function versusView(rules: AnyGameRules, match: VersusMatch, seat: Seat): unknown {
  const versus = needVersus(rules);
  const s = orient(rules, match.s, seat);
  if (versus.hide) return versus.hide(s);
  return rules.view ? rules.view(s) : s;
}

/** What a spectator sees: seat 0's side, with both players' secrets hidden. */
export function versusWatchView(rules: AnyGameRules, match: VersusMatch): unknown {
  const versus = needVersus(rules);
  const hide = (s: unknown) => (versus.hide ? versus.hide(s) : rules.view ? rules.view(s) : s);
  // Hide seat 0's view of seat 1's secrets, then seat 1's view of seat 0's, and turn it back.
  return versus.flip(hide(versus.flip(hide(match.s))));
}

/** The seat's score, as the solo rules count it from their side. */
export function versusScore(rules: AnyGameRules, match: VersusMatch, seat: Seat): number {
  return rules.score(orient(rules, match.s, seat));
}

export function versusResult(rules: AnyGameRules, match: VersusMatch, seat: Seat): unknown {
  return rules.result(orient(rules, match.s, seat));
}

/** An outcome seen from the other seat. */
export function flipOutcome<T extends 'win' | 'loss' | 'draw' | undefined>(outcome: T): T {
  return (outcome === 'win' ? 'loss' : outcome === 'loss' ? 'win' : outcome) as T;
}

/** 'you' and 'cpu' swapped: who made a logged move, seen from the other seat. */
export function flipBy<T extends string>(by: T): T {
  return (by === 'you' ? 'cpu' : by === 'cpu' ? 'you' : by) as T;
}
