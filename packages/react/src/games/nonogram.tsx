import React, { useCallback, useRef, useState } from 'react';
import { BLANK, CROSS, FILL, NONOGRAM_GAME_ID, NonogramMark, NonogramState } from '@sagegames/game-nonogram';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameEvent,
  GameViewProps,
  mix,
  nonogramCellName,
  nonogramClueName,
  nonogramEvents,
  nonogramLineDone,
  nonogramStatus,
  nonogramStep,
  nonogramStrokeCells,
  nonogramStrokeMark,
  nonogramWords,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 620;
const SIDE = 240;

type Tool = typeof FILL | typeof CROSS;

export function NonogramView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<NonogramState>) {
  const t = nonogramWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(NONOGRAM_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, NONOGRAM_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, nonogramEvents, 'move');
  const [tool, setTool] = useState<Tool>(FILL);
  const [cursor, setCursor] = useState(0);
  const [stroke, setStroke] = useState<{ from: number; cells: number[]; mark: NonogramMark } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const off = !!paused || !!ended || state.completed;

  const maxRowClue = Math.max(1, ...state.rowClues.map((cl) => cl.length));
  const maxColClue = Math.max(1, ...state.colClues.map((cl) => cl.length));
  const unitsW = state.cols + maxRowClue * 0.6 + 0.3;
  const unitsH = state.rows + maxColClue * 0.55 + 0.3;
  const roomH = room.height ? Math.max(BOARD_MIN, room.height) : Infinity;
  const cellPx = room.width ? Math.max(14, Math.floor(Math.min((room.width - 8) / unitsW, (roomH - 8) / unitsH))) : 0;
  const rowClueW = Math.ceil(cellPx * (maxRowClue * 0.6 + 0.3));
  const colClueH = Math.ceil(cellPx * (maxColClue * 0.55 + 0.3));

  const apply = useCallback(
    (cells: number[], mark: NonogramMark) => {
      if (!off && cells.length) dispatch('MARK', { cells, mark });
    },
    [off, dispatch]
  );

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      setCursor((cell) => nonogramStep(state, cell, ...arrows[e.key]));
      return true;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      apply([cursor], nonogramStrokeMark(state.marks[cursor], tool));
      return true;
    }
    if (e.key.toLowerCase() === 'x') {
      apply([cursor], nonogramStrokeMark(state.marks[cursor], CROSS));
      return true;
    }
    if (e.key.toLowerCase() === 'f') {
      apply([cursor], nonogramStrokeMark(state.marks[cursor], FILL));
      return true;
    }
  }, !paused && !ended);

  /** The cell under a pointer, from the grid's box. */
  const cellAt = (clientX: number, clientY: number): number => {
    const box = gridRef.current?.getBoundingClientRect();
    if (!box) return -1;
    const col = Math.floor((clientX - box.left - rowClueW) / cellPx);
    const r = Math.floor((clientY - box.top - colClueH) / cellPx);
    if (col < 0 || r < 0 || col >= state.cols || r >= state.rows) return -1;
    return r * state.cols + col;
  };

  /** A stroke that clears touches only cells like its first; one that marks touches only blank cells. */
  function strokeTargets(st: { from: number; cells: number[]; mark: NonogramMark }): number[] {
    const like = st.mark === BLANK ? state.marks[st.from] : BLANK;
    return st.cells.filter((cell) => cell === st.from || state.marks[cell] === like);
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (off) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell < 0) return;
    e.preventDefault();
    gridRef.current?.setPointerCapture?.(e.pointerId);
    const useTool: Tool = e.button === 2 ? CROSS : tool;
    setCursor(cell);
    setStroke({ from: cell, cells: [cell], mark: nonogramStrokeMark(state.marks[cell], useTool) });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stroke) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell < 0) return;
    const cells = nonogramStrokeCells(state, stroke.from, cell);
    if (cells.length !== stroke.cells.length || cells[cells.length - 1] !== stroke.cells[stroke.cells.length - 1]) setStroke({ ...stroke, cells });
  };
  const onPointerUp = () => {
    if (!stroke) return;
    apply(strokeTargets(stroke), stroke.mark);
    setStroke(null);
  };

  const preview = new Map<number, NonogramMark>();
  if (stroke) for (const cell of strokeTargets(stroke)) preview.set(cell, stroke.mark);

  const flashed = new Map<number, number>();
  const shaken = new Set<number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => flashed.set(cell, Math.min(flashed.get(cell) ?? Infinity, order)));
    if (e.kind === 'mistake') shaken.add(e.cell);
  });
  const solved = findEvent(events, 'solved');
  const mistake = findEvent(events, 'mistake');
  const wide = room.wide;
  const curR = Math.floor(cursor / state.cols);
  const curC = cursor % state.cols;
  const ink = state.completed ? accent : mix(c.text, accent, 0.25);

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      {state.showMistakes && <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />}
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
      <Stat label={labels.score} value={Math.max(0, state.bonus - state.penalty)} align="center" />
    </div>
  );
  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), textAlign: 'center', color: state.completed ? c.success : state.lastCells.some((x) => state.wrong[x]) ? c.danger : c.textMuted }}>
      {nonogramStatus(state, labels)}
    </div>
  );
  const tools = (
    <div style={row(theme.spacing.sm, { justifyContent: 'center', flexWrap: 'wrap' })}>
      <Button compact variant={tool === FILL ? 'primary' : 'ghost'} label={t.fillTool} ariaLabel={`${t.fillTool}: ${tool === FILL ? 'on' : 'off'}`} onClick={() => setTool(FILL)} disabled={off} />
      <Button compact variant={tool === CROSS ? 'primary' : 'ghost'} label={t.crossTool} ariaLabel={`${t.crossTool}: ${tool === CROSS ? 'on' : 'off'}`} onClick={() => setTool(CROSS)} disabled={off} />
      <Button compact icon="bulb" variant="ghost" label={labels.hint} onClick={() => !off && dispatch('HINT', {})} disabled={off} />
    </div>
  );

  const clueStyle = (done: boolean, lit: boolean): React.CSSProperties => ({
    fontSize: Math.max(9, Math.round(cellPx * 0.46)),
    lineHeight: 1.1,
    color: skin ? alpha(skin.color(lit && !done ? 'thread' : 'clue'), done ? 0.45 : 1) : done ? alpha(c.textMuted, 0.6) : lit ? accent : c.text,
    fontVariantNumeric: 'tabular-nums',
    ...font(theme, 'bold'),
  });

  const board = cellPx ? (
    <Shake trigger={mistake ? seq : null}>
      <div ref={room.board} style={{ position: 'relative', flex: 'none', padding: 4, borderRadius: theme.radii.md, background: c.surface, boxShadow: shadowCss(theme, 'md'), ...(skin ? bare : null) }}>
        {skin?.behind('board', rowClueW + cellPx * state.cols + 8, colClueH + cellPx * state.rows + 8, { cols: state.cols, rows: state.rows, left: rowClueW + 4, top: colClueH + 4, size: cellPx })}
        <div
          ref={gridRef}
          role="grid"
          tabIndex={0}
          aria-label={fmt(labels, t.board, { rows: state.rows, cols: state.cols })}
          data-testid="nonogram"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setStroke(null)}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            display: 'grid',
            gridTemplateColumns: `${rowClueW}px repeat(${state.cols}, ${cellPx}px)`,
            gridTemplateRows: `${colClueH}px repeat(${state.rows}, ${cellPx}px)`,
            outline: 'none',
            userSelect: 'none',
            touchAction: 'none',
          }}
        >
          <div />
          {state.colClues.map((clue, col) => (
            <div
              key={`c${col}`}
              role="columnheader"
              aria-label={nonogramClueName(state, 'col', col, labels)}
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 3, background: col === curC && !off ? alpha(accent, 0.1) : undefined }}
            >
              {(clue.length ? clue : [0]).map((n, k) => (
                <span key={k} style={clueStyle(nonogramLineDone(state, 'col', col), col === curC && !off)}>
                  {n}
                </span>
              ))}
            </div>
          ))}
          {Array.from({ length: state.rows }, (_, r) => (
            <React.Fragment key={`r${r}`}>
              <div
                role="rowheader"
                aria-label={nonogramClueName(state, 'row', r, labels)}
                style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: Math.round(cellPx * 0.18), paddingRight: 4, background: r === curR && !off ? alpha(accent, 0.1) : undefined }}
              >
                {(state.rowClues[r].length ? state.rowClues[r] : [0]).map((n, k) => (
                  <span key={k} style={clueStyle(nonogramLineDone(state, 'row', r), r === curR && !off)}>
                    {n}
                  </span>
                ))}
              </div>
              {Array.from({ length: state.cols }, (_, col) => {
                const i = r * state.cols + col;
                return (
                  <NonoCell
                    key={i}
                    index={i}
                    theme={theme}
                    ink={ink}
                    accent={accent}
                    skin={skin}
                    cellPx={cellPx}
                    mark={preview.get(i) ?? state.marks[i]}
                    previewing={preview.has(i)}
                    wrong={state.wrong[i]}
                    cursor={i === cursor && !off}
                    lit={!off && (r === curR || col === curC)}
                    edgeRight={(col + 1) % 5 === 0 && col + 1 < state.cols}
                    edgeBottom={(r + 1) % 5 === 0 && r + 1 < state.rows}
                    name={nonogramCellName(state, i, labels)}
                    paused={!!paused}
                    shake={shaken.has(i) ? seq : null}
                    flashOrder={flashed.has(i) && !motion.reduced ? flashed.get(i)! : null}
                    flashKey={seq}
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
        <Confetti fire={solved ? seq : null} />
      </div>
    </Shake>
  ) : (
    <div ref={room.board} />
  );

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none', alignItems: 'center' })}>
          {stats}
          {statusEl}
          {tools}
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
      {tools}
    </div>
  );
}

/** One cell. Memoised on plain values, so a clock tick redraws nothing. */
const NonoCell = React.memo(function NonoCell({
  index,
  theme,
  ink,
  accent,
  skin,
  cellPx,
  mark,
  previewing,
  wrong,
  cursor,
  lit,
  edgeRight,
  edgeBottom,
  name,
  paused,
  shake,
  flashOrder,
  flashKey,
}: {
  index: number;
  theme: SageTheme;
  ink: string;
  accent: string;
  skin: Skin | null;
  cellPx: number;
  mark: NonogramMark;
  previewing: boolean;
  wrong: boolean;
  cursor: boolean;
  lit: boolean;
  edgeRight: boolean;
  edgeBottom: boolean;
  name: string;
  paused: boolean;
  shake: number | null;
  flashOrder: number | null;
  flashKey: number;
}) {
  const c = theme.colors;
  const line = alpha(c.text, 0.18);
  const guide = alpha(c.text, 0.5);
  const base = lit ? mix(c.surface, accent, 0.07) : c.surface;
  return (
    <Shake trigger={shake} style={{ position: 'relative' }}>
      <div
        role="gridcell"
        aria-label={name}
        aria-selected={cursor}
        data-testid={`nonogram-cell-${index}`}
        style={{
          position: 'relative',
          width: cellPx,
          height: cellPx,
          boxSizing: 'border-box',
          background: skin ? (lit ? alpha(skin.color('thread'), 0.08) : undefined) : base,
          borderTop: skin ? 'none' : `0.5px solid ${line}`,
          borderLeft: skin ? 'none' : `0.5px solid ${line}`,
          borderRight: skin ? 'none' : edgeRight ? `2px solid ${guide}` : `0.5px solid ${line}`,
          borderBottom: skin ? 'none' : edgeBottom ? `2px solid ${guide}` : `0.5px solid ${line}`,
          boxShadow: cursor ? `inset 0 0 0 2px ${skin?.color('clue') ?? c.focus}` : undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        {paused ? null : mark === FILL && skin ? (
          <span style={{ opacity: previewing ? 0.55 : 1 }}>{skin.draw('stitch', cellPx, cellPx, { wrong })}</span>
        ) : mark === FILL ? (
          <span
            style={{
              position: 'absolute',
              inset: Math.max(1, Math.round(cellPx * 0.06)),
              borderRadius: Math.max(1, Math.round(cellPx * 0.12)),
              background: wrong ? c.danger : ink,
              opacity: previewing ? 0.55 : 1,
              transition: 'background-color 200ms',
            }}
          />
        ) : mark === CROSS ? (
          <span style={{ width: Math.max(3, Math.round(cellPx * 0.2)), height: Math.max(3, Math.round(cellPx * 0.2)), borderRadius: '50%', background: wrong ? c.danger : alpha(skin?.color('clue') ?? c.text, previewing ? 0.25 : 0.45) }} />
        ) : null}
        {flashOrder !== null && (
          <span
            key={flashKey}
            aria-hidden
            style={{ position: 'absolute', inset: 0, background: alpha(c.success, 0.45), opacity: 0, animation: `sg-flash 560ms ease-out ${flashOrder * 30}ms both`, pointerEvents: 'none' }}
          />
        )}
      </div>
    </Shake>
  );
});
