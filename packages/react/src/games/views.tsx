import React, { CSSProperties, PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MemoryMatchState } from '@sagegames/game-memory-match';
import type { QuizState } from '@sagegames/game-quiz-master';
import type { SudokuState } from '@sagegames/game-sudoku';
import type { WordRushState } from '@sagegames/game-word-rush';
import type { WordSearchState } from '@sagegames/game-word-search';
import {
  alpha,
  findEvent,
  formatClock,
  gameAccent,
  GameEvent,
  GameViewProps,
  GridCell,
  MEMORY_CARD_ASPECT,
  memoryEvents,
  quizEvents,
  sudokuEvents,
  useGameEvents,
  useMemoryBoard,
  useQuiz,
  useSage,
  useSlot,
  useSlotStyle,
  useSudoku,
  useWordRush,
  useWordSearch,
  WordDefinitionSlotProps,
  wordRushEvents,
  wordSearchEvents,
  fmt,
  SageLabels,
  useSkin,
  Skin,
  sudokuBox,
  sudokuWash,
} from '@sagegames/react-headless';
import { Body, Button, Chip, FadeSlide, FloatUp, font, gradientCss, Icon, Pop, ProgressBar, Pulse, row, shadowCss, Shake, stack, Stat, Surface, typeStyle, useMotion } from '../ui';
import { Backing, bare } from '../skin';

/** Largest board side on big screens (tablets, desktops); boards also shrink to fit the height. */
const BOARD_MAX = 640;
/** Below this a board stops shrinking to fit the height, and the page scrolls instead. */
export const BOARD_MIN = 240;
/** Width of the side column (stats, pad, buttons) when the board and its controls sit side by side. */
const SIDE_PANEL = 260;
/** Word Rush tiles stay finger-sized without getting huge. */
const WORD_RUSH_MAX = 520;

/** True when a key press belongs to a text field or another widget, not to the game. */
function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]');
}

/**
 * Listen for game keys on the whole page while a game is on screen, so keys keep working after
 * a click on a button. Keys typed into fields, or with Ctrl/Cmd/Alt held, are left alone.
 */
export function useGameKeys(onKey: (e: KeyboardEvent) => boolean | void, active: boolean) {
  const handler = useRef(onKey);
  handler.current = onKey;
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (handler.current(e) === true) e.preventDefault();
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [active]);
}

/**
 * The room a board has on screen: `width` across (capped at `max`), and `height` that is left of
 * the visible screen once everything else (launcher header, stats, controls) is drawn, so the
 * whole game fits without scrolling. `wide` is true on wide, short screens (landscape phones,
 * laptops), where views put their controls beside the board.
 */
