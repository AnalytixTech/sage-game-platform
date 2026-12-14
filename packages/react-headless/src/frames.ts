/**
 * Frame builders for move playback (see playback.ts), one per board game. Each rebuilds the moves
 * made between two states from the game's move log, replays them one step at a time with the
 * game's own rules, and returns null unless the replay ends on exactly the new board.
 */
import { applyMove as applyAyoMove, AYO_PITS, AyoMove, AyoState, positionOf as ayoPositionOf } from '@sagegames/game-ayo';
import { applyMove as applyDraughtsMove, DraughtsPiece, DraughtsPlayed, DraughtsState } from '@sagegames/game-draughts';
import { applyDaraMove, DaraCell, daraLineAt, DaraState } from '@sagegames/game-dara';
import { applyMoraMove, MORA_PIECES, MoraCell, moraMillAt, MoraState } from '@sagegames/game-morabaraba';
import { applyTsoroMove, TsoroCell, tsoroLine, TsoroState } from '@sagegames/game-tsoro-yematatu';
import { applyFanoronaStep, FanoronaCell, FanoronaState } from '@sagegames/game-fanorona';
import { sowTsoro4, TSORO4_COLS, TSORO4_LOOP, tsoro4Opposite, Tsoro4Played, tsoro4Switches, Tsoro4State } from '@sagegames/game-tsoro';
import { WHOT_DECK, WhotLogEntry, WhotState, whotSpecial } from '@sagegames/game-whot';
import { PLAYBACK_MS, PlaybackFrame, seedMs } from './playback';

type By = 'you' | 'cpu';

const sameArray = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The last `k` log entries, or null when the log no longer holds them all. */
function newEntries<T>(log: readonly T[], k: number): T[] | null {
  if (k <= 0 || k > log.length) return null;
  return log.slice(log.length - k);
}

/** Frames show the game still running; only the real last state says it is over. */
const running = { over: false, outcome: undefined, endReason: undefined } as const;

/** Hold the last frame of your move a little longer, so the computer's reply reads as its own turn. */
function pauseBeforeReply<S>(frames: PlaybackFrame<S>[], by: By, nextBy: By | undefined) {
  if (frames.length && nextBy && nextBy !== by) frames[frames.length - 1].ms += PLAYBACK_MS.reply;
}

/** Point names for every point whose piece is about to be taken. */
const doomedOf = (taken: readonly number[] | undefined) => (taken && taken.length ? taken : undefined);

// ---------------------------------------------------------------- Ayo

/** Seeds lifted from the pit, dropped one pit at a time, then any capture. */
export function ayoFrames(prev: AyoState, next: AyoState): PlaybackFrame<AyoState>[] | null {
  const moves = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!moves || moves.length > 4) return null;
  const frames: PlaybackFrame<AyoState>[] = [];
  let pits = prev.pits.slice();
  let stores: [number, number] = [prev.stores[0], prev.stores[1]];
  let lastMoves = prev.lastMoves.slice();
  let plies = prev.plies;
  let yourMoves = prev.moves;
  moves.forEach((m: AyoMove, i) => {
    const side = m.by === 'you' ? 0 : 1;
    plies += 1;
    if (m.by === 'you') yourMoves += 1;
    lastMoves = [...lastMoves, m];
    const frame = (p: number[], s: [number, number], ms: number, doomed?: number[]): PlaybackFrame<AyoState> => ({
      state: { ...prev, ...running, pits: p, stores: s, lastMoves, plies, moves: yourMoves },
      ms,
      by: m.by,
      doomed,
    });
    const seeds = pits[m.pit];
    if (seeds <= 0) throw new Error('empty pit');
    const per = seedMs(seeds);
    const work = pits.slice();
    work[m.pit] = 0;
    frames.push(frame(work.slice(), stores, per));
    let at = m.pit;
    for (let left = seeds; left > 0; ) {
      at = (at + 1) % AYO_PITS;
      if (at === m.pit && prev.skipStart !== false) continue;
      work[at] += 1;
      left -= 1;
      frames.push(frame(work.slice(), stores, per));
    }
    const after = applyAyoMove({ ...ayoPositionOf(prev, side as 0 | 1), pits, stores }, m.pit, prev.variant);
    if (after.captured > 0) {
      const taken = after.pos.pits.map((n, p) => (n === 0 && work[p] > 0 ? p : -1)).filter((p) => p >= 0);
      frames[frames.length - 1].doomed = taken;
      frames[frames.length - 1].ms += PLAYBACK_MS.capture;
      frames.push(frame(after.pos.pits.slice(), after.pos.stores, PLAYBACK_MS.capture));
    }
    pits = after.pos.pits;
    stores = after.pos.stores;
    pauseBeforeReply(frames, m.by, moves[i + 1]?.by);
  });
  if (!sameArray(pits, next.pits) || stores[0] !== next.stores[0] || stores[1] !== next.stores[1]) return null;
  frames.push({ state: next, ms: 0, by: moves[moves.length - 1].by });
  return frames;
}

