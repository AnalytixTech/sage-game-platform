import React from 'react';
import { SLIDING_PUZZLE_GAME_ID, SlidingPuzzleState } from '@sagegames/game-sliding-puzzle';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SLIDING_PUZZLE_KEYS,
  slidingCellName,
  slidingPicture,
  slidingPuzzleEvents,
  slidingPuzzleFrames,
  slidingPuzzleStatus,
  slidingPuzzleWords,
  slidingSliceBox,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Confetti, Pop, row, shadowCss, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 560;

export function SlidingPuzzleView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<SlidingPuzzleState>) {
  const motion = useMotion();
  const pb = usePlayback(real, slidingPuzzleFrames, motion.reduced);
  const state = pb.state;
  const words = slidingPuzzleWords(labels);
  const { events, seq } = useGameEvents(real, slidingPuzzleEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const skin = useSkin(SLIDING_PUZZLE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, SLIDING_PUZZLE_GAME_ID);
  const c = theme.colors;
  const n = state.size;
  const off = !!paused || !!ended || real.completed;
  const picture = slidingPicture(real);

  useGameKeys((e) => {
    const dir = SLIDING_PUZZLE_KEYS[e.key] ?? SLIDING_PUZZLE_KEYS[e.key.toLowerCase()];
    if (!dir) return false;
    if (!pb.busy) dispatch('MOVE', { dir });
    return true;
  }, !off);

  const side = room.width ? Math.max(BOARD_MIN, Math.min(room.width, Math.max(BOARD_MIN, room.height))) : 0;
  const gap = Math.max(4, Math.round(side * 0.018));
  const cell = side ? (side - gap * (n + 1)) / n : 0;
  const pos = (i: number) => ({ left: gap + (i % n) * (cell + gap), top: gap + Math.floor(i / n) * (cell + gap) });
  const slideMs = motion.reduced ? 0 : motion.ms('fast');
  const solved = findEvent(events, 'solved');
  const wide = room.wide;
  const align = wide ? 'left' : 'center';

  const stats = (
    <div style={wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.moves} value={real.moves} align={align} />
      <Stat label={words.par} value={real.par} align={align} />
      <Stat label={labels.score} value={real.score} align={align} icon="star" />
    </div>
  );

  const statusEl = (
    <Pop trigger={solved ? seq : null}>
      <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: real.completed ? c.success : c.textMuted, textAlign: align }}>
        {slidingPuzzleStatus(real, labels)}
      </div>
    </Pop>
  );

  const preview = picture ? (
    <div style={stack(theme.spacing.xs, { alignItems: wide ? 'flex-start' : 'center' })}>
      <svg
        viewBox="0 0 100 100"
        width={wide ? 120 : 72}
        height={wide ? 120 : 72}
        role="img"
        aria-label={fmt(labels, words.preview, { name: picture.name })}
        style={{ borderRadius: theme.radii.md, border: `1px solid ${c.border}` }}
        dangerouslySetInnerHTML={{ __html: picture.svg }}
      />
    </div>
  ) : null;

  const board = side ? (
    <div
      ref={room.board}
      role="group"
      aria-label={fmt(labels, words.board, { size: n })}
      data-testid="sliding-puzzle"
      style={{
        position: 'relative',
        width: side,
        height: side,
        flex: 'none',
        borderRadius: theme.radii.lg,
        background: mix(c.surface, accent, 0.14),
        border: `1px solid ${alpha(accent, 0.35)}`,
        boxShadow: shadowCss(theme, 'md'),
        userSelect: 'none',
        overflow: skin ? undefined : 'hidden',
        ...(skin ? bare : null),
      }}
    >
      {skin?.behind('frame', side, side)}
      {state.tiles.map((tile, i) => {
        if (tile === 0) return null;
        const p = pos(i);
        const home = tile === i + 1;
        return (
          <button
            key={tile}
            type="button"
            className="sg-press"
            aria-label={slidingCellName(state, i, words, labels.locale)}
            data-testid={`sliding-tile-${tile}`}
            disabled={off || pb.busy}
            onClick={() => dispatch('SLIDE', { cell: i })}
            style={{
              position: 'absolute',
              left: p.left,
              top: p.top,
              width: cell,
              height: cell,
              padding: 0,
              borderRadius: theme.radii.md,
              border: `${home && !picture ? 2 : 1}px solid ${home && !picture ? alpha(c.success, 0.7) : alpha('#000000', 0.18)}`,
              background: picture ? c.surface : mix(c.surfaceAlt, accent, 0.22),
              color: c.text,
              boxShadow: shadowCss(theme, 'sm'),
              overflow: 'hidden',
              cursor: off ? 'default' : 'pointer',
              ...(skin ? { ...bare, position: 'absolute', borderRadius: 3, color: skin.color('print'), overflow: picture ? 'hidden' : undefined } : null),
              transition: slideMs ? `left ${slideMs}ms ease-out, top ${slideMs}ms ease-out` : undefined,
            }}
          >
            {!picture && skin?.behind('tile', cell, cell, { home })}
            {picture ? (
              <>
                <svg viewBox={slidingSliceBox(tile, n)} width="100%" height="100%" preserveAspectRatio="none" aria-hidden style={{ display: 'block' }} dangerouslySetInnerHTML={{ __html: picture.svg }} />
                {skin && <span aria-hidden style={{ position: 'absolute', left: 0, top: 0 }}>{skin.draw('edge', cell, cell)}</span>}
                {!real.completed && (
                  <span
                    aria-hidden
                    style={{ position: 'absolute', left: 3, top: 2, padding: '0 4px', borderRadius: 6, background: alpha('#000000', 0.45), color: '#ffffff', fontSize: Math.max(10, cell * 0.16), lineHeight: 1.3 }}
                  >
                    {tile}
                  </span>
                )}
              </>
            ) : (
              <span aria-hidden style={{ ...typeStyle(theme, theme.typography.numeric), fontSize: Math.max(16, cell * 0.4), fontVariantNumeric: 'tabular-nums' }}>
                {tile}
              </span>
            )}
          </button>
        );
      })}
      <Confetti fire={solved ? seq : null} colors={[accent, c.success, c.warning]} />
    </div>
  ) : (
    <div ref={room.board} data-testid="sliding-puzzle" />
  );

  const hint = <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: align }}>{words.keysHint}</div>;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        {board}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{fmt(labels, words.size, { size: n })}</div>
          {stats}
          {statusEl}
          {preview}
          {hint}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {statusEl}
      {board}
      {preview}
    </div>
  );
}
