import React, { useCallback, useRef, useState } from 'react';
import { MATH_CAGE_GAME_ID, MathCageState } from '@sagegames/game-math-cage';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameEvent,
  GameViewProps,
  mathCageAnchor,
  mathCageCellName,
  mathCageColors,
  mathCageEvents,
  mathCageLabel,
  mathCageNotes,
  mathCageRemaining,
  mathCageStatus,
  mathCageStep,
  mathCageTint,
  mathCageWalls,
  mathCageWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 560;
const SIDE = 260;

export function MathCageView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<MathCageState>) {
  const t = mathCageWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const n = state.size;
  const skin = useSkin(MATH_CAGE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, MATH_CAGE_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, mathCageEvents, 'move');
  const [selected, setSelected] = useState(0);
  const [notesMode, setNotesMode] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const off = !!paused || !!ended || state.completed;

  const input = useCallback(
    (digit: number) => {
      if (off) return;
      if (notesMode && !state.values[selected]) dispatch('NOTE', { cell: selected, value: digit });
      else dispatch('ENTER', { cell: selected, value: digit });
    },
    [off, notesMode, selected, state.values, dispatch]
  );
  const erase = () => !off && dispatch('ERASE', { cell: selected });
  const hint = () => !off && dispatch('HINT', { cell: selected });

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      setSelected((cell) => mathCageStep(n, cell, ...arrows[e.key]));
      return true;
    }
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) {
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

  const select = useCallback((cell: number) => {
    setSelected(cell);
    gridRef.current?.focus({ preventScroll: true });
  }, []);

  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => sweep.set(cell, Math.min(sweep.get(cell) ?? Infinity, order)));
  });
  const solved = findEvent(events, 'solved');

  const side = room.width ? Math.max(0, Math.min(room.width, Math.max(BOARD_MIN, room.height))) : 0;
  const frame = skin ? 12 : 4;
  const cellPx = side ? (side - frame * 2) / n : BOARD_MAX / n;
  const colors = mathCageColors(state);
  const cells = state.cageOf.map((k, i) => {
    const w = mathCageWalls(state, i);
    return `${(colors[k] % 4) + 1}${+w.top}${+w.right}${+w.bottom}${+w.left}`;
  }).join(' ');
  const remaining = mathCageRemaining(state);
  const wall = mix(c.text, accent, 0.35);
  const wide = room.wide;
  const selR = Math.floor(selected / n);
  const selC = selected % n;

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
      style={{
        ...typeStyle(theme, theme.typography.body),
        color: state.completed ? c.success : state.lastCell >= 0 && state.wrong[state.lastCell] ? c.danger : c.textMuted,
        textAlign: 'center',
      }}
    >
      {mathCageStatus(state, labels)}
    </div>
  );

  const controlsWidth = wide ? SIDE : side || BOARD_MAX;
  const padWidth = (controlsWidth - 8 * ((wide ? 3 : n) - 1)) / (wide ? 3 : n);
  const controls = (
    <>
      <div style={{ width: '100%', maxWidth: controlsWidth, display: 'grid', gridTemplateColumns: `repeat(${wide ? 3 : n}, 1fr)`, gap: 8 }}>
        {Array.from({ length: n }, (_, d) => {
          const digit = d + 1;
          const left = Math.max(0, remaining[digit]);
          return (
            <button
              key={digit}
              type="button"
              className="sg-press"
              aria-label={fmt(labels, notesMode ? labels.a11yNoteDigit : labels.a11yEnterDigit, { digit })}
              disabled={off}
              onClick={() => input(digit)}
              style={{
                height: 54,
                borderRadius: theme.radii.md,
                border: `1px solid ${c.border}`,
                background: c.surfaceAlt,
                boxShadow: shadowCss(theme, 'sm'),
                color: notesMode ? c.textMuted : c.text,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1.05,
                opacity: left === 0 ? 0.4 : 1,
                ...font(theme, 'bold'),
                ...(skin ? { ...bare, color: alpha(skin.color('padPrint'), notesMode ? 0.6 : 1) } : null),
              }}
            >
              {skin?.behind('pad', padWidth, 54)}
              <span style={{ fontSize: 22 }}>{digit}</span>
              <span style={{ fontSize: 10, color: skin ? undefined : c.textMuted, ...font(theme, 'medium') }}>{left === 0 ? '✓' : left}</span>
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

  const board = (
    <div
      ref={room.board}
      style={{ position: 'relative', width: side || '100%', maxWidth: BOARD_MAX, flex: 'none', padding: frame, borderRadius: theme.radii.md, background: wall, boxShadow: shadowCss(theme, 'md'), ...(skin ? bare : null) }}
    >
      {skin?.behind('board', side || BOARD_MAX, side || BOARD_MAX, { n, pad: frame, cells })}
      <div
        ref={gridRef}
        role="grid"
        tabIndex={0}
        aria-label={fmt(labels, t.board, { size: n })}
        data-testid="math-cage"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, outline: 'none', borderRadius: Math.max(2, theme.radii.md - 3), overflow: 'hidden', userSelect: 'none' }}
      >
        {Array.from({ length: n * n }, (_, i) => {
          const k = state.cageOf[i];
          const cage = state.cages[k];
          const w = mathCageWalls(state, i);
          const r = Math.floor(i / n);
          const col = i % n;
          return (
            <CageCell
              key={i}
              index={i}
              theme={theme}
              cellPx={cellPx}
              n={n}
              value={state.values[i]}
              notesKey={mathCageNotes(state.notes[i], n).join(',')}
              wrong={state.wrong[i]}
              selected={selected === i && !off}
              peer={!off && (r === selR || col === selC)}
              tint={skin ? skin.color(`cage${(colors[k] % 4) + 1}`) : mathCageTint(theme, accent, colors[k])}
              skin={skin}
              wall={wall}
              walls={`${+w.top}${+w.right}${+w.bottom}${+w.left}`}
              tag={mathCageAnchor(cage) === i ? mathCageLabel(cage) : ''}
              name={mathCageCellName(state, i, labels)}
              paused={!!paused}
              pop={popped.has(i) ? seq : null}
              shake={shaken.has(i) ? seq : null}
              sweepOrder={sweep.has(i) && !motion.reduced ? sweep.get(i)! : null}
              sweepKey={seq}
              onSelect={select}
            />
          );
        })}
      </div>
      <Confetti fire={solved ? seq : null} />
    </div>
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none', alignItems: 'center' })}>
          {stats}
          {statusEl}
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
      {controls}
    </div>
  );
}

/** One cell. Memoised on plain values, so a clock tick redraws nothing. */
const CageCell = React.memo(function CageCell({
  index,
  theme,
  cellPx,
  n,
  value,
  notesKey,
  wrong,
  selected,
  peer,
  tint,
  skin,
  wall,
  walls,
  tag,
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
  cellPx: number;
  n: number;
  value: number;
  /** Notes as "1,3" (a string, so equal notes compare equal). */
  notesKey: string;
  wrong: boolean;
  selected: boolean;
  peer: boolean;
  tint: string;
  skin: Skin | null;
  wall: string;
  /** Cage walls as four 0/1 flags: top, right, bottom, left. */
  walls: string;
  tag: string;
  name: string;
  paused: boolean;
  pop: number | null;
  shake: number | null;
  sweepOrder: number | null;
  sweepKey: number;
  onSelect: (cell: number) => void;
}) {
  const c = theme.colors;
  const [top, right, bottom, left] = walls.split('').map((b) => b === '1');
  const edge = (thick: boolean) => (skin ? 'none' : thick ? `2px solid ${wall}` : `1px solid ${alpha(c.border, 0.55)}`);
  const base = mix(c.surface, tint, 0.16);
  const bg = skin ? (wrong ? alpha(c.danger, 0.4) : alpha(selected ? skin.color('chosen') : '#ffffff', selected ? 0.24 : peer ? 0.07 : 0)) : wrong ? c.cellConflict : selected ? mix(c.surface, tint, 0.42) : peer ? mix(base, c.text, 0.05) : base;
  const notes = notesKey ? notesKey.split(',').map(Number) : [];
  const noteColumns = Math.ceil(Math.sqrt(n));
  return (
    <Shake trigger={shake} style={{ position: 'relative' }}>
      <div
        role="gridcell"
        aria-label={name}
        aria-selected={selected}
        data-testid={`math-cage-cell-${index}`}
        onClick={() => onSelect(index)}
        style={{
          position: 'relative',
          aspectRatio: '1',
          background: bg,
          borderTop: edge(top),
          borderRight: edge(right),
          borderBottom: edge(bottom),
          borderLeft: edge(left),
          boxShadow: selected ? `inset 0 0 0 2px ${skin?.color('chosen') ?? c.focus}` : undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'background-color 160ms',
        }}
      >
        {tag && (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              top: skin ? '9%' : 2,
              left: skin ? '7%' : 2,
              padding: '0 4px',
              borderRadius: 6,
              background: skin ? undefined : alpha(tint, 0.85),
              color: skin ? tint : '#ffffff',
              fontSize: Math.max(9, Math.round(cellPx * 0.19)),
              lineHeight: 1.35,
              ...font(theme, 'bold'),
            }}
          >
            {tag}
          </span>
        )}
        {sweepOrder !== null && (
          <span
            key={sweepKey}
            aria-hidden
            style={{ position: 'absolute', inset: 0, background: alpha(c.success, 0.5), opacity: 0, animation: `sg-flash 600ms ease-out ${sweepOrder * 50}ms both`, pointerEvents: 'none' }}
          />
        )}
        {paused ? null : value ? (
          <Pop trigger={pop} inline>
            <span style={{ fontSize: Math.max(13, Math.round(cellPx * 0.48)), color: skin ? skin.color('print') : wrong ? c.danger : c.text, fontVariantNumeric: 'tabular-nums', ...font(theme, 'bold') }}>{value}</span>
          </Pop>
        ) : notes.length ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${noteColumns}, 1fr)`,
              width: '70%',
              marginTop: cellPx * 0.2,
              fontSize: Math.max(7, Math.round(cellPx / (noteColumns * 2.6))),
              color: skin ? alpha(skin.color('print'), 0.8) : c.textMuted,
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