// ---------------------------------------------------------------- Tsoro (four rows)

/** Seeds lifted and dropped hole by hole round your loop, relaying from full holes, then a capture. */
export function tsoroFrames(prev: Tsoro4State, next: Tsoro4State): PlaybackFrame<Tsoro4State>[] | null {
  const moves = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!moves || moves.length > 4) return null;
  const frames: PlaybackFrame<Tsoro4State>[] = [];
  let holes: [number[], number[]] = [prev.holes[0].slice(), prev.holes[1].slice()];
  let captured: [number, number] = [prev.captured[0], prev.captured[1]];
  let lastMoves = prev.lastMoves.slice();
  let plies = prev.plies;
  let yourMoves = prev.moves;
  moves.forEach((m: Tsoro4Played, i) => {
    const side = m.by === 'you' ? 0 : 1;
    plies += 1;
    if (m.by === 'you') yourMoves += 1;
    lastMoves = [...lastMoves, m];
    const rules = tsoro4Switches(prev);
    const result = sowTsoro4(holes, side, m.hole, rules);
    // Replay the sowing seed by seed; relays continue from where the last seed fell.
    const work: [number[], number[]] = [holes[0].slice(), holes[1].slice()];
    const mine = work[side];
    const steps: Array<[number[], number[]]> = [];
    let at = m.hole;
    // The same loop as the rules' sowing (which allows 60 relays).
    for (let relay = 0; relay <= 60; relay++) {
      let seeds = mine[at];
      const start = at;
      mine[at] = 0;
      steps.push([work[0].slice(), work[1].slice()]);
      while (seeds > 0) {
        at = (at + 1) % TSORO4_LOOP;
        if (at === start) continue;
        mine[at] += 1;
        seeds -= 1;
        steps.push([work[0].slice(), work[1].slice()]);
      }
      if (mine[at] === 1) break;
      if (at >= TSORO4_COLS) {
        const [inner, outer] = tsoro4Opposite(side, at);
        if (work[1 - side][inner] > 0 && work[1 - side][outer] > 0) break;
      }
      if (rules.relay === false) break;
    }
    if (!sameArray(mine, result.holes[side])) throw new Error('sowing replay differs');
    const per = seedMs(steps.length, 2400);
    const s: [number, number] = [captured[0], captured[1]];
    for (const h of steps) frames.push({ state: { ...prev, ...running, holes: h as [number[], number[]], captured: s, lastMoves, plies, moves: yourMoves }, ms: per, by: m.by });
    const after: [number, number] = [captured[0], captured[1]];
    after[side] += result.captured;
    if (result.captured > 0) {
      const last = frames[frames.length - 1];
      // Doomed holes are the opponent's; they are numbered after yours (16 + hole).
      last.doomed = result.from.map((h) => (1 - side) * TSORO4_LOOP + h);
      last.ms += PLAYBACK_MS.capture;
      frames.push({ state: { ...prev, ...running, holes: result.holes, captured: after, lastMoves, plies, moves: yourMoves }, ms: PLAYBACK_MS.capture, by: m.by });
    }
    holes = result.holes;
    captured = after;
    pauseBeforeReply(frames, m.by, moves[i + 1]?.by);
  });
  if (!sameArray(holes[0], next.holes[0]) || !sameArray(holes[1], next.holes[1])) return null;
  frames.push({ state: next, ms: 0, by: moves[moves.length - 1].by });
  return frames;
}

