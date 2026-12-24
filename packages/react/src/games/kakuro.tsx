import React, { useCallback, useRef, useState } from 'react';
import { KAKURO_GAME_ID, KakuroState } from '@sagegames/game-kakuro';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameEvent,
  GameViewProps,
  kakuroCandidates,
  kakuroCellName,
  kakuroClues,
  kakuroEvents,
  kakuroFirstCell,
  kakuroNotes,
  kakuroRunCombos,
  kakuroStatus,
  kakuroStep,
  kakuroWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 600;
const SIDE = 260;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function KakuroView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<KakuroState>) {
  const t = kakuroWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(KAKURO_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, KAKURO_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, kakuroEvents, 'move');
  const [selected, setSelected] = useState(() => kakuroFirstCell(state));
  const [notesMode, setNotesMode] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const off = !!paused || !!ended || state.completed;
  const cell = state.white[selected] ? selected : kakuroFirstCell(state);

  const input = useCallback(
    (digit: number) => {
      if (off) return;
      if (notesMode && !state.values[cell]) dispatch('NOTE', { cell, value: digit });
      else dispatch('ENTER', { cell, value: digit });
    },
    [off, notesMode, cell, state.values, dispatch]
  );
  const erase = () => !off && dispatch('ERASE', { cell });
  const hint = () => !off && dispatch('HINT', { cell });

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      setSelected(kakuroStep(state, cell, ...arrows[e.key]));
      return true;
    }
    if (/^[1-9]$/.test(e.key)) {
      input(Number(e.key));
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      erase();
      return true;
    }
    if (e.key.toLowerCase() === 'n') {
      setNotesMode((m) => !m);
      return true;
    }
  }, !paused && !ended);

  const select = useCallback((i: number) => {
    setSelected(i);
    gridRef.current?.focus({ preventScroll: true });
  }, []);

  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((i, order) => sweep.set(i, Math.min(sweep.get(i) ?? Infinity, order)));
  });
  const solved = findEvent(events, 'solved');

  const wide = room.wide;
  const fitByHeight = room.height ? (Math.max(BOARD_MIN, room.height) / state.rows) * state.cols : Infinity;
  const width = room.width ? Math.floor(Math.min(room.width, fitByHeight)) : 0;
  const frame = skin ? 9 : 3;
  const cellPx = width ? (width - frame * 2) / state.cols : BOARD_MAX / state.cols;
  const clues = kakuroClues(state);
  const squares = clues.map((_, i) => i);
  const drawing = { n: state.cols, pad: frame, walls: squares.filter((i) => !state.white[i]).join(' '), clues: squares.filter((i) => clues[i].across > 0 || clues[i].down > 0).join(' ') };
  const inRun = new Set<number>();
  for (const k of [state.acrossRun[cell], state.downRun[cell]]) if (k >= 0) state.runs[k].cells.forEach((i) => inRun.add(i));
  const fits = state.showCombos ? new Set(kakuroCandidates(state, cell)) : null;
  const dark = mix(c.text, accent, 0.28);

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
      <Stat label={labels.score} value={Math.max(0, state.score)} align="center" />
    </div>
  );
  const statusEl = (
    <div
      aria-live="polite"
      style={{ ...typeStyle(theme, theme.typography.body), textAlign: 'center', color: state.completed ? c.success : state.lastCell >= 0 && state.wrong[state.lastCell] ? c.danger : c.textMuted }}
    >
      {kakuroStatus(state, labels)}
    </div>
  );

  const combos =
    state.showCombos && !state.completed ? (
      <div data-testid="kakuro-combos" style={stack(4, { alignSelf: 'stretch' })}>
        {([['across', state.acrossRun[cell]], ['down', state.downRun[cell]]] as const).map(([dir, k]) => {
          if (k < 0) return null;
          const run = state.runs[k];
          const sets = kakuroRunCombos(state, k);
          return (
            <div key={dir} style={row(6, { alignItems: 'baseline', flexWrap: 'wrap', ...typeStyle(theme, theme.typography.caption) })}>
              <span style={{ color: c.textMuted, ...font(theme, 'bold') }}>
                {dir === 'across' ? t.across : t.down} {fmt(labels, t.combos, { sum: run.sum, n: run.cells.length })}:
              </span>
              {sets.length ? (
                sets.slice(0, 8).map((set) => (
                  <span key={set.join('')} style={{ padding: '0 6px', borderRadius: 6, background: alpha(accent, 0.16), color: c.text, fontVariantNumeric: 'tabular-nums' }}>
                    {set.join(' ')}
                  </span>
                ))
              ) : (
                <span style={{ color: c.danger }}>{t.noCombos}</span>
              )}
              {sets.length > 8 && <span style={{ color: c.textMuted }}>…</span>}
            </div>
          );
        })}
      </div>
    ) : null;

  const controlsWidth = wide ? SIDE : width || BOARD_MAX;
  const padWidth = (controlsWidth - 8 * (wide ? 2 : 4)) / (wide ? 3 : 5);
  const controls = (
    <>
      <div style={{ width: '100%', maxWidth: controlsWidth, display: 'grid', gridTemplateColumns: `repeat(${wide ? 3 : 5}, 1fr)`, gap: 8 }}>
        {DIGITS.map((digit) => {
          const dim = fits !== null && !fits.has(digit);
          return (
            <button
              key={digit}
              type="button"
              className="sg-press"
              aria-label={fmt(labels, notesMode ? labels.a11yNoteDigit : labels.a11yEnterDigit, { digit })}
              disabled={off}
              onClick={() => input(digit)}
              style={{
                height: 48,
                borderRadius: theme.radii.md,
                border: `1px solid ${fits?.has(digit) ? accent : c.border}`,
                background: fits?.has(digit) ? alpha(accent, 0.14) : c.surfaceAlt,
                boxShadow: shadowCss(theme, 'sm'),
                color: notesMode ? c.textMuted : c.text,
                fontSize: 22,
                opacity: dim ? 0.4 : 1,
                ...font(theme, 'bold'),
                ...(skin ? { ...bare, color: alpha(skin.color('printed'), notesMode ? 0.6 : 1), boxShadow: fits?.has(digit) ? `inset 0 0 0 2px ${skin.color('chosen')}` : undefined } : null),
              }}
            >
              {skin?.behind('pad', padWidth, 48)}
              {digit}
            </button>
          );
        })}
      </div>
      <div style={row(theme.spacing.sm, { width: '100%', maxWidth: controlsWidth })}>
        <Button
          compact
          icon="pencil"
          variant={notesMode ? 'primary' : 'ghost'}
          label={labels.notes}
          ariaLabel={`${labels.notes}: ${notesMode ? 'on' : 'off'}`}
          onClick={() => setNotesMode((m) => !m)}
          disabled={off}
          style={{ flex: 1 }}
        />
        <Button compact icon="erase" variant="ghost" label={labels.erase} onClick={erase} disabled={off} style={{ flex: 1 }} />
        <Button compact icon="bulb" variant="ghost" label={labels.hint} onClick={hint} disabled={off} style={{ flex: 1 }} />
      </div>
    </>
  );

  const board = width ? (
    <div ref={room.board} style={{ position: 'relative', flex: 'none', padding: frame, borderRadius: theme.radii.md, background: dark, boxShadow: shadowCss(theme, 'md'), ...(skin ? bare : null) }}>
      {skin?.behind('board', cellPx * state.cols + frame * 2, cellPx * state.rows + frame * 2, drawing)}
      <div
        ref={gridRef}
        role="grid"
        tabIndex={0}
        aria-label={fmt(labels, t.board, { rows: state.rows, cols: state.cols })}
        data-testid="kakuro"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${state.cols}, ${cellPx}px)`, gridAutoRows: `${cellPx}px`, outline: 'none', userSelect: 'none', gap: 0 }}
      >
        {Array.from({ length: state.rows * state.cols }, (_, i) => (
          <KakuroCell
            key={i}
            index={i}
            theme={theme}
            accent={accent}
            dark={dark}
            skin={skin}
            cellPx={cellPx}
            white={state.white[i]}
            across={clues[i].across}
            down={clues[i].down}
            value={state.values[i]}
            notesKey={kakuroNotes(state.notes[i]).join('')}
            wrong={state.wrong[i]}
            selected={i === cell && !off}
            inRun={!off && inRun.has(i)}
            name={kakuroCellName(state, i, labels)}
            paused={!!paused}
            pop={popped.has(i) ? seq : null}
            shake={shaken.has(i) ? seq : null}
            sweepOrder={sweep.has(i) && !motion.reduced ? sweep.get(i)! : null}
            sweepKey={seq}
            onSelect={select}
          />
        ))}
      </div>
      <Confetti fire={solved ? seq : null} />
    </div>
  ) : (
    <div ref={room.board} />
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none', alignItems: 'center' })}>
          {stats}
          {statusEl}
          {combos}
          {controls}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: 'center' }}>{t.keys}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {combos}
      {controls}
    </div>
  );
}

/** One square: a clue square or a white cell. Memoised on plain values. */
const KakuroCell = React.memo(function KakuroCell({
  index,
  theme,
  accent,
  dark,
  skin,
  cellPx,
  white,
  across,
  down,
  value,
  notesKey,
  wrong,
  selected,
  inRun,
  name,
  paused,
  pop,
  shake,
  sweepOrder,
  sweepKey,
  onSelect,
}: {
  index: number;
  theme: SageTheme;
  accent: string;
  dark: string;
  skin: Skin | null;
  cellPx: number;
  white: boolean;
  across: number;
  down: number;
  value: number;
  /** Notes as "137" (digits only). */
  notesKey: string;
  wrong: boolean;
  selected: boolean;
  inRun: boolean;
  name: string;
  paused: boolean;
  pop: number | null;
  shake: number | null;
  sweepOrder: number | null;
  sweepKey: number;
  onSelect: (cell: number) => void;
}) {
  const c = theme.colors;
  const clueFont = Math.max(8, Math.round(cellPx * 0.27));
  if (!white) {
    return (
      <div role="gridcell" aria-label={name} data-testid={`kakuro-cell-${index}`} style={{ position: 'relative', background: skin ? undefined : dark, border: skin ? undefined : `0.5px solid ${alpha(c.text, 0.25)}` }}>
        {(across > 0 || down > 0) && (
          <>
            {!skin && <svg width="100%" height="100%" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden style={{ position: 'absolute', inset: 0 }}>
              <path d="M0 0L10 10" stroke={alpha('#ffffff', 0.45)} strokeWidth={0.35} />
            </svg>}
            {across > 0 && <span style={{ position: 'absolute', top: '6%', right: '10%', fontSize: clueFont, color: skin?.color('clue') ?? '#ffffff', lineHeight: 1, ...font(theme, 'bold') }}>{across}</span>}
            {down > 0 && <span style={{ position: 'absolute', bottom: '6%', left: '10%', fontSize: clueFont, color: skin?.color('clue') ?? '#ffffff', lineHeight: 1, ...font(theme, 'bold') }}>{down}</span>}
          </>
        )}
      </div>
    );
  }
  const notes = notesKey.split('').map(Number);
  const bg = skin ? alpha(skin.color(wrong ? 'mistake' : 'chosen'), wrong || selected ? 0.34 : inRun ? 0.15 : 0) : wrong ? c.cellConflict : selected ? mix(c.surface, accent, 0.36) : inRun ? mix(c.surface, accent, 0.12) : c.surface;
  return (
    <Shake trigger={shake} style={{ position: 'relative' }}>
      <div
        role="gridcell"
        aria-label={name}
        aria-selected={selected}
        data-testid={`kakuro-cell-${index}`}
        onClick={() => onSelect(index)}
        style={{
          position: 'relative',
          width: cellPx,
          height: cellPx,
          background: bg,
          border: skin ? undefined : `0.5px solid ${alpha(c.text, 0.25)}`,
          borderRadius: skin ? 4 : undefined,
          boxShadow: selected ? (skin ? `inset 0 0 0 3px ${skin.color('chosen')}` : `inset 0 0 0 2px ${c.focus}`) : undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'background-color 160ms',
        }}
      >
        {sweepOrder !== null && (
          <span
            key={sweepKey}
            aria-hidden
            style={{ position: 'absolute', inset: 0, background: alpha(c.success, 0.5), opacity: 0, animation: `sg-flash 600ms ease-out ${sweepOrder * 50}ms both`, pointerEvents: 'none' }}
          />
        )}
        {paused ? null : value ? (
          <Pop trigger={pop} inline>
            <span style={{ fontSize: Math.max(12, Math.round(cellPx * 0.55)), color: skin ? skin.color(wrong ? 'mistake' : 'printed') : wrong ? c.danger : c.text, fontVariantNumeric: 'tabular-nums', ...font(theme, 'bold') }}>{value}</span>
          </Pop>
        ) : notes.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', width: '88%', fontSize: Math.max(7, Math.round(cellPx * 0.24)), color: skin ? alpha(skin.color('printed'), 0.75) : c.textMuted, textAlign: 'center', lineHeight: 1.05 }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <span key={d}>{notes.includes(d) ? d : ' '}</span>
            ))}
          </div>
        ) : null}
      </div>
    </Shake>
  );
});