export function useBoardRoom<A extends HTMLElement, B extends HTMLElement>(max: number, sidePanel = false) {
  const area = useRef<A>(null);
  const board = useRef<B>(null);
  const [room, setRoom] = useState({ width: 0, height: 0, wide: false });

  useLayoutEffect(() => {
    const el = area.current;
    if (!el || typeof window === 'undefined') return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const a = area.current;
      if (!a) return;
      const areaBox = a.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const wide = sidePanel && areaBox.width >= 560 && viewportHeight < areaBox.width * 0.8;
      const width = Math.floor(Math.min(max, wide ? areaBox.width - SIDE_PANEL - 16 : areaBox.width));
      const root = (a.closest('.sg-root') as HTMLElement | null) ?? a;
      const boardHeight = board.current?.getBoundingClientRect().height ?? 0;
      // Outside this view (launcher header, padding), plus, when stacked, the view's own stats and controls.
      const other = root.getBoundingClientRect().height - areaBox.height + (wide ? 0 : areaBox.height - boardHeight);
      const height = Math.floor(Math.max(0, viewportHeight - other - 12));
      setRoom((prev) => (Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2 && prev.wide === wide ? prev : { width, height, wide }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    const root = el.closest('.sg-root');
    if (root && root !== el) ro?.observe(root);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
    };
  }, [max, sidePanel]);

  return { area, board, ...room };
}

/** Side of a square board in the room: as wide as it can be, but never taller than the room (down to BOARD_MIN). */
function squareSide(room: { width: number; height: number }): number {
  if (!room.width) return 0;
  return Math.max(0, Math.min(room.width, Math.max(BOARD_MIN, room.height)));
}

/** Grid cell under a pointer, from the element's bounding box. */
function cellFromPointer(e: PointerEvent<HTMLElement>, n: number, gapPx = 0): { row: number; col: number; nearCenter: boolean } | null {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const size = (rect.width - gapPx * (n - 1)) / n;
  const pitch = size + gapPx;
  const col = Math.floor(x / pitch);
  const rowIdx = Math.floor(y / pitch);
  if (rowIdx < 0 || col < 0 || rowIdx >= n || col >= n) return null;
  const dx = x - (col * pitch + size / 2);
  const dy = y - (rowIdx * pitch + size / 2);
  return { row: rowIdx, col, nearCenter: Math.hypot(dx, dy) <= size * 0.42 };
}

/** Rendered width of an element, kept up to date. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// ---------------------------------------------------------------- Quiz

export function QuizView({ state, dispatch, elapsedMs, theme, labels, paused }: GameViewProps<QuizState>) {
  const quiz = useQuiz(state, elapsedMs, dispatch);
  const { events, seq } = useGameEvents(state, quizEvents);
  const c = theme.colors;
  const skin = useSkin('game_quiz_001');
  const accent = skin ? c.primary : gameAccent(theme, 'game_quiz_001');
  const lowTime = quiz.remainingMs < 5000 && !!quiz.current;
  const correct = findEvent(events, 'correct');
  const wrong = findEvent(events, 'wrong') ?? findEvent(events, 'timeout');
  // Short screens (landscape phones): answers in two columns so all four fit.
  const [short, setShort] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const check = () => setShort((window.visualViewport?.height ?? window.innerHeight) < 560 && window.innerWidth >= 480);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Keys 1-4 or A-D answer.
  useGameKeys((e) => {
    const options = quiz.current?.options.length ?? 0;
    const k = e.key.toLowerCase();
    const choice = /^[1-9]$/.test(k) ? Number(k) - 1 : /^[a-z]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
    if (choice < 0 || choice >= options) return;
    quiz.answer(choice);
    return true;
  }, !!quiz.current && !paused);

  return (
    <div style={stack(theme.spacing.lg)}>
      <div style={stack(theme.spacing.sm)}>
        <div style={row(8, { justifyContent: 'space-between', alignItems: 'center' })}>
          <div style={row(8, { alignItems: 'center' })}>
            <Chip label={`${labels.question} ${quiz.questionNumber}/${quiz.total}`} color={accent} />
            {state.streak >= 3 && <Chip label={`×${state.streak}`} tone="warning" icon={<Icon name="fire" size={12} />} />}
          </div>
          <Pulse active={lowTime}>
            <span
              style={{ ...row(4, { alignItems: 'center' }), color: lowTime ? c.danger : c.textMuted, fontVariantNumeric: 'tabular-nums', ...typeStyle(theme, theme.typography.caption), fontSize: 14 }}
            >
              <Icon name="clock" size={14} color={lowTime ? c.danger : c.textMuted} />
              {Math.ceil(quiz.remainingMs / 1000)}s
            </span>
          </Pulse>
        </div>
        <ProgressBar fraction={quiz.remainingFraction} color={lowTime ? c.danger : undefined} />
      </div>

      <div style={{ position: 'relative' }}>
        {quiz.feedback && (
          <Shake trigger={wrong ? seq : null}>
            <FadeSlide trigger={state.answers.length} from="top">
              <div
                role="status"
                style={{
                  ...row(8, { alignItems: 'center' }),
                  background: quiz.feedback.correct ? c.success : alpha(c.danger, 0.14),
                  border: `1px solid ${quiz.feedback.correct ? c.success : alpha(c.danger, 0.5)}`,
                  color: quiz.feedback.correct ? '#fff' : c.text,
                  borderRadius: theme.radii.md,
                  padding: '10px 14px',
                  fontSize: 14,
                  ...font(theme, 'medium'),
                }}
              >
                <Icon name={quiz.feedback.correct ? 'check' : 'cross'} size={16} color={quiz.feedback.correct ? '#fff' : c.danger} />
                {quiz.feedback.correct ? labels.correct : `${quiz.feedback.timedOut ? `${labels.timeUp}. ` : ''}${labels.wrongAnswerWas}: ${quiz.feedback.correctAnswer}`}
              </div>
            </FadeSlide>
          </Shake>
        )}
        <FloatUp trigger={correct ? seq : null} text={correct ? `+${correct.points}` : ''} style={{ top: -10 }} />
      </div>

      {quiz.current && !paused && (
        <FadeSlide trigger={state.index} from="right">
          <div style={stack(theme.spacing.md)}>
            <Surface elevation="sm" gradient={[alpha(accent, 0.22), c.surface]} style={skin ? { ...bare, padding: 26 } : { border: `1px solid ${alpha(accent, 0.35)}` }}>
              {skin && <Backing skin={skin} name="screen" />}
              <div style={{ color: skin?.color('print') ?? c.text, ...typeStyle(theme, theme.typography.title), fontSize: 21 }}>{quiz.current.question}</div>
            </Surface>
            <div style={short ? { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: theme.spacing.sm } : stack(theme.spacing.sm)}>
              {quiz.current.options.map((option, i) => (
                <FadeSlide key={`${state.index}-${i}`} from="right" delay={60 * i}>
                  <button
                    type="button"
                    className="sg-press sg-option"
                    data-testid={`quiz-option-${i}`}
                    aria-keyshortcuts={`${i + 1} ${String.fromCharCode(65 + i)}`}
                    onClick={() => quiz.answer(i)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      gap: 12,
                      textAlign: 'left',
                      background: c.surface,
                      color: c.text,
                      border: `1.5px solid ${c.border}`,
                      borderRadius: theme.radii.lg,
                      padding: '14px',
                      fontSize: 16,
                      height: '100%',
                      ['--sg-option-hover' as string]: accent,
                      ...font(theme, 'medium'),
                      ...(skin ? { ...bare, color: skin.color('print') } : null),
                    }}
                  >
                    {skin && <Backing skin={skin} name="answer" />}
                    <span
                      aria-hidden
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        background: skin?.color('badge') ?? alpha(accent, 0.2),
                        color: skin?.color('badgePrint') ?? accent,
                        display: 'inline-grid',
                        placeItems: 'center',
                        fontSize: 14,
                        flex: 'none',
                        ...font(theme, 'bold'),
                      }}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    {option}
                  </button>
                </FadeSlide>
              ))}
            </div>
          </div>
        </FadeSlide>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Memory

export function MemoryView({ state, dispatch, elapsedMs, theme, labels, paused, ended }: GameViewProps<MemoryMatchState>) {
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX);
  const roomHeight = Math.max(BOARD_MIN, room.height);
  const board = useMemoryBoard(state, elapsedMs, dispatch, { aspect: room.width && roomHeight ? room.width / roomHeight : undefined });
  const gap = theme.spacing.sm;
  const rows = Math.ceil(state.cards.length / board.columns);
  // Card width that fits both across and down (cards are 5:6).
  const cardWidth = room.width ? Math.max(0, Math.min((room.width - gap * (board.columns - 1)) / board.columns, ((roomHeight - gap * (rows - 1)) / rows) * MEMORY_CARD_ASPECT)) : 0;
  const boardWidth = cardWidth ? Math.floor(cardWidth * board.columns + gap * (board.columns - 1)) : undefined;
  const { events, seq } = useGameEvents(state, memoryEvents);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin('game_memory_001');
  const accent = skin ? c.primary : gameAccent(theme, 'game_memory_001');
  const match = findEvent(events, 'match');
  const miss = findEvent(events, 'miss');
  const flipMs = motion.reduced ? 0 : Math.max(200, motion.ms('base') + 80);

  return (
    <div ref={room.area} style={stack(theme.spacing.lg, { alignItems: 'center' })}>
      <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
        <Stat label={labels.pairs} value={`${state.matchedPairs}/${state.pairCount}`} align="center" icon="star" />
        <Stat label={labels.moves} value={state.moves} align="center" />
      </div>
      <div ref={room.board} style={{ position: 'relative', width: boardWidth ?? '100%', maxWidth: BOARD_MAX }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${board.columns}, 1fr)`, gap }}>
          {state.cards.map((card, i) => {
            const up = board.isFaceUp(i) && !paused;
            const mismatch = board.isMismatch(i);
            return (
              <MemoryCard
                key={i}
                hiddenLabel={labels.a11yHiddenCard}
                index={i}
                face={card.face}
                up={up}
                matched={card.matched}
                mismatch={mismatch}
                disabled={paused || ended || up}
                shake={miss?.cells.includes(i) ? seq : null}
                pop={match?.cells.includes(i) ? seq : null}
                flipMs={flipMs}
                faceSize={cardWidth ? Math.round(cardWidth * 0.46) : undefined}
                accent={accent}
                skin={skin}
                width={cardWidth}
                theme={theme}
                onFlip={board.flip}
              />
            );
          })}
        </div>
        <FloatUp trigger={match ? seq : null} text={match ? `+${match.points}` : ''} style={{ top: '40%' }} />
      </div>
    </div>
  );
}

/** One memory card. Memoised: it redraws only when its own props change, not on every clock tick. */
const MemoryCard = React.memo(function MemoryCard({
  hiddenLabel,
  index: i,
  face,
  up,
  matched,
  mismatch,
  disabled,
  shake,
  pop,
  flipMs,
  faceSize,
  accent,
  skin,
  width,
  theme,
  onFlip,
}: {
  hiddenLabel: string;
  index: number;
  face: string;
  up: boolean;
  matched: boolean;
  mismatch: boolean;
  disabled: boolean;
  shake: number | null;
  pop: number | null;
  flipMs: number;
  faceSize?: number;
  accent: string;
  skin: Skin | null;
  width: number;
  theme: GameViewProps['theme'];
  onFlip: (i: number) => void;
}) {
  const c = theme.colors;
  const card = { face, matched };
  const height = width / MEMORY_CARD_ASPECT;
  return (
    <Shake trigger={shake}>
      <Pop trigger={pop}>
        <button
          type="button"
          data-testid={`memory-card-${i}`}
          aria-label={up ? card.face : hiddenLabel}
          disabled={disabled}
          onClick={() => onFlip(i)}
          className="sg-press"
          // An explicit colour: browsers grey out disabled buttons, and colour emoji inherit that alpha.
          style={{ display: 'block', width: '100%', aspectRatio: '5 / 6', padding: 0, border: 'none', background: 'none', color: c.text, perspective: 800, cursor: up ? 'default' : 'pointer' }}
        >
          <span
            style={{
              position: 'relative',
              display: 'block',
              width: '100%',
              height: '100%',
              transformStyle: 'preserve-3d',
              transition: `transform ${flipMs}ms cubic-bezier(.3,1.4,.5,1)`,
              transform: up ? 'rotateY(180deg)' : 'none',
            }}
          >
            {/* Back */}
            <span
              style={{
                position: 'absolute',
                inset: 0,
                backfaceVisibility: 'hidden',
                borderRadius: theme.radii.md,
                background: gradientCss([accent, c.primaryAlt]),
                boxShadow: shadowCss(theme, 'md'),
                padding: 5,
                display: 'block',
                ...(skin ? { ...bare, position: 'absolute' } : null),
              }}
            >
              {width > 0 && skin?.behind('back', width, height)}
              <span
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  height: '100%',
                  borderRadius: Math.max(4, theme.radii.md - 4),
                  border: '1.5px solid rgba(255,255,255,.28)',
                  color: 'rgba(255,255,255,.85)',
                  fontSize: faceSize ? Math.round(faceSize * 0.6) : 'clamp(16px, 6vw, 28px)',
                  visibility: skin ? 'hidden' : undefined,
                }}
              >
                ✦
              </span>
            </span>
            {/* Face */}
            <span
              style={{
                position: 'absolute',
                inset: 0,
                backfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
                borderRadius: theme.radii.md,
                display: 'grid',
                placeItems: 'center',
                border: `2px solid ${card.matched ? c.success : mismatch ? c.danger : c.border}`,
                background: card.matched ? alpha(c.success, 0.16) : mismatch ? c.cellConflict : c.surfaceRaised,
                boxShadow: shadowCss(theme, 'sm'),
                fontSize: faceSize ?? 'clamp(26px, 10vw, 48px)',
                ...(skin ? { ...bare, position: 'absolute' } : null),
              }}
            >
              {width > 0 && skin?.behind('face', width, height, { state: card.matched ? 'found' : mismatch ? 'missed' : '' })}
              {up ? card.face : ''}
              {card.matched && (
                <span style={{ position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, background: skin?.color('found') ?? c.success, display: 'grid', placeItems: 'center' }}>
                  <Icon name="check" size={11} color="#fff" />
                </span>
              )}
            </span>
          </span>
        </button>
      </Pop>
    </Shake>
  );
});

