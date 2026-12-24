/**
 * How a finished game went for the player, and the words for it. The end screens use these, so a
 * loss or a tie never reads like a win, and only a win gets confetti.
 */
import { fmt, type SageLabels } from './labels';
import { crazyEightsPlayerName } from './modern/crazy-eights';
import { ludoPlayerName } from './modern/ludo';
import { ntPlayerName } from './modern/number-tiles';
import { snakesLaddersPlayerName } from './modern/snakes-ladders';
import { whotPlayerName } from './whot';

export type GameOutcome = 'win' | 'loss' | 'draw';

type State = Record<string, unknown>;
const size = (v: unknown) => (Array.isArray(v) ? v.length : 0);

/**
 * Games with no `outcome` in their state, where what counts as winning needs a closer look.
 * Quiz and Word Rush only have a score: neither won nor lost.
 */
const OWN_WAY: Record<string, (s: State) => GameOutcome | null> = {
  game_memory_001: (s) => (s.pairCount && s.matchedPairs === s.pairCount ? 'win' : null),
  game_word_search_001: (s) => (size(s.words) > 0 && s.foundCount === size(s.words) ? 'win' : null),
  game_quiz_001: () => null,
  game_word_001: () => null,
  // Revealing every square fills the grid too, but that isn't solving it.
  game_crossword_001: (s) => (s.over && (s.black as boolean[]).some((b, i) => !b && !(s.revealed as boolean[])[i]) ? 'win' : null),
  game_cryptogram_001: (s) => (s.over ? 'win' : null),
  game_word_ladder_001: (s) => (s.over ? 'win' : null),
  // Every word is a win; some of them is a score.
  game_unscramble_001: (s) => {
    const solved = (s.results as { solved: boolean }[]).filter((r) => r.solved).length;
    return !s.over ? null : solved === size(s.results) ? 'win' : solved === 0 ? 'loss' : null;
  },
};

/** Won, lost or drawn, from the game's final state; null while it's going on, and for games that only have a score. */
export function gameOutcome(gameId: string, state: unknown): GameOutcome | null {
  const s = state as State | null | undefined;
  if (!s || typeof s !== 'object') return null;
  const own = OWN_WAY[gameId];
  if (own) return own(s);
  if (s.over === false) return null;
  switch (s.outcome) {
    case 'win':
    case 'won':
      return 'win';
    case 'loss':
    case 'lost':
    case 'stuck':
      return 'loss';
    case 'draw':
      return 'draw';
  }
  if (s.completed === true || s.won === true) return 'win';
  // Out of guesses, out of pairs, gave up, ended by hand or out of time.
  if (s.lost === true || s.gaveUp === true || s.ended === true || s.timedOut === true || (s.over === true && s.won === false)) return 'loss';
  return null;
}

/** Games played against someone: who won when it wasn't you, or null when there is no one name to give. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const computer = (_: any, labels: SageLabels): string | null => labels.computer;
const seat = (name: (s: any, p: number, labels: SageLabels) => string) => (s: any, labels: SageLabels) =>
  typeof s.winner === 'number' && s.winner > 0 ? name(s, s.winner, labels) : s.opponents > 1 ? null : labels.computer;
const noOne = (): string | null => null;
const RIVALS: Record<string, (s: any, labels: SageLabels) => string | null> = {
  game_whot_001: seat(whotPlayerName),
  game_crazy_eights_001: seat(crazyEightsPlayerName),
  game_ludo_001: seat(ludoPlayerName),
  game_snakes_ladders_001: seat(snakesLaddersPlayerName),
  game_number_tiles_001: (s, labels) => (typeof s.winner === 'number' && s.winner > 0 ? ntPlayerName(s.winner, labels) : null),
  // Several players or a team, and the winner isn't in the state.
  game_hearts_001: noOne,
  game_spades_001: noOne,
  game_property_trade_001: noOne,
};
/* eslint-enable @typescript-eslint/no-explicit-any */
for (const slug of [
  'ayo', 'backgammon', 'chess', 'chinese_checkers', 'dara', 'dominoes', 'dots_boxes', 'draughts', 'drop_four', 'fanorona', 'five_dice', 'five_in_a_row', 'fleet_hunt', 'go', 'hex',
  'morabaraba', 'nine_mens_morris', 'reversi', 'rummy', 'tic_tac_toe', 'tsoro', 'tsoro_yematatu', 'word_grid', 'xiangqi',
]) RIVALS[`game_${slug}_001`] = computer;

/** Whether this game was against someone, rather than a puzzle or a target. */
function hasRival(gameId: string, s: State): boolean {
  if (gameId === 'game_hangman_001') return !!s.versus;
  if (gameId === 'game_five_dice_001') return size(s.cards) > 1;
  return gameId in RIVALS;
}

/** "You won!", "Computer won", "It's a draw", or for a puzzle "You did it!" and "Not this time". Null when there is only a score. */
export function outcomeTitle(gameId: string, state: unknown, labels: SageLabels): string | null {
  const outcome = gameOutcome(gameId, state);
  if (!outcome) return null;
  const s = state as State;
  if (!hasRival(gameId, s)) return outcome === 'win' ? labels.reviewWon : outcome === 'loss' ? labels.reviewLost : labels.turnDraw;
  if (outcome === 'win') return labels.turnYouWon;
  if (outcome === 'draw') return labels.turnDraw;
  const name = (RIVALS[gameId] ?? computer)(s, labels);
  return name ? fmt(labels, labels.turnYouLost, { name }) : labels.youLost;
}
