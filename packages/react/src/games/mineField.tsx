import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { MINE_FIELD_GAME_ID, MineFieldState } from '@sagegames/game-mine-field';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mineFieldCellName,
  mineFieldEvents,
  mineFieldMinesLeft,
  mineFieldNumberColor,
  mineFieldRipple,
  mineFieldStatus,
  mineFieldStep,
  mineFieldWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 640;
const SIDE = 240;
const HOLD_MS = 380;

/** A little pennant on a pole. */
export function FlagMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M7 21V4" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M8 4.5l10 3.8-10 3.9z" fill={color} />
      <path d="M4.5 21h6" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </svg>
  );
}

/** A round mine with eight short spikes. */
export function MineMark({ size, color }: { size: number; color: string }) {
  const spikes = Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    return `M${12 + Math.cos(a) * 6.5} ${12 + Math.sin(a) * 6.5}L${12 + Math.cos(a) * 10} ${12 + Math.sin(a) * 10}`;
  }).join('');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d={spikes} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <circle cx="12" cy="12" r="6.5" fill={color} />
      <circle cx="9.8" cy="9.8" r="1.6" fill="#ffffff" opacity={0.7} />
    </svg>
  );
}

export function MineFieldView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<MineFieldState>) {
  const t = mineFieldWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(MINE_FIELD_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, MINE_FIELD_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, mineFieldEvents, 'move');
  const [flagMode, setFlagMode] = useState(false);
  const [cursor, setCursor] = useState(() => Math.floor(state.rows / 2) * state.cols + Math.floor(state.cols / 2));
  const off = !!paused || !!ended || state.over;
  const gridRef = useRef<HTMLDivElement>(null);

  const act = useCallback(
    (cell: number, flag: boolean) => {
      if (off) return;
      setCursor(cell);
      if (flag) dispatch('FLAG', { cell });
      else dispatch('REVEAL', { cell });
    },
    [off, dispatch]
  );

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      setCursor((cell) => mineFieldStep(state, cell, ...arrows[e.key]));
      return true;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      act(cursor, flagMode);
      return true;
    }
    if (e.key.toLowerCase() === 'f') {
      act(cursor, true);
      return true;
    }
  }, !paused && !ended);

  // Animate openings made while the view is on screen, not the position it opens on.
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = true;
  }, []);
  const ripple = shown.current && !motion.reduced ? mineFieldRipple(state) : new Map<number, number>();

  const fitByHeight = room.height ? (Math.max(BOARD_MIN, room.height) / state.rows) * state.cols : Infinity;
  const width = room.width ? Math.floor(Math.min(room.width, fitByHeight)) : 0;
  const frame = skin ? 7 : 3;
  const cell = width ? Math.floor((width - frame * 2) / state.cols) : 0;
  const drawing = { n: state.cols, pad: frame, size: cell, shut: state.open.map((o) => (o ? 0 : 1)).join('') };
  const lost = findEvent(events, 'mistake');
  const solved = findEvent(events, 'solved');
  const wide = room.wide;
  const status = mineFieldStatus(state, labels);

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={t.minesLeft} value={mineFieldMinesLeft(state)} align={wide ? 'left' : 'center'} icon="bolt" />
      <Stat label={labels.moves} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );
  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.outcome === 'won' ? c.success : state.outcome === 'lost' ? c.danger : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
      {status}
    </div>
  );
  const tools = (
    <div style={row(theme.spacing.sm, { justifyContent: 'center' })}>
      <Button
        compact
        variant={flagMode ? 'primary' : 'ghost'}
        label={t.flagMode}
        ariaLabel={`${t.flagMode}: ${flagMode ? 'on' : 'off'}`}
        onClick={() => setFlagMode((f) => !f)}
        disabled={off}
      />
    </div>
  );

  const board = width ? (
    <Shake trigger={lost ? seq : null}>
      <div
        ref={room.board}
        style={{ position: 'relative', padding: frame, borderRadius: theme.radii.md, background: mix(c.surface, accent, 0.18), boxShadow: shadowCss(theme, 'md'), flex: 'none', ...(skin ? bare : null) }}
      >
        {skin?.behind('field', cell * state.cols + frame * 2, cell * state.rows + frame * 2, drawing)}
        <div
          ref={gridRef}
          role="grid"
          tabIndex={0}
          aria-label={fmt(labels, t.board, { rows: state.rows, cols: state.cols })}
          data-testid="mine-field"
          onContextMenu={(e) => e.preventDefault()}
          style={{ display: 'grid', gridTemplateColumns: `repeat(${state.cols}, ${cell}px)`, gridAutoRows: `${cell}px`, outline: 'none', userSelect: 'none', touchAction: 'manipulation' }}
        >
          {Array.from({ length: state.rows * state.cols }, (_, i) => (
            <MineCell
              key={i}
              index={i}
              theme={theme}
              accent={accent}
              skin={skin}
              size={cell}
              open={state.open[i]}
              flag={state.flag[i]}
              mine={state.mine[i] && (state.open[i] || (state.outcome === 'lost' && !state.flag[i]))}
              wrongFlag={state.over && state.flag[i] && !state.mine[i]}
              exploded={state.exploded === i}
              count={state.open[i] ? state.counts[i] : 0}
              cursor={cursor === i && !off}
              rippleOrder={ripple.get(i) ?? -1}
              rippleKey={state.moves}
              name={mineFieldCellName(state, i, labels)}
              paused={!!paused}
              flagMode={flagMode}
              onAct={act}
            />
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
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none' })}>
          {stats}
          {statusEl}
          {tools}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{t.keys}</div>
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
const MineCell = React.memo(function MineCell({
  index,
  theme,
  accent,
  skin,
  size,
  open,
  flag,
  mine,
  wrongFlag,
  exploded,
  count,
  cursor,
  rippleOrder,
  rippleKey,
  name,
  paused,
  flagMode,
  onAct,
}: {
  index: number;
  theme: SageTheme;
  accent: string;
  skin: Skin | null;
  size: number;
  open: boolean;
  flag: boolean;
  mine: boolean;
  wrongFlag: boolean;
  exploded: boolean;
  count: number;
  cursor: boolean;
  rippleOrder: number;
  rippleKey: number;
  name: string;
  paused: boolean;
  flagMode: boolean;
  onAct: (cell: number, flag: boolean) => void;
}) {
  const c = theme.colors;
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false });
  const clear = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    hold.current.timer = null;
  };
  const closedBg = mix(c.surfaceAlt, accent, 0.28);
  const bg = exploded ? c.danger : open ? c.surface : closedBg;
  const gap = Math.max(1, Math.round(size * 0.06));
  const glyph = Math.round(size * 0.62);
  const print = skin ? skin.color(['', 'one', 'two', 'three', 'four'][count] || 'more') : mineFieldNumberColor(theme, count);
  return (
    <div
      role="gridcell"
      aria-label={name}
      aria-selected={cursor}
      data-testid={`mine-cell-${index}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        hold.current.fired = false;
        clear();
        if (e.pointerType !== 'mouse') {
          hold.current.timer = setTimeout(() => {
            hold.current.fired = true;
            onAct(index, true);
          }, HOLD_MS);
        }
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={() => {
        if (hold.current.fired) return;
        onAct(index, flagMode);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onAct(index, true);
      }}
      style={{ padding: gap / 2, cursor: open && !count ? 'default' : 'pointer' }}
    >
      <div
        key={rippleOrder >= 0 ? `r${rippleKey}` : 'still'}
        style={{
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          borderRadius: Math.max(2, Math.round(size * 0.18)),
          background: skin ? undefined : bg,
          border: skin ? 'none' : open ? `1px solid ${alpha(c.border, 0.7)}` : `1px solid ${alpha(accent, 0.45)}`,
          boxShadow: cursor ? `inset 0 0 0 2px ${skin ? c.primary : c.focus}` : open || skin ? 'none' : `inset 0 -${Math.max(2, Math.round(size * 0.08))}px 0 ${alpha(c.text, 0.12)}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: Math.round(size * 0.56),
          fontWeight: 800,
          color: print,
          animation: rippleOrder >= 0 ? `sg-fade ${180}ms ease-out ${Math.min(rippleOrder, 40) * 12}ms both` : undefined,
          transition: 'background-color 140ms',
        }}
      >
        {paused ? null : mine ? (
          skin ? skin.draw('mine', size * 0.8, size * 0.8, { hit: exploded }) : <MineMark size={glyph} color={exploded ? '#ffffff' : c.text} />
        ) : flag && skin ? (
          skin.draw('flag', size * 0.8, size * 0.8, { wrong: wrongFlag })
        ) : flag ? (
          <span style={{ position: 'relative', display: 'flex' }}>
            <FlagMark size={glyph} color={wrongFlag ? c.textMuted : c.danger} />
            {wrongFlag && <span style={{ position: 'absolute', inset: 0, color: c.danger, fontSize: glyph * 0.9, lineHeight: 1, textAlign: 'center' }}>×</span>}
          </span>
        ) : open && count > 0 ? (
          count
        ) : null}
      </div>
    </div>
  );
});