// ---------------------------------------------------------------- Draughts

/** The piece slides square by square along its path; each piece it jumps is taken as it passes. */
export function draughtsFrames(prev: DraughtsState, next: DraughtsState): PlaybackFrame<DraughtsState>[] | null {
  const moves = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!moves || moves.length > 4) return null;
  const frames: PlaybackFrame<DraughtsState>[] = [];
  let board = prev.board.slice();
  const captured: [number, number] = [prev.captured[0], prev.captured[1]];
  let lastMoves = prev.lastMoves.slice();
  let plies = prev.plies;
  let yourMoves = prev.moves;
  moves.forEach((m: DraughtsPlayed, i) => {
    const before = { lastMoves, plies, moves: yourMoves };
    plies += 1;
    if (m.by === 'you') yourMoves += 1;
    lastMoves = [...lastMoves, m];
    const after = { lastMoves, plies, moves: yourMoves };
    const piece = board[m.from];
    if (piece === 0) throw new Error('no piece');
    const work = board.slice();
    let at = m.from;
    const jumps = m.captured.length === m.path.length;
    m.path.forEach((sq, j) => {
      work[at] = 0;
      const final = j === m.path.length - 1;
      work[sq] = (final && m.crowned ? (piece > 0 ? 2 : -2) : piece) as DraughtsPiece;
      const taken = jumps ? m.captured[j] : undefined;
      frames.push({
        // The move counts (and its crowning shows in the events) once its piece lands on the last square.
        state: { ...prev, ...running, board: work.slice(), captured: [captured[0], captured[1]], ...(final ? after : before) },
        ms: PLAYBACK_MS.step + (taken !== undefined ? PLAYBACK_MS.capture : 0),
        by: m.by,
        slide: { from: at, to: sq },
        doomed: taken !== undefined ? [taken] : undefined,
      });
      if (taken !== undefined) {
        work[taken] = 0;
        captured[m.by === 'you' ? 0 : 1] += 1;
      }
      at = sq;
    });
    // Rules that take every jumped piece at the end of the move (and steps with no capture).
    if (!jumps) for (const sq of m.captured) work[sq] = 0;
    if (!jumps && m.captured.length) captured[m.by === 'you' ? 0 : 1] += m.captured.length;
    const expected = applyDraughtsMove(board, m);
    if (!sameArray(work, expected)) throw new Error('move replay differs');
    if (m.captured.length) {
      frames.push({
        state: { ...prev, ...running, board: work.slice(), captured: [captured[0], captured[1]], ...after },
        ms: PLAYBACK_MS.capture,
        by: m.by,
      });
    }
    board = expected;
    pauseBeforeReply(frames, m.by, moves[i + 1]?.by);
  });
  if (!sameArray(board, next.board)) return null;
  const tail = frames[frames.length - 1];
  // The last move's final frame is the real state itself, so its slide still plays.
  if (tail && !moves[moves.length - 1].captured.length) {
    frames[frames.length - 1] = { ...tail, state: next, ms: 0 };
  } else {
    frames.push({ state: next, ms: 0, by: moves[moves.length - 1].by });
  }
  return frames;
}

// ---------------------------------------------------------------- Point boards (Dara, Morabaraba, Tsoro Yematatu)

interface PointStep {
  by: By;
  /** Where the piece came from (a move), or undefined (a piece placed). */
  from?: number;
  to: number;
  /** A piece taken after the move. */
  shot?: number;
}

interface PointGame<S, C extends number> {
  board: (s: S) => readonly C[];
  steps: (prev: S, next: S) => Array<{ step: PointStep; apply: (board: C[]) => C[]; line: (board: C[]) => number[] | undefined }> | null;
  frame: (prev: S, board: C[], done: number, line: number[] | undefined) => S;
}

