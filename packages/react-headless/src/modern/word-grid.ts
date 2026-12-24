/** Word Grid: how to play, events, the status line and move playback, for the web and React Native views. */
import { WORD_GRID_FULL_RACK_BONUS, WORD_GRID_GAME_ID, WORD_GRID_SIZE, WordGridCheck, WordGridPremium, WordGridState, WordGridTurn } from '@sagegames/game-word-grid';
import type { GameGuide } from '../guides';
import type { EventDetector, GameEvent } from '../events';
import { fmt, gameText, SageLabels } from '../labels';
import { PLAYBACK_MS, PlaybackFrame } from '../playback';
import { alpha } from '../color';
import type { SageTheme } from '../theme';

export const wordGridGuide: GameGuide = {
  goal: 'Score more points than the other player by making words on the board.',
  steps: [
    { title: 'Your rack', text: 'You and the computer each hold seven letter tiles. The number on a tile is what it is worth. After you play, you draw back up to seven from the bag.' },
    { title: 'Making a word', text: 'Lay tiles in one row or one column so they read as a word with any letters already there. The first word must cover the centre star, and every word after that must join the words on the board.' },
    { title: 'Every word counts', text: 'Each new word you make, across and down, must be in the word list and is scored. Tinted squares double or triple a new letter, or the whole word. Use all seven tiles at once for 40 extra points.' },
    { title: 'Swap or pass', text: 'Stuck? Swap some tiles with the bag while it still holds seven, or pass. Six turns in a row without points end the game.' },
    { title: 'The end', text: 'When the bag is empty and someone has used every tile, the game ends. Tiles left on a rack count against their owner, and the player who went out gains them.' },
  ],
  switches: {
    'wildTiles=false': { title: 'No wild tiles', text: 'In this game the bag has no wild tiles, so every tile is the letter printed on it.' },
    'openRacks=true': { title: 'Open racks', text: 'In this game both racks are face up, so you can see the computer’s tiles and learn from its plays.' },
  },
};

/** Word Grid's own words (labels.gameText.game_word_grid_001 replaces any of them). */
export const WORD_GRID_TEXT = {
  bag: 'Bag',
  best: 'Best play',
  yourTurn: 'Your turn: lay tiles to make a word',
  firstTurn: 'Your turn: the first word must cover the centre star',
  preview: '{words}: {n, plural, one {# point} other {# points}}',
  bonus: 'All seven tiles! +{n}',
  play: 'Play',
  recall: 'Take back',
  shuffle: 'Shuffle',
  exchange: 'Swap tiles',
  pass: 'Pass',
  confirmSwap: 'Swap {n}',
  cancel: 'Cancel',
  pickSwap: 'Tap the tiles to swap, then Swap',
  noSwap: 'The bag holds too few tiles to swap',
  cpuPlayed: '{cpu} played {word} for {n}. Your turn.',
  cpuSwapped: '{cpu} swapped {n, plural, one {# tile} other {# tiles}}. Your turn.',
  cpuPassed: '{cpu} passed. Your turn.',
  youPlayed: 'You played {word} for {n}',
  wildPick: 'Which letter is the wild tile?',
  wildTile: 'Wild tile',
  rackTile: '{letter}, worth {n}',
  rackLabel: 'Your tiles',
  opponentRack: '{cpu}’s tiles',
  hiddenTiles: '{n, plural, one {# tile} other {# tiles}}',
  cellEmpty: '{name}',
  cellPremium: '{name}, {premium}',
  cellLetter: '{name}, {letter}',
  cellPending: '{name}, {letter}, tap to take back',
  centre: 'Centre star',
  L2: 'Double letter',
  L3: 'Triple letter',
  W2: 'Double word',
  W3: 'Triple word',
  L2short: '2L',
  L3short: '3L',
  W2short: '2W',
  W3short: '3W',
  no_tiles: 'Lay a tile first',
  bad_tile: 'That tile can’t go there',
  occupied: 'That square is taken',
  not_in_line: 'Tiles must be in one row or one column',
  gap: 'Tiles must join up with no gaps',
  centre_needed: 'The first word must cover the centre star',
  too_short: 'Make a word of two letters or more',
  not_connected: 'Your word must join the words on the board',
  too_long: '{word} is too long: eight letters at most',
  not_a_word: '{word} is not in the word list',
  endOut: '{who} used every tile',
  endScoreless: 'Six turns without points',
  keysHint: 'Arrows move, letters lay tiles, Space turns the direction, Enter plays, Backspace takes back',
};

export type WordGridText = typeof WORD_GRID_TEXT;

export const wordGridText = (labels: Pick<SageLabels, 'gameText'>): WordGridText => gameText(labels, WORD_GRID_GAME_ID, WORD_GRID_TEXT);

/** A square's name for screen readers: columns A to O from the left, rows 1 to 15 from the top ("H8" is the centre). */
export const wordGridCellName = (cell: number) => `${'ABCDEFGHIJKLMNO'[cell % WORD_GRID_SIZE]}${Math.floor(cell / WORD_GRID_SIZE) + 1}`;

/** The full name of a premium square ("Double word"). */
export const wordGridPremiumName = (premium: WordGridPremium, text: WordGridText) => (premium ? text[premium] : '');

