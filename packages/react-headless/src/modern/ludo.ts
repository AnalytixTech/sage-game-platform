/** Ludo: how to play, events, the status line and move playback, for the web and React Native views. */
import { LUDO_HOME, LUDO_YARD, LudoPlayed, ludoHomeCount, ludoPlayerMoves, LudoState } from '@sagegames/game-ludo';
import type { EventDetector, GameEvent } from '../events';
import type { GameGuide } from '../guides';
import { fmt, gameText, SageLabels } from '../labels';
import type { PlaybackFrame } from '../playback';

export const LUDO_ID = 'game_ludo_001';

export const ludoGuide: GameGuide = {
  goal: 'Be the first to bring all four of your tokens round the board and into the centre.',
  steps: [
    { title: 'Leaving the yard', text: 'Your four tokens start in your yard. Roll a six to bring one out onto your start square.' },
    { title: 'Racing round', text: 'Tap Roll, then tap a token to move it that many squares clockwise. After one lap your token turns up your own coloured column to the centre.' },
    { title: 'Sending tokens back', text: 'Land on another player’s token to send it back to their yard. Squares marked with a star, and every start square, are safe: nobody can be sent back from there.' },
    { title: 'Sixes', text: 'A six earns you another roll, and so does sending a token back. Three sixes in a row lose your turn.' },
    { title: 'Your first game', text: 'Get a few tokens out early so you always have a choice of moves, and keep them off squares just ahead of other players.' },
  ],
  switches: {
    'sixToLeave=false': { title: 'Any roll leaves the yard', text: 'In this game any roll brings a token out onto your start square.' },
    'sixAgain=false': { title: 'No extra roll for a six', text: 'In this game a six is just a six: your turn ends after the move.' },
    'safeSquares=false': { title: 'No safe squares', text: 'In this game a token can be sent back from any square on the track, stars and start squares too.' },
    'exactFinish=false': { title: 'Overshoot to finish', text: 'In this game a token reaches the centre with any roll that would carry it there or past it.' },
    'captureBonus=false': { title: 'No extra roll for a capture', text: 'In this game sending a token back does not earn another roll.' },
  },
};

/** The game's own words; a language pack can replace them through labels.gameText. */
export const LUDO_TEXT = {
  roll: 'Roll',
  rollPrompt: 'Your turn: roll the die',
  rollAgain: 'Another roll for you',
  pick: 'You rolled {n}: pick a token',
  noMove: 'No move with {n}',
  threeSixes: 'Three sixes: turn lost',
  rolled: '{name} rolled {n}',
  took: '{name} sent a token back',
  computerN: 'Computer {n}',
  home: 'Home',
  captures: 'Captures',
  turn: 'Turn',
  tokenName: '{colour} token {n}, {where}',
  inYard: 'in the yard',
  atHome: 'home',
  along: '{n, plural, one {# square} other {# squares}} along',
  inColumn: 'in the home column',
  board: 'Ludo board',
  keysHint: 'Space or R rolls; 1 to 4 pick a token.',
  colour0: 'Blue',
  colour1: 'Red',
  colour2: 'Green',
  colour3: 'Gold',
};
export type LudoText = typeof LUDO_TEXT;
export const ludoText = (labels: Pick<SageLabels, 'gameText'>): LudoText => gameText(labels, LUDO_ID, LUDO_TEXT);

/** Token colours by board corner (bottom-left, then clockwise). */
export const LUDO_COLOURS = ['#3b82f6', '#ef4444', '#22c55e', '#eab308'] as const;

/** A player's name: You, Computer, or Computer 1 to 3. */
export function ludoPlayerName(state: Pick<LudoState, 'opponents'>, p: number, labels: SageLabels): string {
  if (p === 0) return labels.you;
  return state.opponents > 1 ? fmt(labels, ludoText(labels).computerN, { n: p }) : labels.computer;
}

/** A token's name for screen readers ("Blue token 2, 14 squares along"). */
export function ludoTokenName(state: Pick<LudoState, 'colours'>, p: number, t: number, progress: number, labels: SageLabels): string {
  const text = ludoText(labels);
  const colour = text[`colour${state.colours[p]}` as 'colour0'];
  const where = progress === LUDO_YARD ? text.inYard : progress === LUDO_HOME ? text.atHome : progress > 50 ? text.inColumn : fmt(labels, text.along, { n: progress });
  return fmt(labels, text.tokenName, { colour, n: t + 1, where });
}