function pointFrames<S, C extends number>(prev: S, next: S, game: PointGame<S, C>): PlaybackFrame<S>[] | null {
  const steps = game.steps(prev, next);
  if (!steps || !steps.length || steps.length > 4) return null;
  const frames: PlaybackFrame<S>[] = [];
  let board = game.board(prev).slice() as C[];
  steps.forEach(({ step, apply, line }, i) => {
    const side = (step.by === 'you' ? 1 : -1) as C;
    const work = board.slice() as C[];
    if (step.from !== undefined) work[step.from] = 0 as C;
    work[step.to] = side;
    const shotLine = step.shot !== undefined ? line(work) : undefined;
    frames.push({
      state: game.frame(prev, work.slice() as C[], i + 1, shotLine),
      ms: (step.from !== undefined ? PLAYBACK_MS.step : PLAYBACK_MS.note) + (step.shot !== undefined ? PLAYBACK_MS.capture : 0),
      by: step.by,
      slide: step.from !== undefined ? { from: step.from, to: step.to } : undefined,
      doomed: step.shot !== undefined ? [step.shot] : undefined,
    });
    const expected = apply(board);
    if (step.shot !== undefined) {
      work[step.shot] = 0 as C;
      frames.push({ state: game.frame(prev, work.slice() as C[], i + 1, shotLine), ms: PLAYBACK_MS.capture, by: step.by });
    }
    if (!sameArray(work, expected)) throw new Error('move replay differs');
    board = expected;
    pauseBeforeReply(frames, step.by, steps[i + 1]?.step.by);
  });
  if (!sameArray(board, game.board(next))) return null;
  const last = steps[steps.length - 1].step;
  const tail = frames[frames.length - 1];
  if (last.shot === undefined) frames[frames.length - 1] = { ...tail, state: next, ms: 0 };
  else frames.push({ state: next, ms: 0, by: last.by });
  return frames;
}

/** Dara: a piece placed, or slid to a neighbouring point; a row of three then takes a piece. */
export function daraFrames(prev: DaraState, next: DaraState): PlaybackFrame<DaraState>[] | null {
  return pointFrames<DaraState, DaraCell>(prev, next, {
    board: (s) => s.board,
    steps: (p, n) => {
      const moves = newEntries(n.lastMoves, n.plies - p.plies);
      if (!moves) return null;
      return moves.map((m) => {
        const side = m.by === 'you' ? 1 : -1;
        const step: PointStep = m.path.length === 1 ? { by: m.by, to: m.path[0] } : { by: m.by, from: m.path[0], to: m.path[1], shot: m.path[2] };
        return { step, apply: (b: DaraCell[]) => applyDaraMove(b, m.path, side), line: (b: DaraCell[]) => daraLineAt(b, step.to, side) };
      });
    },
    frame: (p, board, done, line) => {
      const moves = newEntries(next.lastMoves, next.plies - p.plies)!.slice(0, done);
      const placed: [number, number] = [p.placed[0], p.placed[1]];
      const captured: [number, number] = [p.captured[0], p.captured[1]];
      for (const m of moves) {
        if (m.path.length === 1) placed[m.by === 'you' ? 0 : 1] += 1;
        if (m.path.length === 3) captured[m.by === 'you' ? 0 : 1] += 1;
      }
      return { ...p, ...running, board, placed, captured, line, plies: p.plies + done, moves: p.moves + moves.filter((m) => m.by === 'you').length, lastMoves: [...p.lastMoves, ...moves] };
    },
  });
}

/** Morabaraba: placing or moving (or flying) a piece; a mill then shoots one. */
export function morabarabaFrames(prev: MoraState, next: MoraState): PlaybackFrame<MoraState>[] | null {
  const moves = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!moves) return null;
  // Whether each move was made while its side was still placing.
  const placing: boolean[] = [];
  const placedSoFar: [number, number] = [prev.placed[0], prev.placed[1]];
  for (const m of moves) {
    const k = m.by === 'you' ? 0 : 1;
    const was = placedSoFar[k] < MORA_PIECES;
    placing.push(was);
    if (was) placedSoFar[k] += 1;
  }
  return pointFrames<MoraState, MoraCell>(prev, next, {
    board: (s) => s.board,
    steps: () =>
      moves.map((m, i) => {
        const side = m.by === 'you' ? 1 : -1;
        const was = placing[i];
        const step: PointStep = was ? { by: m.by, to: m.path[0], shot: m.shot ? m.path[1] : undefined } : { by: m.by, from: m.path[0], to: m.path[1], shot: m.shot ? m.path[2] : undefined };
        return { step, apply: (b: MoraCell[]) => applyMoraMove(b, m.path, side, was), line: (b: MoraCell[]) => moraMillAt(b, step.to, side) };
      }),
    frame: (p, board, done, line) => {
      const made = moves.slice(0, done);
      const placed: [number, number] = [p.placed[0], p.placed[1]];
      const captured: [number, number] = [p.captured[0], p.captured[1]];
      made.forEach((m, i) => {
        if (placing[i]) placed[m.by === 'you' ? 0 : 1] += 1;
        if (m.shot) captured[m.by === 'you' ? 0 : 1] += 1;
      });
      return { ...p, ...running, board, placed, captured, line, plies: p.plies + done, moves: p.moves + made.filter((m) => m.by === 'you').length, lastMoves: [...p.lastMoves, ...made] };
    },
  });
}

