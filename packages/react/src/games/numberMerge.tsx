import React, { useLayoutEffect, useRef } from 'react';
import { NUMBER_MERGE_GAME_ID, numberMergeMoves, NumberMergeDir, NumberMergeState } from '@sagegames/game-number-merge';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  numberMergeTileColors,
  NUMBER_MERGE_KEYS,
  numberMergeEvents,
  numberMergeStatus,
  numberMergeWords,
  SageTheme,
  swipeDir,
  useGameEvents,
  useSkin,
  Skin,
  tileRank,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, row, shadowCss, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 520;
const SIDE = 260;

const ARROWS: Record<NumberMergeDir, string> = { up: '↑', down: '↓', left: '←', right: '→' };

export function NumberMergeView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<NumberMergeState>) {
  const t = numberMergeWords(labels);
  const motion = useMotion();
  const c = theme.colors;
  const skin = useSkin(NUMBER_MERGE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, NUMBER_MERGE_GAME_ID);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const { events, seq } = useGameEvents(state, numberMergeEvents, 'move');
  const n = state.size;
  const off = !!paused || !!ended || state.over;
  const legal = off ? [] : numberMergeMoves(state);
  const slide = (dir: NumberMergeDir) => {
    if (!off && legal.includes(dir)) dispatch('MOVE', { dir });
  };
  const canUndo = state.undo && !!state.previous && !off;

  useGameKeys((e) => {
    const dir = NUMBER_MERGE_KEYS[e.key] ?? NUMBER_MERGE_KEYS[e.key.toLowerCase()];
    if (dir) {
      slide(dir);
      return true;
    }
    if (e.key.toLowerCase() === 'u' && canUndo) {
      dispatch('UNDO', {});
      return true;
    }
  }, !paused && !ended);

  // Swipes: pointer down, pointer up, the longer way wins.
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dir = swipeDir(e.clientX - s.x, e.clientY - s.y);
    if (dir) slide(dir);
  };

  // Animate only moves made while this view is on screen, not the position it opens on.
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = true;
  }, []);
  const animate = shown.current && !motion.reduced;
  const moveKey = state.moves * 1000 + state.undos;

  const side = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height))) : 0;
  const gap = Math.max(6, Math.round(side * 0.025));
  const cell = side ? (side - gap * (n + 1)) / n : 0;
  const pos = (i: number) => ({ x: gap + (i % n) * (cell + gap), y: gap + Math.floor(i / n) * (cell + gap) });
  const slideMs = Math.max(0, Math.round(motion.ms('fast') * 0.9));

  const scored = findEvent(events, 'scored');
  const lost = findEvent(events, 'pointsLost');
  const solved = findEvent(events, 'solved');
  const wide = room.wide;
  const status = numberMergeStatus(state, labels);

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <div style={{ position: 'relative' }}>
        <Stat label={labels.score} value={state.score} align={wide ? 'left' : 'center'} icon="star" />
        <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={accent} style={{ top: -6 }} />
      </div>
      <Stat label={t.best} value={state.best} align={wide ? 'left' : 'center'} />
      <Stat label={t.target} value={state.target} align={wide ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={wide ? 'left' : 'center'} />
    </div>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.outcome === 'won' ? c.success : state.over ? c.danger : c.textMuted, textAlign: wide ? 'left' : 'center' }}>
      {status}
    </div>
  );

  const pad = (
    <div style={row(theme.spacing.sm, { justifyContent: 'center', flexWrap: 'wrap' })}>
      {(['left', 'up', 'down', 'right'] as const).map((dir) => (
        <button
          key={dir}
          type="button"
          className="sg-press"
          aria-label={t[`slide${dir[0].toUpperCase()}${dir.slice(1)}` as 'slideUp']}
          disabled={!legal.includes(dir)}
          onClick={() => slide(dir)}
          style={{
            width: 44,
            height: 44,
            borderRadius: theme.radii.md,
            border: `1px solid ${c.border}`,
            background: c.surfaceAlt,
            color: c.text,
            fontSize: 20,
            opacity: legal.includes(dir) ? 1 : 0.4,
            cursor: 'pointer',
            ...(skin ? bare : null),
          }}
        >
          {skin?.behind('pad', 44, 44)}
          {ARROWS[dir]}
        </button>
      ))}
      {state.undo && <Button compact variant="ghost" label={t.undo} icon="back" onClick={() => dispatch('UNDO', {})} disabled={!canUndo} />}
    </div>
  );

  const board = side ? (
    <Shake trigger={lost ? seq : null}>
      <div
        ref={room.board}
        role="grid"
        aria-label={fmt(labels, t.board, { size: n })}
        data-testid="number-merge"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (start.current = null)}
        style={{
          position: 'relative',
          width: side,
          height: side,
          flex: 'none',
          borderRadius: theme.radii.lg,
          background: mix(c.surface, accent, 0.12),
          border: `1px solid ${alpha(accent, 0.35)}`,
          boxShadow: shadowCss(theme, 'md'),
          touchAction: 'none',
          userSelect: 'none',
          overflow: skin ? undefined : 'hidden',
          ...(skin ? bare : null),
        }}
      >
        {skin?.behind('tray', side, side, { n, gap, size: cell })}
        {Array.from({ length: n * n }, (_, i) => {
          const p = pos(i);
          const tile = state.tiles.find((x) => x.cell === i);
          const r = Math.floor(i / n) + 1;
          const col = (i % n) + 1;
          return (
            <div
              key={`slot-${i}`}
              role="gridcell"
              aria-label={tile ? fmt(labels, t.tile, { row: r, col, value: tile.value }) : fmt(labels, t.empty, { row: r, col })}
              style={{ position: 'absolute', left: p.x, top: p.y, width: cell, height: cell, borderRadius: theme.radii.md, background: skin ? undefined : alpha(c.text, 0.06) }}
            />
          );
        })}
        {animate &&
          state.ghosts.map((g) => (
            <MergeTile key={`g${g.id}-${moveKey}`} skin={skin} theme={theme} value={g.value} at={pos(g.to)} from={pos(g.from)} size={cell} ms={slideMs} moveKey={moveKey} animate ghost paused={!!paused} />
          ))}
        {state.tiles.map((tile) => (
          <MergeTile
            key={tile.id}
            skin={skin}
            theme={theme}
            value={tile.value}
            at={pos(tile.cell)}
            from={tile.from !== undefined && tile.from !== tile.cell ? pos(tile.from) : null}
            born={tile.born}
            size={cell}
            ms={slideMs}
            moveKey={moveKey}
            animate={animate}
            paused={!!paused}
          />
        ))}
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
        <div style={stack(theme.spacing.md, { width: SIDE - 20, flex: 'none' })}>
          {stats}
          {statusEl}
          {pad}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{t.hint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {pad}
    </div>
  );
}