// ---------------------------------------------------------------- Sudoku

export function SudokuView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<SudokuState>) {
  const sudoku = useSudoku(state, dispatch);
  const { events, seq } = useGameEvents(state, sudokuEvents);
  const motion = useMotion();
  const c = theme.colors;
  const n = sudoku.size;
  const noteColumns = Math.ceil(Math.sqrt(n));
  const gridRef = useRef<HTMLDivElement>(null);
  const regionLine = alpha(c.text, 0.4);
  const skin = useSkin('game_sudoku_001');
  const frame = skin ? 10 : 2;
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const side = squareSide(room);
  const cellPx = side ? (side - frame * 2) / n : BOARD_MAX / n;
  const box = sudokuBox(sudoku);

  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => sweep.set(cell, Math.min(sweep.get(cell) ?? Infinity, order)));
  });

  // Keyboard, anywhere on the page while the game runs: arrows move, digits enter,
  // Backspace/Delete/0 erase, N toggles notes. Keys keep working after a click on the pad.
  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      sudoku.move(...arrows[e.key]);
      return true;
    }
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) {
      sudoku.input(Number(e.key));
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      sudoku.erase();
      return true;
    }
    if (e.key.toLowerCase() === 'n') {
      sudoku.toggleNotes();
      return true;
    }
  }, !paused && !ended);

  const selectCell = useCallback(
    (cell: number) => {
      sudoku.select(cell);
      gridRef.current?.focus({ preventScroll: true });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sudoku.select]
  );

  const padColumns = room.wide ? Math.min(n, 3) : n <= 6 ? n : Math.ceil(n / 2);
  const padHeight = room.wide && n > 6 ? 48 : 56;
  const controlsWidth = room.wide ? SIDE_PANEL : side || BOARD_MAX;
  const padWidth = (controlsWidth - 8 * (padColumns - 1)) / padColumns;

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
    </div>
  );

  const controls = (
    <>
      <div style={{ width: '100%', maxWidth: controlsWidth, display: 'grid', gridTemplateColumns: `repeat(${padColumns}, 1fr)`, gap: 8 }}>
        {Array.from({ length: n }, (_, d) => {
          const digit = d + 1;
          const left = Math.max(0, n - sudoku.digitCounts[digit]);
          const done = left === 0;
          return (
            <button
              key={digit}
              type="button"
              className="sg-press"
              aria-label={fmt(labels, sudoku.notesMode ? labels.a11yNoteDigit : labels.a11yEnterDigit, { digit })}
              disabled={paused || ended || done}
              onClick={() => sudoku.input(digit)}
              style={{
                height: padHeight,
                borderRadius: theme.radii.md,
                border: `1px solid ${c.border}`,
                background: c.surfaceAlt,
                boxShadow: shadowCss(theme, 'sm'),
                color: sudoku.notesMode ? c.textMuted : c.text,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1.05,
                opacity: done ? 0.35 : 1,
                ...font(theme, 'bold'),
                ...(skin ? { ...bare, color: alpha(skin.color('printed'), sudoku.notesMode ? 0.6 : 1) } : null),
              }}
            >
              {skin?.behind('pad', padWidth, padHeight)}
              <span style={{ fontSize: 22 }}>{digit}</span>
              <span style={{ fontSize: 10, color: skin ? undefined : c.textMuted, ...font(theme, 'medium') }}>{done ? '✓' : left}</span>
            </button>
          );
        })}
      </div>

      <div style={row(theme.spacing.sm, { width: '100%', maxWidth: controlsWidth })}>
        <Button
          compact
          icon="pencil"
          variant={sudoku.notesMode ? 'primary' : 'ghost'}
          label={labels.notes}
          ariaLabel={`${labels.notes}: ${sudoku.notesMode ? 'on' : 'off'}`}
          onClick={sudoku.toggleNotes}
          style={{ flex: 1 }}
        />
        <Button compact icon="erase" variant="ghost" label={labels.erase} onClick={sudoku.erase} disabled={paused || ended} style={{ flex: 1 }} />
        <Button compact icon="bulb" variant="ghost" label={labels.hint} onClick={sudoku.hint} disabled={paused || ended} style={{ flex: 1 }} />
      </div>
    </>
  );

  const boardEl = (
    <div ref={room.board} style={{ width: side || '100%', maxWidth: BOARD_MAX, flex: 'none', padding: frame, borderRadius: theme.radii.md, background: regionLine, boxShadow: shadowCss(theme, 'md'), ...(skin ? bare : null) }}>
      {skin?.behind('board', side || BOARD_MAX, side || BOARD_MAX, { n, bw: box.w, bh: box.h, pad: frame })}
      <div
        ref={gridRef}
        tabIndex={0}
        role="grid"
        aria-label={labels.a11ySudokuBoard}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, background: skin ? undefined : c.border, outline: 'none', borderRadius: Math.max(2, theme.radii.md - 2), overflow: skin ? undefined : 'hidden' }}
      >
        {Array.from({ length: n * n }, (_, i) => {
          const info = sudoku.cell(i);
          return (
            <SudokuCell
              key={i}
              labels={labels}
              index={i}
              n={n}
              value={info.value}
              given={info.given}
              wrong={info.wrong}
              selected={info.selected}
              peer={info.peer}
              sameValue={info.sameValue}
              notesKey={info.notes.join(',')}
              borders={`${+info.borders.top}${+info.borders.right}${+info.borders.bottom}${+info.borders.left}`}
              paused={paused}
              shake={shaken.has(i) ? seq : null}
              pop={popped.has(i) ? seq : null}
              sweepOrder={sweep.has(i) && !motion.reduced ? sweep.get(i)! : null}
              sweepKey={seq}
              cellPx={cellPx}
              noteColumns={noteColumns}
              theme={theme}
              regionLine={regionLine}
              skin={skin}
              onSelect={selectCell}
            />
          );
        })}
      </div>
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center' })}>
        {boardEl}
        <div style={stack(theme.spacing.md, { width: SIDE_PANEL, flex: 'none', alignItems: 'center' })}>
          {stats}
          {controls}
        </div>
      </div>
    );
  }

  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center' })}>
      {stats}
      {boardEl}
      {controls}
    </div>
  );
}

