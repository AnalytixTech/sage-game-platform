import { isDictionaryWord } from '@sagegames/game-word-rush';

/** Shortest and longest words a ladder may hold. */
export const LADDER_MIN_LENGTH = 3;
export const LADDER_MAX_LENGTH = 8;

const ABC = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Words one step from `word`: one letter changed, or, with `addRemove`, one letter added or taken
 * out anywhere. Only words `ok` accepts are returned.
 */
export function ladderNeighbours(word: string, addRemove: boolean, ok: (w: string) => boolean): string[] {
  const out = new Set<string>();
  for (let i = 0; i < word.length; i++) {
    for (const ch of ABC) {
      if (ch === word[i]) continue;
      const next = word.slice(0, i) + ch + word.slice(i + 1);
      if (ok(next)) out.add(next);
    }
  }
  if (addRemove) {
    if (word.length > LADDER_MIN_LENGTH) {
      for (let i = 0; i < word.length; i++) {
        const next = word.slice(0, i) + word.slice(i + 1);
        if (ok(next)) out.add(next);
      }
    }
    if (word.length < LADDER_MAX_LENGTH) {
      for (let i = 0; i <= word.length; i++) {
        for (const ch of ABC) {
          const next = word.slice(0, i) + ch + word.slice(i);
          if (ok(next)) out.add(next);
        }
      }
    }
  }
  out.delete(word);
  return [...out];
}

/** True when `b` is one step from `a`. */
export function isOneStep(a: string, b: string, addRemove: boolean): boolean {
  if (a === b) return false;
  if (a.length === b.length) {
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    return diff === 1;
  }
  if (!addRemove || Math.abs(a.length - b.length) !== 1) return false;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  for (let i = 0; i < long.length; i++) if (long.slice(0, i) + long.slice(i + 1) === short) return true;
  return false;
}

/** A dictionary word of a length a ladder may use. */
export const isLadderWord = (w: string) => w.length >= LADDER_MIN_LENGTH && w.length <= LADDER_MAX_LENGTH && /^[a-z]+$/.test(w) && isDictionaryWord(w);

/**
 * A shortest ladder from `from` to `to` through words `ok` accepts (both ends included), skipping
 * the words in `avoid`; null when none is found within `maxNodes` words looked at.
 */
export function ladderPath(from: string, to: string, addRemove: boolean, ok: (w: string) => boolean, maxNodes: number, avoid: ReadonlySet<string> = new Set()): string[] | null {
  if (from === to) return [from];
  const parent = new Map<string, string>([[from, '']]);
  let frontier = [from];
  let seen = 1;
  while (frontier.length) {
    const next: string[] = [];
    for (const word of frontier) {
      for (const n of ladderNeighbours(word, addRemove, ok)) {
        if (parent.has(n) || avoid.has(n)) continue;
        parent.set(n, word);
        if (n === to) {
          const path = [n];
          let at = word;
          while (at) {
            path.push(at);
            at = parent.get(at)!;
          }
          return path.reverse();
        }
        next.push(n);
        if (++seen > maxNodes) return null;
      }
    }
    frontier = next;
  }
  return null;
}

/**
 * True when some ladder of at most `steps` steps joins `a` and `b` through any dictionary words.
 * Searches from both ends at once; `undefined` when it gives up after `maxNodes` words.
 */
export function joinsWithin(a: string, b: string, steps: number, addRemove: boolean, maxNodes: number): boolean | undefined {
  if (a === b) return true;
  let sideA = new Set([a]);
  let sideB = new Set([b]);
  const seenA = new Set([a]);
  const seenB = new Set([b]);
  let used = 0;
  let nodes = 2;
  while (used < steps) {
    // Grow the smaller side by one step.
    const growA = sideA.size <= sideB.size;
    const from = growA ? sideA : sideB;
    const mine = growA ? seenA : seenB;
    const theirs = growA ? seenB : seenA;
    const next = new Set<string>();
    for (const word of from) {
      for (const n of ladderNeighbours(word, addRemove, isLadderWord)) {
        if (theirs.has(n)) return true;
        if (mine.has(n)) continue;
        mine.add(n);
        next.add(n);
        if (++nodes > maxNodes) return undefined;
      }
    }
    used++;
    if (!next.size) return false;
    if (growA) sideA = next;
    else sideB = next;
  }
  return false;
}
