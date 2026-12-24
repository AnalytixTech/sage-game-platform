/** Backgammon: how to play, events, the status line, board geometry and move playback, for the web and React Native views. */
import { applyBackgammonStep, BACKGAMMON_BAR, BACKGAMMON_OFF, backgammonLegalSteps, BackgammonState, BackgammonStep } from '@sagegames/game-backgammon';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { PlaybackFrame } from '../playback';

export const BACKGAMMON_ID = 'game_backgammon_001';

export const backgammonGuide: GameGuide = {
  goal: 'Move all fifteen of your checkers round the board into your home board, then bear them all off before your opponent does.',
  steps: [
    { title: 'Moving', text: 'Roll two dice and move checkers that many points towards your home board, at the bottom right. Each die is a separate move: one checker can take both, or two checkers one each. Doubles are played four times.' },
    { title: 'Open and closed points', text: 'You may land on an empty point, on your own checkers, or on a single opposing checker. A point with two or more opposing checkers is closed.' },
    { title: 'Hitting', text: 'Landing on a lone opposing checker sends it to the bar. A checker on the bar must come back in, in the opponent’s home board, before anything else moves.' },
    { title: 'Bearing off', text: 'Once all fifteen of your checkers are home, roll to take them off: a die takes a checker from that point, or from your highest point if none is further out.' },
    { title: 'Using the dice', text: 'You must use both dice if you can; if only one can be played, it must be the larger. Tap a checker, then where it should go. Undo takes back the turn so far.' },
    { title: 'Winning', text: 'The first to bear off every checker wins. If the loser has borne off none, it is a gammon and counts double; if they still have a checker on the bar or in your home board, a backgammon counts triple. There is no doubling cube here.' },
  ],
  switches: {
    'gammons=false': { title: 'Single games only', text: 'In this game every win counts once, gammon or not.' },
    'backgammons=false': { title: 'No backgammons', text: 'In this game a backgammon counts the same as a gammon: two.' },
    'nackgammon=true': { title: 'Nackgammon start', text: 'In this game each side starts with four back checkers instead of two: one less on the midpoint and one less on the 6-point.' },
  },
};

/** The game's own words; a language pack can replace them through labels.gameText. */
export const BACKGAMMON_TEXT = {
  roll: 'Roll',
  undo: 'Undo',
  openingPrompt: 'Roll to see who starts',
  rollPrompt: 'Your turn: roll the dice',
  youStart: 'You rolled {a}, {name} {b}: you start',
  theyStart: 'You rolled {a}, {name} {b}: {name} starts',
  move: 'Play {dice}: pick a checker',
  enter: 'Play {dice}: bring your checker in from the bar',
  pickTarget: 'Now pick where it goes',
  noMove: 'You could not move with {dice}',
  theyNoMove: '{name} could not move with {dice}',
  rolled: '{name} rolled {dice}',
  opponent: 'Opponent',
  pips: 'Pips',
  off: 'Off',
  hits: 'Hits',
  turn: 'Turn',
  board: 'Backgammon board',
  pointName: 'Point {n}',
  yours: '{n} of yours',
  theirs: '{n} of {name}’s',
  empty: 'empty',
  barName: 'Bar',
  offName: 'Bear off',
  stake1: 'Single game',
  stake2: 'Gammon',
  stake3: 'Backgammon',
  keysHint: 'R rolls, U undoes; Tab to a point and press Enter.',
};
export type BackgammonText = typeof BACKGAMMON_TEXT;
export const backgammonText = (labels: Pick<SageLabels, 'gameText'>): BackgammonText => gameText(labels, BACKGAMMON_ID, BACKGAMMON_TEXT);

/** Checker colours: yours, theirs. */
export const BACKGAMMON_CHECKER_COLOURS = [
  { fill: '#f5efe2', edge: '#8a7a5c' },
  { fill: '#3b3f4a', edge: '#15171c' },
] as const;

const diceWords = (dice: readonly number[]) => (dice.length === 4 ? `${dice[0]}-${dice[0]} (×4)` : dice.join('-'));

/** The opponent's name: the computer, or Opponent when two people play. */
export const backgammonOpponent = (labels: SageLabels, versus = false) => (versus ? (labels.friendName ?? backgammonText(labels).opponent) : labels.computer);

/** A point's name for screen readers ("Point 13, 5 of yours"). Index 0 is your 1-point. */
export function backgammonPointName(board: readonly number[], i: number, labels: SageLabels, versus = false): string {
  const text = backgammonText(labels);
  const v = board[i];
  const who = v > 0 ? fmt(labels, text.yours, { n: v }) : v < 0 ? fmt(labels, text.theirs, { n: -v, name: backgammonOpponent(labels, versus) }) : text.empty;
  return `${fmt(labels, text.pointName, { n: i + 1 })}, ${who}`;
}