/** Tsoro Yematatu: a piece placed, or slid to the empty point. */
export function tsoroYematatuFrames(prev: TsoroState, next: TsoroState): PlaybackFrame<TsoroState>[] | null {
  const moves = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!moves) return null;
  return pointFrames<TsoroState, TsoroCell>(prev, next, {
    board: (s) => s.board,
    steps: () =>
      moves.map((m) => {
        const side = m.by === 'you' ? 1 : -1;
        const step: PointStep = m.path.length === 1 ? { by: m.by, to: m.path[0] } : { by: m.by, from: m.path[0], to: m.path[1] };
        return { step, apply: (b: TsoroCell[]) => applyTsoroMove(b, m.path, side), line: (b: TsoroCell[]) => tsoroLine(b, side) };
      }),
    frame: (p, board, done) => {
      const made = moves.slice(0, done);
      const placed: [number, number] = [p.placed[0], p.placed[1]];
      for (const m of made) if (m.path.length === 1) placed[m.by === 'you' ? 0 : 1] += 1;
      return { ...p, ...running, board, placed, line: undefined, plies: p.plies + done, moves: p.moves + made.filter((m) => m.by === 'you').length, lastMoves: [...p.lastMoves, ...made] };
    },
  });
}

// ---------------------------------------------------------------- Fanorona

/** Each step of a turn slides one point; the pieces it takes are marked, then lifted. */
export function fanoronaFrames(prev: FanoronaState, next: FanoronaState): PlaybackFrame<FanoronaState>[] | null {
  const steps = newEntries(next.lastMoves, next.plies - prev.plies);
  if (!steps || steps.length > 24) return null;
  const frames: PlaybackFrame<FanoronaState>[] = [];
  let board = prev.board.slice();
  const captured: [number, number] = [prev.captured[0], prev.captured[1]];
  let lastMoves = prev.lastMoves.slice();
  steps.forEach((s, i) => {
    lastMoves = [...lastMoves, s];
    const after = applyFanoronaStep(board, { path: [s.from, s.to], dir: 0, taken: s.taken });
    const moved = board.slice() as FanoronaCell[];
    moved[s.to] = moved[s.from];
    moved[s.from] = 0;
    const frame = (b: FanoronaCell[], ms: number, extra: Partial<PlaybackFrame<FanoronaState>> = {}): PlaybackFrame<FanoronaState> => ({
      state: { ...prev, ...running, board: b, captured: [captured[0], captured[1]], chain: null, lastMoves, plies: prev.plies + i + 1, moves: Math.max(prev.moves, s.turn) },
      ms,
      by: s.by,
      ...extra,
    });
    frames.push(frame(moved, PLAYBACK_MS.step + (s.taken.length ? PLAYBACK_MS.capture : 0), { slide: { from: s.from, to: s.to }, doomed: doomedOf(s.taken) }));
    if (s.taken.length) {
      captured[s.by === 'you' ? 0 : 1] += s.taken.length;
      frames.push(frame(after.slice(), PLAYBACK_MS.capture));
    }
    board = after;
    pauseBeforeReply(frames, s.by, steps[i + 1]?.by);
  });
  if (!sameArray(board, next.board)) return null;
  const last = steps[steps.length - 1];
  const tail = frames[frames.length - 1];
  if (!last.taken.length) frames[frames.length - 1] = { ...tail, state: next, ms: 0 };
  else frames.push({ state: next, ms: 0, by: last.by });
  return frames;
}

// ---------------------------------------------------------------- Whot