/** One Sudoku cell. Memoised: it redraws only when its own props change, not on every clock tick. */
const SudokuCell = React.memo(function SudokuCell({
  labels,
  index: i,
  n,
  value,
  given,
  wrong,
  selected,
  peer,
  sameValue,
  notesKey,
  borders,
  paused,
  shake,
  pop,
  sweepOrder,
  sweepKey,
  cellPx,
  noteColumns,
  theme,
  regionLine,
  skin,
  onSelect,
}: {
  labels: SageLabels;
  index: number;
  n: number;
  value: number;
  given: boolean;
  wrong: boolean;
  selected: boolean;
  peer: boolean;
  sameValue: boolean;
  /** Notes as "1,4,7" (a string, so equal notes compare equal). */
  notesKey: string;
  /** Thick borders as four 0/1 flags: top, right, bottom, left. */
  borders: string;
  paused: boolean;
  shake: number | null;
  pop: number | null;
  sweepOrder: number | null;
  sweepKey: number;
  cellPx: number;
  noteColumns: number;
  theme: GameViewProps['theme'];
  regionLine: string;
  skin: Skin | null;
  onSelect: (i: number) => void;
}) {
  const c = theme.colors;
  const notes = notesKey ? notesKey.split(',').map(Number) : [];
  const [top, right, bottom, left] = borders.split('').map((b) => b === '1');
  const bg = skin ? sudokuWash(skin, theme, { selected, wrong, sameValue, peer }) : selected ? c.cellSelected : wrong ? c.cellConflict : sameValue ? alpha(c.primary, 0.22) : peer ? c.cellPeer : c.surface;
  const edge = (thick: boolean) => (skin ? 'none' : `${thick ? 2 : 0.5}px solid ${thick ? regionLine : c.border}`);
  // Latest handler without breaking memoisation.
  const select = useRef(onSelect);
  select.current = onSelect;
  return (
    <Shake trigger={shake} style={{ position: 'relative' }}>
      <div
        role="gridcell"
        data-testid={`sudoku-cell-${i}`}
        aria-label={`${fmt(labels, labels.a11yCell, { row: Math.floor(i / n) + 1, col: (i % n) + 1 })}, ${value ? value : labels.a11yEmpty}`}
        aria-selected={selected}
        onClick={() => select.current(i)}
        style={{
          position: 'relative',
          aspectRatio: '1',
          background: bg,
          borderTop: edge(top),
          borderLeft: edge(left),
          borderRight: edge(right),
          borderBottom: edge(bottom),
          boxShadow: selected ? `inset 0 0 0 ${skin ? 3 : 2}px ${c.primary}` : undefined,
          borderRadius: skin ? 5 : undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          userSelect: 'none',
          transition: 'background-color 160ms',
        }}
      >
        {sweepOrder !== null && (
          <span
            key={sweepKey}
            aria-hidden
            style={{ position: 'absolute', inset: 0, background: alpha(c.success, 0.55), opacity: 0, animation: `sg-flash 640ms ease-out ${sweepOrder * 45}ms both`, pointerEvents: 'none' }}
          />
        )}
        {paused ? null : value !== 0 ? (
          <Pop trigger={pop} inline>
            <span
              style={{
                fontSize: Math.max(12, Math.round(cellPx * 0.56)),
                color: skin ? skin.color(wrong ? 'mistake' : given ? 'printed' : 'written') : wrong ? c.danger : given ? c.text : c.primary,
                fontVariantNumeric: 'tabular-nums',
                ...font(theme, given ? 'bold' : 'medium'),
              }}
            >
              {value}
            </span>
          </Pop>
        ) : notes.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${noteColumns}, 1fr)`,
              width: '90%',
              fontSize: Math.max(7, Math.round(cellPx / (noteColumns + 0.6))),
              color: skin ? alpha(skin.color('written'), 0.85) : c.textMuted,
              textAlign: 'center',
              lineHeight: 1.1,
            }}
          >
            {Array.from({ length: n }, (_, d) => (
              <span key={d}>{notes.includes(d + 1) ? d + 1 : ' '}</span>
            ))}
          </div>
        ) : null}
      </div>
    </Shake>
  );
});

// ---------------------------------------------------------------- Word search

/** The default definition popup: a modal dialog (focus trapped, Escape or backdrop to close). */
export function WordDefinitionPopup({ word, definition, note, color, onDismiss }: WordDefinitionSlotProps) {
  const { theme, labels } = useSage();
  const slotStyle = useSlotStyle<CSSProperties>('wordDefinition');
  const dialog = useRef<HTMLDivElement>(null);
  const c = theme.colors;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      } else if (e.key === 'Tab' && dialog.current) {
        // Keep focus inside the dialog.
        const focusable = [...dialog.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')];
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center', padding: theme.spacing.lg }}>
      <div aria-hidden onClick={onDismiss} style={{ position: 'absolute', inset: 0, background: c.overlay, animation: 'sg-fade 160ms ease-out' }} />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sg-word-definition-title"
        aria-describedby="sg-word-definition-body"
        data-testid="word-definition"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 380,
          animation: 'sg-fade-up 200ms ease-out',
        }}
      >
        <Surface tone="raised" elevation="lg" style={stack(theme.spacing.md, { borderTop: `4px solid ${color}`, ...slotStyle })}>
          <div style={row(10, { alignItems: 'center' })}>
            <span aria-hidden style={{ width: 12, height: 12, borderRadius: 6, background: color, flex: 'none' }} />
            <h2 id="sg-word-definition-title" style={{ margin: 0, color: c.text, ...typeStyle(theme, theme.typography.title) }}>
              {word}
            </h2>
          </div>
          <p id="sg-word-definition-body" style={{ margin: 0, color: c.text, ...typeStyle(theme, theme.typography.body) }}>
            {definition}
          </p>
          {note ? <p style={{ margin: 0, color: c.textMuted, ...typeStyle(theme, theme.typography.caption), letterSpacing: 0 }}>{note}</p> : null}
          <Button label={labels.gotIt} onClick={onDismiss} testId="word-definition-dismiss" />
        </Surface>
      </div>
    </div>
  );
}

export function WordSearchView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<WordSearchState>) {
  const ws = useWordSearch(state, dispatch, { readOnly: ended });
  const CustomDefinition = useSlot('WordDefinition');
  const { events, seq } = useGameEvents(state, wordSearchEvents);
  const c = theme.colors;
  const n = state.size;
  const skin = useSkin('game_word_search_001');
  const palette = skin ? ['marker1', 'marker2', 'marker3', 'marker4', 'marker5'].map((name) => skin.color(name)) : c.foundPalette.length ? c.foundPalette : ['#fde68a'];
  // Once the game is over the grid still takes taps, for definitions only (readOnly above).
  const disabled = paused;
  const found = findEvent(events, 'wordFound');
  const preview = [...ws.preview];
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const side = squareSide(room);
  const cellPx = side ? (side - 14) / n : 480 / n;

  // Keyboard play: arrows move a cursor, Enter or Space marks the first and then the last letter, Escape cancels.
  const [cursor, setCursor] = useState<GridCell | null>(null);
  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      const [dr, dc] = arrows[e.key];
      setCursor((cur) => {
        const [r, col] = cur ?? [0, 0];
        return cur ? [Math.min(n - 1, Math.max(0, r + dr)), Math.min(n - 1, Math.max(0, col + dc))] : [0, 0];
      });
      return true;
    }
    if ((e.key === 'Enter' || e.key === ' ') && cursor) {
      ws.pointerDown(cursor);
      ws.pointerUp(cursor);
      return true;
    }
    if (e.key === 'Escape' && ws.anchor) {
      ws.cancel();
      return true;
    }
  }, !disabled);
  const cursorIndex = cursor ? cursor[0] * n + cursor[1] : -1;
  const toCell = (e: PointerEvent<HTMLDivElement>): GridCell | null => {
    const hit = cellFromPointer(e, n);
    return hit ? [hit.row, hit.col] : null;
  };
  const point = (i: number) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });
  const capsule = (from: number, to: number, key: string, color: string, stroke?: string, grow?: boolean) => {
    const a = point(from);
    const b = point(to);
    return (
      <g key={key} style={grow ? { transformOrigin: `${(a.x + b.x) / 2}px ${(a.y + b.y) / 2}px`, animation: 'sg-pop 420ms cubic-bezier(.2,.8,.3,1.2)' } : undefined}>
        {stroke && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={0.84} strokeLinecap="round" />}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={stroke ? 0.74 : 0.8} strokeLinecap="round" />
      </g>
    );
  };

  const extras = (
    <>
      <Body muted center style={{ fontSize: 13 }}>
        {ended ? '' : 'Drag across a word, or click its first and last letters. On a keyboard, use the arrows and Enter.'}
        {ws.hasDefinitions && !paused ? `${ended ? '' : ' '}${labels.definitionHint}.` : ''}
      </Body>
      <div style={row(8, { flexWrap: 'wrap', justifyContent: 'center', maxWidth: 480 })}>
        {state.words.map((w, i) => (
          <Pop key={w.token} trigger={found?.word === i ? seq : null} inline>
            <button
              type="button"
              disabled={!ws.canDefine(i) || paused}
              onClick={() => ws.showDefinition(i)}
              aria-description={ws.canDefine(i) ? labels.definitionA11yHint : undefined}
              title={ws.canDefine(i) ? labels.definitionA11yHint : undefined}
              data-testid={`word-chip-${i}`}
              className={ws.canDefine(i) ? 'sg-press' : undefined}
              style={{
                display: 'inline-block',
                cursor: ws.canDefine(i) ? 'pointer' : 'default',
                font: 'inherit',
                padding: '6px 12px',
                borderRadius: theme.radii.pill,
                background: w.found ? palette[i % palette.length] : c.surfaceAlt,
                border: `1px solid ${w.found ? 'transparent' : c.border}`,
                color: w.found ? '#1f2937' : c.text,
                textDecoration: w.found ? 'line-through' : 'none',
                fontSize: 14,
                ...font(theme, 'medium'),
              }}
            >
              {w.display}
            </button>
          </Pop>
        ))}
      </div>
      {ws.definition &&
        (() => {
          const info: WordDefinitionSlotProps = {
            word: ws.definition.word,
            definition: ws.definition.definition,
            ...(ws.definition.note ? { note: ws.definition.note } : {}),
            color: palette[ws.definition.index % palette.length],
            onDismiss: ws.closeDefinition,
          };
          return CustomDefinition ? <CustomDefinition {...info} /> : <WordDefinitionPopup {...info} />;
        })()}
      {state.skippedWords.length > 0 && (
        <Body muted center style={{ fontSize: 12 }}>
          {labels.skippedWords}: {state.skippedWords.join(', ')}
        </Body>
      )}
    </>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center' })}>
        <Shake trigger={findEvent(events, 'noWord') ? seq : null} style={{ width: side || '100%', maxWidth: BOARD_MAX, flex: 'none' }}>
          <div ref={room.board} style={{ padding: skin ? 7 : 6, background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radii.lg, boxShadow: shadowCss(theme, 'md'), position: 'relative', ...(skin ? bare : null) }}>
            {skin && side ? skin.behind('page', side, side) : null}
            <div
              data-testid="word-search-grid"
              aria-label={fmt(labels, labels.a11yWordSearchGrid, { name: state.categoryName })}
              onPointerDown={(e) => {
                if (disabled) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                if (e.pointerType !== 'mouse' || cursor) setCursor(null);
                const cell = toCell(e);
                if (cell) ws.pointerDown(cell);
              }}
              onPointerMove={(e) => {
                const cell = toCell(e);
                if (cell) ws.pointerMove(cell);
              }}
              onPointerUp={(e) => ws.pointerUp(toCell(e))}
              onPointerCancel={ws.cancel}
              style={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, touchAction: 'none', userSelect: 'none' }}
            >
              {!paused && (
                <svg
                  aria-hidden
                  viewBox={`0 0 ${n} ${n}`}
                  preserveAspectRatio="none"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}
                >
                  {state.words.map((w, i) =>
                    w.found && w.cells.length ? capsule(w.cells[0], w.cells[w.cells.length - 1], w.token, alpha(palette[i % palette.length], skin ? 0.65 : 0.92), undefined, found?.word === i) : null
                  )}
                  {preview.length > 0 && capsule(preview[0], preview[preview.length - 1], 'preview', alpha(c.primary, 0.35), c.primary)}
                </svg>
              )}
              {state.grid.flatMap((letters, r) =>
                letters.map((letter, col) => {
                  const i = r * n + col;
                  return (
                    <LetterCell
                      key={i}
                      letter={paused ? '' : letter}
                      inFound={ws.foundCells.has(i)}
                      selecting={ws.preview.has(i)}
                      cursor={i === cursorIndex}
                      fontPx={Math.max(11, Math.round(cellPx * 0.5))}
                      theme={theme}
                      ink={skin?.color('print')}
                    />
                  );
                })
              )}
            </div>
            <FloatUp trigger={found ? seq : null} text={found ? `+${found.points}` : ''} style={{ top: '45%' }} />
          </div>
        </Shake>
        <div style={stack(theme.spacing.md, { width: SIDE_PANEL, flex: 'none', alignItems: 'center' })}>
          <Stat label={labels.found} value={`${state.foundCount}/${state.words.length}`} align="center" icon="star" />
          {extras}
        </div>
      </div>
    );
  }

  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center' })}>
      <Stat label={labels.found} value={`${state.foundCount}/${state.words.length}`} align="center" icon="star" />
      <Shake trigger={findEvent(events, 'noWord') ? seq : null} style={{ width: side || '100%', maxWidth: BOARD_MAX, flex: 'none' }}>
        <div ref={room.board} style={{ padding: skin ? 7 : 6, background: c.surface, border: `1px solid ${c.border}`, borderRadius: theme.radii.lg, boxShadow: shadowCss(theme, 'md'), position: 'relative', ...(skin ? bare : null) }}>
            {skin && side ? skin.behind('page', side, side) : null}
          <div
            data-testid="word-search-grid"
            aria-label={fmt(labels, labels.a11yWordSearchGrid, { name: state.categoryName })}
            onPointerDown={(e) => {
              if (disabled) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              if (e.pointerType !== 'mouse' || cursor) setCursor(null);
              const cell = toCell(e);
              if (cell) ws.pointerDown(cell);
            }}
            onPointerMove={(e) => {
              const cell = toCell(e);
              if (cell) ws.pointerMove(cell);
            }}
            onPointerUp={(e) => ws.pointerUp(toCell(e))}
            onPointerCancel={ws.cancel}
            style={{ position: 'relative', display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, touchAction: 'none', userSelect: 'none' }}
          >
            {!paused && (
              <svg
                aria-hidden
                viewBox={`0 0 ${n} ${n}`}
                preserveAspectRatio="none"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}
              >
                {state.words.map((w, i) =>
                  w.found && w.cells.length ? capsule(w.cells[0], w.cells[w.cells.length - 1], w.token, alpha(palette[i % palette.length], skin ? 0.65 : 0.92), undefined, found?.word === i) : null
                )}
                {preview.length > 0 && capsule(preview[0], preview[preview.length - 1], 'preview', alpha(c.primary, 0.35), c.primary)}
              </svg>
            )}
            {state.grid.flatMap((letters, r) =>
              letters.map((letter, col) => {
                const i = r * n + col;
                return (
                  <LetterCell
                    key={i}
                    letter={paused ? '' : letter}
                    inFound={ws.foundCells.has(i)}
                    selecting={ws.preview.has(i)}
                    cursor={i === cursorIndex}
                    fontPx={Math.max(11, Math.round(cellPx * 0.5))}
                    theme={theme}
                    ink={skin?.color('print')}
                  />
                );
              })
            )}
          </div>
          <FloatUp trigger={found ? seq : null} text={found ? `+${found.points}` : ''} style={{ top: '45%' }} />
        </div>
      </Shake>
      {extras}
    </div>
  );
}

/** One letter of the word search grid. Memoised: it redraws only when its own look changes. */
const LetterCell = React.memo(function LetterCell({
  letter,
  inFound,
  selecting,
  cursor,
  fontPx,
  theme,
  ink,
}: {
  letter: string;
  inFound: boolean;
  selecting: boolean;
  cursor: boolean;
  fontPx: number;
  theme: GameViewProps['theme'];
  /** The colour of the letters, when a skin sets it. */
  ink?: string;
}) {
  const c = theme.colors;
  return (
    <div
      style={{
        position: 'relative',
        aspectRatio: '1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: ink ?? (inFound && !selecting ? '#1f2937' : c.text),
        fontSize: fontPx,
        borderRadius: 6,
        boxShadow: cursor ? `inset 0 0 0 2px ${c.focus}` : undefined,
        ...font(theme, selecting || inFound ? 'bold' : 'medium'),
      }}
    >
      {letter}
    </div>
  );
});

// ---------------------------------------------------------------- Word rush

export function WordRushView({ state, dispatch, elapsedMs, theme, labels, paused, ended }: GameViewProps<WordRushState>) {
  const rush = useWordRush(state, elapsedMs, dispatch);
  const { events, seq } = useGameEvents(state, wordRushEvents);
  const c = theme.colors;
  const skin = useSkin('game_word_001');
  const accent = skin ? c.primary : gameAccent(theme, 'game_word_001');
  const n = state.size;
  const GAP = 8;
  const drag = useRef<{ start: number | null; dragging: boolean }>({ start: null, dragging: false });
  const [gridRef, gridWidth] = useWidth<HTMLDivElement>();
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(WORD_RUSH_MAX, true);
  const side = squareSide(room);
  const [nudge, setNudge] = useState(0);

  // Keyboard: type letters along touching tiles, Backspace removes one, Enter submits, Escape clears.
  useGameKeys(
    (e) => {
      if (/^[a-zA-Z]$/.test(e.key)) {
        if (!rush.typeLetter(e.key)) setNudge((k) => k + 1);
        return true;
      }
      if (e.key === 'Backspace') {
        rush.backspace();
        return true;
      }
      if (e.key === 'Enter') {
        if (rush.canSubmit) rush.submit();
        return true;
      }
      if (e.key === 'Escape') {
        rush.clear();
        return true;
      }
    },
    !(paused || ended)
  );
  const disabled = paused || ended;
  const lowTime = rush.remainingMs < 10_000 && !ended;
  const reasons: Record<string, string> = { not_adjacent: labels.notAdjacent, too_short: labels.tooShort, not_a_word: labels.notAWord, already_found: labels.alreadyFound };
  const last = state.last;
  const scored = findEvent(events, 'wordScored');
  const rejected = findEvent(events, 'wordRejected');
  const tile = gridWidth ? (gridWidth - GAP * (n - 1)) / n : 0;
  const centre = (i: number) => ({ x: (i % n) * (tile + GAP) + tile / 2, y: Math.floor(i / n) * (tile + GAP) + tile / 2 });

  const statsEl = (
    <div style={stack(theme.spacing.sm, { alignSelf: 'stretch' })}>
      <div style={row(0, { justifyContent: 'space-between', alignItems: 'flex-end' })}>
        <Stat label={labels.words} value={state.found.length} icon="star" />
        <Pulse active={lowTime}>
          <Stat label={labels.time} value={formatClock(rush.remainingMs)} align="right" icon="clock" />
        </Pulse>
      </div>
      <ProgressBar fraction={rush.remainingMs / state.durationMs} color={lowTime ? c.danger : undefined} />
    </div>
  );

  const wordEl = (
    <Shake trigger={rejected ? seq : nudge || null} style={{ alignSelf: 'stretch', position: 'relative' }}>
      <div
        role="status"
        style={{
          minHeight: 52,
          borderRadius: theme.radii.lg,
          background: rush.word ? alpha(accent, 0.16) : c.surfaceAlt,
          border: `1px solid ${rush.word ? alpha(accent, 0.5) : c.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '0 12px',
        }}
      >
        {rush.word ? (
          <span style={{ color: c.text, fontSize: 26, letterSpacing: 4, ...font(theme, 'bold') }}>{rush.word}</span>
        ) : last ? (
          <>
            <Icon name={last.rejected ? 'cross' : 'check'} size={15} color={last.rejected ? c.danger : c.success} />
            <span style={{ color: last.rejected ? c.danger : c.success, fontSize: 15, ...font(theme, 'medium') }}>
              {last.rejected ? `${last.word ? `${last.word.toUpperCase()}: ` : ''}${reasons[last.rejected]}` : `${last.word.toUpperCase()} +${last.points}`}
            </span>
          </>
        ) : (
          <span style={{ color: c.textMuted, fontSize: 14, textAlign: 'center' }}>Drag through touching letters, click them, or type</span>
        )}
      </div>
      <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} style={{ top: -12 }} />
    </Shake>
  );

  const boardEl = (
    <div ref={room.board} style={{ width: side || '100%', maxWidth: WORD_RUSH_MAX, flex: 'none', ...(skin ? { ...bare, padding: 14, boxSizing: 'border-box' } : null) }}>
      {skin && side ? skin.behind('tray', side, side) : null}
      <div
        ref={gridRef}
        data-testid="word-rush-grid"
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const hit = cellFromPointer(e, n, GAP);
          const t = hit ? hit.row * n + hit.col : null;
          drag.current = { start: t, dragging: false };
          if (t !== null) rush.tap(t);
        }}
        onPointerMove={(e) => {
          const { start } = drag.current;
          const hit = cellFromPointer(e, n, GAP);
          if (start === null || !hit || !hit.nearCenter) return;
          const t = hit.row * n + hit.col;
          if (!drag.current.dragging && t !== start) {
            drag.current.dragging = true;
            rush.beginPath(start);
          }
          if (drag.current.dragging) rush.extendTo(t);
        }}
        onPointerUp={() => {
          if (drag.current.dragging) rush.submit();
          drag.current = { start: null, dragging: false };
        }}
        onPointerCancel={() => {
          // The browser took the touch (an edge swipe, a call): drop the half-built word.
          if (drag.current.dragging) rush.clear();
          drag.current = { start: null, dragging: false };
        }}
        style={{ position: 'relative', width: '100%', display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gap: GAP, touchAction: 'none', userSelect: 'none' }}
      >
        {state.grid.map((face, i) => {
          const inPath = rush.path.includes(i);
          const isLast = rush.path[rush.path.length - 1] === i;
          return (
            <Pop key={i} trigger={isLast ? rush.path.length : null}>
              <div
                style={{
                  aspectRatio: '1',
                  borderRadius: theme.radii.md,
                  background: inPath ? gradientCss(theme.gradients.primary) : c.surfaceRaised,
                  border: `1px solid ${inPath ? 'transparent' : c.border}`,
                  borderBottom: inPath ? '1px solid transparent' : `4px solid ${alpha(c.text, 0.18)}`,
                  boxShadow: `${shadowCss(theme, inPath ? 'md' : 'sm')}${isLast ? `, 0 0 0 3px ${c.primaryAlt}` : ''}`,
                  color: inPath ? c.onPrimary : c.text,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: tile ? Math.round(tile * (face.length > 1 ? 0.36 : 0.46)) : face.length > 1 ? 'clamp(16px, 7vw, 30px)' : 'clamp(20px, 9vw, 40px)',
                  cursor: 'pointer',
                  transition: 'background 120ms, transform 120ms',
                  ...font(theme, 'bold'),
                  ...(skin ? { ...bare, borderBottom: 'none', color: skin.color(inPath ? 'pickedPrint' : 'print') } : null),
                }}
              >
                {skin && tile ? skin.behind('cube', tile, tile, { on: inPath }) : null}
                {paused ? '' : face === 'QU' ? 'Qu' : face}
              </div>
            </Pop>
          );
        })}
        {tile > 0 && rush.path.length > 1 && (
          <svg aria-hidden width={gridWidth} height={gridWidth} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <polyline
              points={rush.path.map((i) => `${centre(i).x},${centre(i).y}`).join(' ')}
              fill="none"
              stroke={alpha(skin ? skin.color('trail') : c.onPrimary, 0.55)}
              strokeWidth={Math.max(6, tile * 0.16)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );

  const actionsEl = (
    <div style={row(theme.spacing.sm, { width: '100%', maxWidth: room.wide ? SIDE_PANEL : side || WORD_RUSH_MAX })}>
      <Button variant="ghost" icon="erase" label={labels.clear} onClick={rush.clear} disabled={!rush.path.length} style={{ flex: 1 }} />
      <Button label={labels.submitWord} icon="check" onClick={rush.submit} disabled={!rush.canSubmit || disabled} style={{ flex: 2 }} />
    </div>
  );

  const foundEl = state.found.length > 0 && (
    <div style={row(6, { flexWrap: 'wrap', alignSelf: 'stretch' })}>
      {state.found
        .slice()
        .reverse()
        .map((w, k) => (
          <span
            key={w}
            style={{
              padding: '5px 10px',
              borderRadius: theme.radii.pill,
              background: k === 0 ? alpha(c.success, 0.2) : c.surfaceAlt,
              border: `1px solid ${k === 0 ? alpha(c.success, 0.5) : c.border}`,
              color: c.text,
              fontSize: 13,
              animation: k === 0 ? 'sg-fade-from-left 260ms ease-out both' : undefined,
              ...font(theme, 'medium'),
            }}
          >
            {w.toUpperCase()}
          </span>
        ))}
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center' })}>
        {boardEl}
        <div style={stack(theme.spacing.md, { width: SIDE_PANEL, flex: 'none' })}>
          {statsEl}
          {wordEl}
          {actionsEl}
          {foundEl}
        </div>
      </div>
    );
  }

  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center' })}>
      {statsEl}
      {wordEl}
      {boardEl}
      {actionsEl}
      {foundEl}
    </div>
  );
}