/** A dark line round white numbers, so they read on pale jellies too. */
const outline = (color: string, size: number) => {
  const d = Math.max(1, Math.round(size * 0.025));
  return [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]].map(([x, y]) => `${x}px ${y}px 0 ${color}`).join(', ');
};

/** One tile, placed with a transform; slides from where it was, pops when merged, grows when new. */
function MergeTile({
  skin,
  theme,
  value,
  at,
  from,
  born,
  size,
  ms,
  moveKey,
  animate,
  ghost,
  paused,
}: {
  skin: Skin | null;
  theme: SageTheme;
  value: number;
  at: { x: number; y: number };
  from: { x: number; y: number } | null;
  born?: 'spawn' | 'merge';
  size: number;
  ms: number;
  moveKey: number;
  animate: boolean;
  ghost?: boolean;
  paused: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { bg, fg, glow } = numberMergeTileColors(theme, value);
  const to = `translate(${at.x}px, ${at.y}px)`;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !animate || !el.animate || ms <= 0) return;
    if (from) {
      const keys: Keyframe[] = [{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: to }];
      if (ghost) keys[1] = { transform: to, opacity: 0.9 };
      el.animate(keys, { duration: ms, easing: 'cubic-bezier(.25,.8,.35,1)', fill: ghost ? 'forwards' : 'none' });
      if (ghost) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60, delay: ms, fill: 'forwards' });
    } else if (born === 'merge') {
      el.animate([{ transform: `${to} scale(0.4)`, opacity: 0 }, { transform: `${to} scale(0.4)`, opacity: 0, offset: 0.45 }, { transform: `${to} scale(1.16)`, opacity: 1, offset: 0.75 }, { transform: `${to} scale(1)` }], {
        duration: ms * 2.2,
        easing: 'ease-out',
      });
    } else if (born === 'spawn') {
      el.animate([{ transform: `${to} scale(0)`, opacity: 0 }, { transform: `${to} scale(0)`, opacity: 0, offset: 0.5 }, { transform: `${to} scale(1)`, opacity: 1 }], { duration: ms * 2.4, easing: 'ease-out' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveKey]);
  const digits = String(value).length;
  const jelly = Math.min(11, tileRank(value) + 1);
  return (
    <div
      ref={ref}
      aria-hidden
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: size,
        height: size,
        transform: to,
        borderRadius: theme.radii.md,
        background: bg,
        color: fg,
        boxShadow: glow ? `0 0 ${Math.round(size * 0.25)}px ${glow}` : shadowCss(theme, 'sm'),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        fontSize: Math.round(size * (digits <= 2 ? 0.46 : digits === 3 ? 0.38 : 0.3)),
        zIndex: ghost ? 1 : 2,
        pointerEvents: 'none',
        ...(skin ? { ...bare, position: 'absolute', color: skin.color('number'), textShadow: outline(skin.color(`jelly${jelly}`, 'dark'), size) } : null),
      }}
    >
      {skin?.behind('jelly', size, size, { k: jelly })}
      {paused ? '' : value}
    </div>
  );
}