/** Dice rolled, blots hit each way, checkers borne off, and the end of the game. */
export const backgammonEvents: EventDetector<BackgammonState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.rolls > prev.rolls && next.rolled.length) events.push({ kind: 'diceRolled', dice: next.rolled.slice(0, 2) });
  if (next.hits[0] > prev.hits[0]) events.push({ kind: 'piecesCaptured', pieces: next.hits[0] - prev.hits[0] });
  if (next.hits[1] > prev.hits[1]) events.push({ kind: 'piecesLost', pieces: next.hits[1] - prev.hits[1] });
  if (next.off[0] > prev.off[0]) events.push({ kind: 'scored', points: next.off[0] - prev.off[0] });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line beside the board: what to do now, or what the turn on show did (null once the game is over). */
export function backgammonStatus(state: BackgammonState, labels: SageLabels, playing = false, picked = false, versus = false): string | null {
  if (state.over) return null;
  if (!playing && labels.boardWaiting) return labels.boardWaiting;
  const text = backgammonText(labels);
  const name = backgammonOpponent(labels, versus);
  const last = state.log[state.log.length - 1];
  const opening = state.opening;
  if (playing && state.turn === 1) {
    if (opening && state.plies === 0) return fmt(labels, text.theyStart, { a: opening[0], b: opening[1], name });
    return fmt(labels, text.rolled, { name, dice: diceWords(state.rolled) });
  }
  if (playing && state.turn === 0 && state.phase === 'move' && !state.dice.length) {
    return state.steps.length ? fmt(labels, text.rolled, { name: labels.you, dice: diceWords(state.rolled) }) : fmt(labels, text.noMove, { dice: diceWords(state.rolled) });
  }
  if (state.phase === 'opening') return text.openingPrompt;
  if (state.phase === 'move') {
    if (picked) return text.pickTarget;
    const lead = opening && state.plies === 0 && !state.steps.length ? `${fmt(labels, text.youStart, { a: opening[0], b: opening[1], name })}. ` : '';
    return lead + fmt(labels, state.bar[0] > 0 ? text.enter : text.move, { dice: diceWords(state.dice) });
  }
  const notes: string[] = [];
  const mine = state.log[state.log.length - 2];
  if (mine && mine.by === 0 && !mine.steps.length && last?.by === 1) notes.push(fmt(labels, text.noMove, { dice: diceWords(mine.dice) }));
  if (last && last.by === 1 && !last.steps.length) notes.push(fmt(labels, text.theyNoMove, { name, dice: diceWords(last.dice) }));
  notes.push(text.rollPrompt);
  return notes.join('. ');
}

/** The dice to draw this turn, each marked used once played. */
export function backgammonDiceShown(state: Pick<BackgammonState, 'rolled' | 'dice'>): Array<{ value: number; used: boolean }> {
  const left = state.dice.slice();
  // The dice still to play are the last ones: show the used ones first, greyed.
  return state.rolled.map((value, i) => {
    const later = state.rolled.slice(i + 1).filter((v) => v === value).length;
    const keep = left.filter((v) => v === value).length;
    return { value, used: keep <= later };
  });
}

/** Your legal steps, grouped: the points (or 24 for the bar) a checker may leave, and where each may go. */
export function backgammonTargets(state: BackgammonState): Map<number, BackgammonStep[]> {
  const out = new Map<number, BackgammonStep[]>();
  for (const s of backgammonLegalSteps(state)) out.set(s.from, [...(out.get(s.from) ?? []), s]);
  return out;
}

// ---------------------------------------------------------------- Board geometry

/** The board in units: 12 point columns, the bar between the halves and the trays on the right. */
export const BACKGAMMON_GEOMETRY = { width: 14.6, height: 11, checker: 0.9, bar: 6.7, tray: 14, edge: 0.2 } as const;

/** The centre x of point `i` (0 your 1-point, bottom right; 23 your 24-point, top right). */
export function backgammonPointX(i: number): number {
  const col = i < 12 ? 11 - i : i - 12;
  return BACKGAMMON_GEOMETRY.edge + col + (col >= 6 ? 1 : 0) + 0.5;
}

/** True for the points along the top edge. */
export const backgammonTopPoint = (i: number) => i >= 12;

/**
 * Where the `k`th checker (from the edge) of a stack of `n` sits, in board units: on point `at`
 * (0 to 23), on the bar (24) or in the tray (-1) of `side` (0 yours, 1 theirs).
 */
export function backgammonSpot(at: number, side: 0 | 1, k: number, n: number): [number, number] {
  const g = BACKGAMMON_GEOMETRY;
  if (at === BACKGAMMON_BAR) {
    const gap = Math.min(g.checker, 4 / Math.max(1, n));
    // Your checkers wait on the top half (nearest where they come in), the opponent's below.
    return side === 0 ? [g.bar, g.height / 2 - 0.75 - k * gap] : [g.bar, g.height / 2 + 0.75 + k * gap];
  }
  if (at === BACKGAMMON_OFF) return side === 0 ? [g.tray, g.height - 0.35 - k * 0.3] : [g.tray, 0.35 + k * 0.3];
  const gap = n <= 5 ? g.checker : (4.6 - g.checker) / (n - 1);
  const x = backgammonPointX(at);
  const off = g.edge + g.checker / 2 + k * gap;
  return backgammonTopPoint(at) ? [x, off] : [x, g.height - off];
}