/** Remove one card from a hand: the card itself, or a hidden card (-1) in another player's view. */
function takeCard(hand: number[], card: number): boolean {
  let i = hand.indexOf(card);
  if (i < 0) i = hand.indexOf(-1);
  if (i < 0) return false;
  hand.splice(i, 1);
  return true;
}

/** Every card played or drawn shows in turn: the card onto the pile, cards into a hand. */
export function whotFrames(prev: WhotState, next: WhotState): PlaybackFrame<WhotState>[] | null {
  const fresh = next.log.filter((e) => e.n > prev.logCount);
  if (!fresh.length || fresh.length !== next.logCount - prev.logCount || next.hands.length !== prev.hands.length) return null;
  const players = prev.hands.length;
  // Cards that came into each hand during the step: what it ends with plus what it played, less what it had.
  const arrivals: number[][] = [];
  for (let p = 0; p < players; p++) {
    const pool = [...next.hands[p], ...fresh.filter((e) => e.by === p && e.kind === 'play' && e.card !== undefined).map((e) => e.card!)];
    for (const c of prev.hands[p]) {
      const i = pool.indexOf(c);
      if (i >= 0) pool.splice(i, 1);
    }
    // Cards played later in the step have to be drawn first.
    const playedLater = new Set(fresh.filter((e) => e.by === p && e.kind === 'play').map((e) => e.card));
    arrivals.push([...pool.filter((c) => playedLater.has(c)), ...pool.filter((c) => !playedLater.has(c))]);
  }
  const hands = prev.hands.map((h) => h.slice());
  let pile = prev.pile.slice();
  let stock = prev.stock.slice();
  let call = prev.call;
  let pending = prev.pending;
  let log = prev.log.slice();
  let played = prev.played;
  const frames: PlaybackFrame<WhotState>[] = [];
  const by = (e: WhotLogEntry): By => (e.by === 0 ? 'you' : 'cpu');
  for (const e of fresh) {
    let ms: number = PLAYBACK_MS.note;
    switch (e.kind) {
      case 'play': {
        if (e.card === undefined || !takeCard(hands[e.by], e.card)) return null;
        pile = [...pile, e.card];
        const card = WHOT_DECK[e.card];
        call = card.shape === 'whot' ? e.call ?? null : null;
        const special = whotSpecial(prev, card.number);
        if (card.shape !== 'whot' && special && (card.number === 2 || card.number === 5)) {
          const base = card.number === 2 ? 2 : 3;
          pending = { number: card.number, count: pending && prev.stackPicks ? pending.count + base : base };
        } else if (!special || (card.number !== 1 && card.number !== 14)) {
          pending = null;
        }
        if (e.by === 0) played += 1;
        ms = PLAYBACK_MS.card;
        break;
      }
      case 'draw':
      case 'pick':
      case 'market': {
        const n = e.count ?? 0;
        if (n > arrivals[e.by].length) return null;
        hands[e.by].push(...arrivals[e.by].splice(0, n));
        stock = stock.slice(0, Math.max(0, stock.length - n));
        if (e.kind !== 'market') pending = null;
        ms = PLAYBACK_MS.card;
        break;
      }
      case 'reshuffle': {
        if (pile.length > 1) {
          stock = [...pile.slice(0, -1), ...stock];
          pile = pile.slice(-1);
        }
        break;
      }
      default:
        break;
    }
    log = [...log, e].slice(-Math.max(next.log.length, 1));
    frames.push({
      state: {
        ...prev,
        ...running,
        winner: undefined,
        hands: hands.map((h) => h.slice()),
        pile,
        stock,
        call,
        pending,
        played,
        log,
        logCount: e.n,
        // Nobody can act while a frame shows; -1 keeps your hand idle.
        turn: e.by >= 0 ? e.by : -1,
      },
      ms,
      by: e.by < 0 ? undefined : by(e),
    });
  }
  // The table must end up as the real one: the same hand sizes and the same top card.
  if (hands.some((h, p) => h.length !== next.hands[p].length)) return null;
  if (pile[pile.length - 1] !== next.pile[next.pile.length - 1]) return null;
  const last = frames[frames.length - 1];
  frames[frames.length - 1] = { ...last, state: next, ms: 0 };
  return frames;
}
