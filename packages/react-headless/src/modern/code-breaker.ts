/** Code Breaker: how to play, events, the status line and the draft row, for the web and React Native views. */
import { CODE_BREAKER_COLOURS, CodeBreakerState } from '@sagegames/game-code-breaker';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';

const CODE_BREAKER_ID = 'game_code_breaker_001';

/** The game's own words (a language pack can replace any of them through labels.gameText). */
export const codeBreakerText = {
  fill: 'Pick {n} gems, then check your guess',
  ready: 'Row full: check your guess',
  last: 'Last guess! Pick {n} gems',
  won: 'Code broken in {n, plural, one {# guess} other {# guesses}}!',
  lost: 'Out of guesses. The code is shown below.',
  check: 'Check',
  undo: 'Undo',
  guess: 'Guess',
  guessesLeft: 'Guesses left',
  spotOn: 'Spot on',
  close: 'Close',
  marksA11y: '{exact} spot on, {near} close',
  slot: 'Place {n}',
  emptySlot: 'empty',
  secret: 'The code',
  keys: 'Keys 1 to {n} pick a gem, Backspace takes one back, Enter checks',
  ruby: 'Ruby',
  sun: 'Sun',
  leaf: 'Leaf',
  sea: 'Sea',
  plum: 'Plum',
  coral: 'Coral',
  sand: 'Sand',
  night: 'Night',
};
export type CodeBreakerText = typeof codeBreakerText;
export const codeBreakerWords = (labels: SageLabels): CodeBreakerText => gameText(labels, CODE_BREAKER_ID, codeBreakerText);

/** Gem colours for the views, by colour index (the same in light and dark themes). */
export const CODE_BREAKER_HEX = ['#e2364f', '#f5b70a', '#3fae4a', '#1f8fd6', '#8b4fd8', '#ff7d5c', '#d8c08a', '#2c3550'] as const;
/** A small mark drawn on each gem, so colours can be told apart without seeing colour. */
export const CODE_BREAKER_SYMBOLS = ['◆', '●', '▲', '■', '★', '✚', '⬟', '☾'] as const;

/** A gem's spoken name ("Sea"). */
export const codeBreakerColourName = (labels: SageLabels, colour: number) => codeBreakerWords(labels)[CODE_BREAKER_COLOURS[colour]];

export const codeBreakerGuide: GameGuide = {
  goal: 'Find the hidden row of coloured gems before your guesses run out.',
  steps: [
    { title: 'The code', text: 'A row of gems is hidden: four on Easy and Medium, five on Hard, from six or eight colours.' },
    { title: 'Guessing', text: 'Fill a row with gems and check it. You get two counts back.' },
    { title: 'Spot on and close', text: 'A filled diamond is a gem of the right colour in the right place. An open diamond is the right colour in the wrong place. The marks don’t say which gem they belong to.' },
    { title: 'Narrow it down', text: 'Use each answer to rule codes out. Every guess you have left when you break the code adds to your score.' },
  ],
  switches: {
    'repeats=false': { title: 'No repeated colours', text: 'In this game every gem in the code is a different colour.' },
  },
};

/** A new guess: solved, a guess that scores better than any before, one with no marks at all, and the end. */
export const codeBreakerEvents: EventDetector<CodeBreakerState> = (prev, next) => {
  if (next.guesses.length <= prev.guesses.length) return [];
  const events: GameEvent[] = [];
  const g = next.guesses[next.guesses.length - 1];
  const best = Math.max(-1, ...prev.guesses.map((p) => p.exact * 2 + p.near));
  if (next.won) events.push({ kind: 'solved' });
  else if (g.exact === 0 && g.near === 0) events.push({ kind: 'badGuess' });
  else if (g.exact * 2 + g.near > best) events.push({ kind: 'goodGuess' });
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

/** The line under the board. */
export function codeBreakerStatus(state: CodeBreakerState, draft: readonly (number | null)[], labels: SageLabels): string {
  const t = codeBreakerWords(labels);
  if (state.over) return state.won ? fmt(labels, t.won, { n: state.guesses.length }) : t.lost;
  if (draft.length === state.length && draft.every((d) => d !== null)) return t.ready;
  return (state.guesses.length === state.maxGuesses - 1 ? t.last : t.fill).replace('{n}', String(state.length));
}

/** The row being built: a gem in each place or null. */
export type CodeBreakerDraft = (number | null)[];

export const emptyCodeBreakerDraft = (length: number): CodeBreakerDraft => Array(length).fill(null);

/** Put a gem in place `at` (or the first empty place); returns the new draft and the next place to fill. */
export function codeBreakerPut(draft: CodeBreakerDraft, colour: number, at?: number): { draft: CodeBreakerDraft; at: number } {
  const next = draft.slice();
  const i = at !== undefined && at >= 0 && at < draft.length ? at : Math.max(0, next.indexOf(null));
  next[i] = colour;
  const empty = next.findIndex((d, k) => d === null && k > i);
  const first = next.indexOf(null);
  return { draft: next, at: empty >= 0 ? empty : first >= 0 ? first : i };
}

/** Take back the gem in place `at`, or the last one placed. */
export function codeBreakerTakeBack(draft: CodeBreakerDraft, at?: number): { draft: CodeBreakerDraft; at: number } {
  const next = draft.slice();
  let i = at !== undefined && next[at] !== null ? at : -1;
  if (i < 0) for (let k = next.length - 1; k >= 0; k--) if (next[k] !== null) {
    i = k;
    break;
  }
  if (i < 0) return { draft, at: 0 };
  next[i] = null;
  return { draft: next, at: i };
}

/** The guess to send, when every place is filled. */
export const codeBreakerReady = (draft: CodeBreakerDraft): number[] | null => (draft.every((d) => d !== null) ? (draft as number[]) : null);