/** Dice rolled, tokens sent back each way, tokens home and the end of the game. */
export const ludoEvents: EventDetector<LudoState> = (prev, next) => {
  const events: GameEvent[] = [];
  if (next.rolls > prev.rolls && next.die) events.push({ kind: 'diceRolled', dice: [next.die] });
  const gained = next.captured[0] - prev.captured[0];
  const lost = next.captured[1] - prev.captured[1];
  if (gained > 0) events.push({ kind: 'piecesCaptured', pieces: gained });
  if (lost > 0) events.push({ kind: 'piecesLost', pieces: lost });
  const home = ludoHomeCount(next.tokens[0]) - ludoHomeCount(prev.tokens[0]);
  if (home > 0) events.push({ kind: 'scored', points: home });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board: what to do now, or what the roll on show did (null once the game is over). */
export function ludoStatus(state: LudoState, labels: SageLabels, playing = false): string | null {
  if (state.over) return null;
  const text = ludoText(labels);
  const last = state.log[state.log.length - 1];
  if (playing || state.turn !== 0) {
    const name = ludoPlayerName(state, state.turn, labels);
    if (last && last.by === state.turn && last.note && last.roll === state.die) {
      if (last.note === 'threeSixes') return state.turn === 0 ? text.threeSixes : `${fmt(labels, text.rolled, { name, n: 6 })}: ${text.threeSixes}`;
      return state.turn === 0 ? fmt(labels, text.noMove, { n: last.roll }) : fmt(labels, text.rolled, { name, n: last.roll });
    }
    return fmt(labels, text.rolled, { name, n: state.die ?? 0 });
  }
  if (state.phase === 'move') return fmt(labels, text.pick, { n: state.die ?? 0 });
  if (last?.by === 0 && last.note === 'threeSixes') return text.threeSixes;
  if (last?.by === 0 && last.note === 'none') {
    const none = fmt(labels, text.noMove, { n: last.roll });
    return last.roll === 6 && state.sixAgain ? `${none}. ${text.rollAgain}` : none;
  }
  if (last?.by === 0) return text.rollAgain;
  return text.rollPrompt;
}

/** Token ids for `doomed`: player × 4 + token. */
export const ludoTokenId = (p: number, t: number) => p * 4 + t;

/** Time per square as a token walks, the pause to show a roll, and a capture. */
export const LUDO_MS = { roll: 380, step: 130, capture: 320, reply: 300 } as const;

/**
 * Each roll since `prev` played back: the die shows, the token walks square by square, and any
 * token it lands on goes back to its yard. Null unless the replay ends on `next`'s tokens.
 */
export function ludoFrames(prev: LudoState, next: LudoState): PlaybackFrame<LudoState>[] | null {
  const k = next.plies - prev.plies;
  if (k <= 0 || k > next.log.length) return null;
  const entries = next.log.slice(next.log.length - k);
  const frames: PlaybackFrame<LudoState>[] = [];
  let tokens = prev.tokens.map((ts) => ts.slice());
  let log = prev.log.slice();
  const captured: [number, number] = [prev.captured[0], prev.captured[1]];
  const running = { over: false, outcome: undefined, winner: undefined } as const;
  entries.forEach((e: LudoPlayed, i) => {
    const by = e.by === 0 ? ('you' as const) : ('cpu' as const);
    const rolls = next.rolls - (k - 1 - i);
    const frame = (ms: number, doomed?: number[]): PlaybackFrame<LudoState> => ({
      state: { ...prev, ...running, tokens: tokens.map((ts) => ts.slice()), die: e.roll, turn: e.by, phase: 'roll', rolls, log, plies: prev.plies + i, captured: [captured[0], captured[1]] },
      ms,
      by,
      doomed,
    });
    // A roll that moves nothing shows with its note.
    if (e.token < 0) log = [...log, e];
    // The die (your own roll already showed when you rolled it).
    if (!(i === 0 && e.by === 0 && prev.phase === 'move')) frames.push(frame(LUDO_MS.roll + (e.token < 0 ? LUDO_MS.reply : 0)));
    if (e.token >= 0) {
      const path = e.from === LUDO_YARD ? [0] : Array.from({ length: e.to - e.from }, (_, s) => e.from + s + 1);
      for (const p of path) {
        tokens = tokens.map((ts) => ts.slice());
        tokens[e.by][e.token] = p;
        frames.push(frame(LUDO_MS.step));
      }
      if (e.captured.length) {
        frames[frames.length - 1].doomed = e.captured.map(([p, t]) => ludoTokenId(p, t));
        frames[frames.length - 1].ms += LUDO_MS.capture;
        tokens = tokens.map((ts) => ts.slice());
        for (const [p, t] of e.captured) tokens[p][t] = LUDO_YARD;
        if (e.by === 0) captured[0] += e.captured.length;
        else captured[1] += e.captured.filter(([p]) => p === 0).length;
      }
    }
    if (e.token >= 0) log = [...log, e];
    // A short pause when the turn passes to someone else.
    const nextBy = entries[i + 1]?.by;
    if (nextBy !== undefined && nextBy !== e.by && frames.length) frames[frames.length - 1].ms += LUDO_MS.reply;
  });
  const same = tokens.every((ts, p) => ts.every((q, t) => q === next.tokens[p][t]));
  if (!same) return null;
  frames.push({ state: next, ms: 0, by: entries[entries.length - 1].by === 0 ? 'you' : 'cpu' });
  return frames;
}

/** Tokens you may move now, by token index (empty unless you have rolled). */
export const ludoMovable = (state: LudoState): ReadonlySet<number> => new Set(ludoPlayerMoves(state).map((m) => m.token));