/** Where the checker a step moved stood and where it ended, in board units, on the board after the step. */
export function backgammonStepSpots(after: Pick<BackgammonState, 'board' | 'bar' | 'off'>, by: 0 | 1, st: BackgammonStep): { from: [number, number]; to: [number, number] } {
  const count = (at: number) => (at === BACKGAMMON_BAR ? after.bar[by] : at === BACKGAMMON_OFF ? after.off[by] : Math.abs(after.board[at]));
  const fromN = count(st.from);
  const toN = count(st.to);
  return { from: backgammonSpot(st.from, by, fromN, fromN + 1), to: backgammonSpot(st.to, by, toN - 1, toN) };
}

// ---------------------------------------------------------------- Playback

/** Time to show a roll, per checker moved, and between turns. */
export const BACKGAMMON_MS = { roll: 520, step: 360, reply: 260 } as const;

/**
 * Your checker moves and the computer's whole turn played back: the dice show, then each checker
 * moves in turn (the frame's `slide` is the step's from and to). Null unless the replay ends on
 * `next`'s position (an undo just shows the new position).
 */
export function backgammonFrames(prev: BackgammonState, next: BackgammonState): PlaybackFrame<BackgammonState>[] | null {
  const k = next.plies - prev.plies;
  if (k < 0 || k > next.log.length) return null;
  const entries = next.log.slice(next.log.length - k);
  const yours = prev.turn === 0 && prev.phase === 'move';
  let mine: BackgammonStep[] = [];
  if (yours) {
    const done = k > 0 ? entries[0] : null;
    if (done && done.by !== 0) return null;
    const all = done ? done.steps : next.steps;
    if (all.length < prev.steps.length) return null;
    mine = all.slice(prev.steps.length);
  }
  const later = yours && k > 0 ? entries.slice(1) : entries;
  if (!mine.length && !later.length) return null;
  const frames: PlaybackFrame<BackgammonState>[] = [];
  let pos = { board: prev.board, bar: prev.bar, off: prev.off };
  let hits: [number, number] = [prev.hits[0], prev.hits[1]];
  let log = prev.log;
  let plies = prev.plies;
  const diceFrames = later.length;
  let shown = 0;
  const base = { ...next, over: false, outcome: undefined, stake: undefined, opening: next.opening };
  const play = (by: 0 | 1, st: BackgammonStep, view: Partial<BackgammonState>) => {
    pos = applyBackgammonStep(pos, by, st);
    if (st.hit) hits = by === 0 ? [hits[0] + 1, hits[1]] : [hits[0], hits[1] + 1];
    frames.push({ state: { ...base, ...view, ...pos, hits, log, plies }, ms: BACKGAMMON_MS.step, by: by === 0 ? 'you' : 'cpu', slide: { from: st.from, to: st.to } });
  };
  let left = prev.dice.slice();
  let done = prev.steps;
  mine.forEach((st) => {
    left = left.filter((_, i) => i !== left.indexOf(st.die));
    done = [...done, st];
    play(0, st, { turn: 0, phase: 'move', rolled: prev.rolled, dice: left, rolls: prev.rolls, steps: done });
  });
  if (yours && k > 0) {
    log = [...log, entries[0]].slice(-next.log.length);
    plies++;
  }
  later.forEach((e, i) => {
    shown++;
    const rolls = next.rolls - (diceFrames - shown);
    const by = e.by === 0 ? ('you' as const) : ('cpu' as const);
    let dice = e.steps.length ? e.dice.slice() : [];
    frames.push({ state: { ...base, ...pos, hits, log, plies, turn: e.by, phase: 'move', rolled: e.dice, dice, rolls, steps: [] }, ms: BACKGAMMON_MS.roll + (e.steps.length ? 0 : BACKGAMMON_MS.reply), by });
    for (const st of e.steps) {
      dice = dice.filter((_, j) => j !== dice.indexOf(st.die));
      play(e.by, st, { turn: e.by, phase: 'move', rolled: e.dice, dice, rolls, steps: [] });
    }
    log = [...log, e];
    plies++;
    if (i < later.length - 1) frames[frames.length - 1].ms += BACKGAMMON_MS.reply;
  });
  const same = pos.board.every((v, i) => v === next.board[i]) && pos.bar[0] === next.bar[0] && pos.bar[1] === next.bar[1] && pos.off[0] === next.off[0] && pos.off[1] === next.off[1];
  if (!same) return null;
  frames.push({ state: next, ms: 0, by: later.length ? (later[later.length - 1].by === 0 ? 'you' : 'cpu') : 'you' });
  return frames;
}