/** Tints for the premium squares: greens for letters, the game's accent for words. */
export function wordGridPremiumColor(premium: WordGridPremium, theme: SageTheme, accent: string): string | undefined {
  if (premium === 'L2') return alpha(theme.colors.success, 0.28);
  if (premium === 'L3') return alpha(theme.colors.success, 0.58);
  if (premium === 'W2') return alpha(accent, 0.32);
  if (premium === 'W3') return alpha(accent, 0.68);
  return undefined;
}

/** Why a play can't be made, in words. */
export function wordGridProblemText(check: WordGridCheck, text: WordGridText, labels: Pick<SageLabels, 'locale'>): string {
  if (check.ok) return '';
  const key = check.problem === 'centre' ? 'centre_needed' : check.problem;
  return fmt(labels, text[key], { word: (check.word ?? '').toUpperCase() });
}

/** Points you scored, turns you and the computer passed or swapped, and the end of the game. */
export const wordGridEvents: EventDetector<WordGridState> = (prev, next) => {
  if (next.plies === prev.plies && next.over === prev.over) return [];
  const events: GameEvent[] = [];
  const count = next.plies - prev.plies;
  const fresh = count > 0 ? next.lastTurns.slice(-count) : [];
  for (const t of fresh) {
    if (t.kind === 'play') {
      if (t.by === 'you' && t.points > 0) events.push({ kind: 'scored', points: t.points });
    } else events.push({ kind: 'passed', by: t.by });
  }
  if (next.over && !prev.over) events.push({ kind: 'complete' });
  return events;
};

const mainWord = (t: WordGridTurn) => (t.words?.[0] ?? '').toUpperCase();

/** The line under the board: a pending play's words and points (or why it can't be played), otherwise what the computer just did; at the end, why the game ended. */
export function wordGridStatus(state: WordGridState, text: WordGridText, labels: Pick<SageLabels, 'locale' | 'you' | 'computer' | 'boardWaiting'>, pending?: WordGridCheck | null): string | null {
  if (state.over) {
    if (state.endReason === 'scoreless') return text.endScoreless;
    if (state.endReason === 'out_of_tiles') {
      const out = state.racks[0].length === 0 ? labels.you : labels.computer;
      return fmt(labels, text.endOut, { who: out });
    }
    return null;
  }
  if (labels.boardWaiting) return labels.boardWaiting;
  if (pending) {
    if (!pending.ok) return wordGridProblemText(pending, text, labels);
    const line = fmt(labels, text.preview, { words: pending.words.map((w) => w.word.toUpperCase()).join(', '), n: pending.points });
    return pending.bonus ? `${line} · ${fmt(labels, text.bonus, { n: WORD_GRID_FULL_RACK_BONUS })}` : line;
  }
  const last = state.lastTurns[state.lastTurns.length - 1];
  if (last?.by === 'cpu') {
    if (last.kind === 'play') return fmt(labels, text.cpuPlayed, { cpu: labels.computer, word: mainWord(last), n: last.points });
    if (last.kind === 'exchange') return fmt(labels, text.cpuSwapped, { cpu: labels.computer, n: last.count ?? 0 });
    return fmt(labels, text.cpuPassed, { cpu: labels.computer });
  }
  return state.board.some((ch) => ch) ? text.yourTurn : text.firstTurn;
}

/** The last play's tiles, by cell, for highlighting ('you' or 'cpu'). */
export function wordGridLastTiles(state: WordGridState): Map<number, 'you' | 'cpu'> {
  const out = new Map<number, 'you' | 'cpu'>();
  for (const t of state.lastTurns.slice(-2)) for (const tile of t.tiles ?? []) out.set(tile.cell, t.by);
  return out;
}

/** Your play lands first, then (after a pause) the computer's reply. */
export function wordGridFrames(prev: WordGridState, next: WordGridState): PlaybackFrame<WordGridState>[] | null {
  const count = next.plies - prev.plies;
  if (count < 2 || count > next.lastTurns.length) return null;
  const fresh = next.lastTurns.slice(-count);
  const board = prev.board.slice();
  const wild = prev.wild.slice();
  const scores: [number, number] = [prev.scores[0], prev.scores[1]];
  const frames: PlaybackFrame<WordGridState>[] = [];
  fresh.forEach((t, i) => {
    for (const tile of t.tiles ?? []) {
      board[tile.cell] = tile.letter;
      if (tile.wild) wild.push(tile.cell);
    }
    scores[t.by === 'you' ? 0 : 1] += t.points;
    if (i < fresh.length - 1) {
      frames.push({
        state: { ...next, over: false, outcome: undefined, endReason: undefined, finalAdjust: undefined, board: board.slice(), wild: wild.slice(), scores: [scores[0], scores[1]], plies: prev.plies + i + 1, lastTurns: [...prev.lastTurns, ...fresh.slice(0, i + 1)] },
        ms: PLAYBACK_MS.reply + PLAYBACK_MS.note,
        by: t.by,
      });
    }
  });
  if (board.some((ch, p) => ch !== next.board[p])) return null;
  frames.push({ state: next, ms: PLAYBACK_MS.note, by: fresh[fresh.length - 1].by });
  return frames;
}
