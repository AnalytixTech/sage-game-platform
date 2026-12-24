import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { TSORO4_LOOP, tsoro4PlayableHoles, Tsoro4State } from '@sagegames/game-tsoro';
import {
  alpha,
  findEvent,
  gameAccent,
  GameViewProps,
  SageTheme,
  TSORO_KEY_LAYOUT,
  TSORO_ROWS,
  tsoroEvents,
  tsoroHoleName,
  tsoroFrames,
  tsoroStatus,
  useGameEvents,
  usePlayback,
  usePointPick,
  SageLabels,
  Skin,
  useSkin,
} from '@sagegames/react-headless';
import { FloatUp, gradientCss, row, shadowCss, Shake, stack, Stat, typeStyle, useBump, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const TSORO_ID = 'game_tsoro_001';
const BOARD_MAX = 760;
const COLS = 8;

const PIT_CSS = `
.sg-tsoro-pit { touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 140ms cubic-bezier(.2,.8,.3,1.2), filter 140ms; }
.sg-tsoro-pit:not(:disabled):active { transform: scale(0.94); }
@media (hover: hover) and (pointer: fine) { .sg-tsoro-pit:not(:disabled):hover { filter: brightness(1.12); } }
.sg-tsoro-pit:focus-visible { outline: none; }
`;

interface PitProps {
  labels?: SageLabels;
  /** Wait before the seeds bump, so a sowing move ripples round the loop (ms). */
  sowDelay?: number;
  side: 0 | 1;
  hole: number;
  seeds: number;
  size: number;
  skin: Skin | null;
  theme: SageTheme;
  playable: boolean;
  mark: 'you' | 'cpu' | 'taken' | null;
  focused: boolean;
  disabled: boolean;
  onSow: (hole: number) => void;
}

/** One pit. Memoised so a move only redraws the pits that changed. */
const Pit = memo(function Pit({ labels, sowDelay = 0, side, hole, seeds, size, skin, theme, playable, mark, focused, disabled, onSow }: PitProps) {
  const seedsRef = useBump<HTMLSpanElement>(seeds, sowDelay);
  const c = theme.colors;
  const mine = side === 0;
  const ring = mark === 'taken' ? c.danger : mark === 'cpu' ? c.text : mark === 'you' || focused ? c.primary : playable ? alpha(c.primary, 0.45) : c.border;
  const dot = Math.max(4, Math.round(size * 0.11));
  const style: CSSProperties = {
    width: size,
    height: size,
    borderRadius: '50%',
    border: skin ? 'none' : `${mark || focused ? 3 : 2}px solid ${ring}`,
    background: skin ? 'none' : c.surfaceAlt,
    boxShadow: skin ? (mark || focused || playable ? `0 0 0 ${mark || focused ? 3 : 2}px ${ring}` : 'none') : focused ? `0 0 0 3px ${alpha(c.primary, 0.35)}` : 'inset 0 3px 8px rgba(0,0,0,.35)',
    position: 'relative',
    isolation: 'isolate',
    display: 'grid',
    placeItems: 'center',
    padding: 0,
    color: c.text,
    cursor: mine && playable && !disabled ? 'pointer' : 'default',
    opacity: mine && !playable && !disabled ? (skin ? 0.8 : 0.6) : 1,
    flex: 'none',
  };
  const content = (
    <>
      {skin?.behind('hole', size)}
      <span ref={seedsRef} style={skin ? { display: 'block' } : { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, width: size * 0.56 }} aria-hidden>
        {skin ? (seeds > 0 ? skin.draw('pebbles', size, size, { n: Math.min(seeds, 12), mine, seed: hole }) : null) : Array.from({ length: Math.min(seeds, 6) }, (_, i) => (
          <span key={i} style={{ width: dot, height: dot, borderRadius: '50%', background: mine ? gradientCss([c.primary, c.primaryAlt]) : '#f7f6f8' }} />
        ))}
      </span>
      <span style={{ ...typeStyle(theme, theme.typography.caption), position: 'absolute', bottom: size * 0.04, fontSize: Math.max(10, size * 0.22), fontVariantNumeric: 'tabular-nums', textShadow: skin ? `0 1px 2px ${skin.color('hole', 'dark')}, 0 0 4px ${skin.color('hole', 'dark')}` : undefined }} aria-hidden>
        {seeds}
      </span>
    </>
  );
  const label = tsoroHoleName(side, hole, seeds, labels);
  if (!mine) {
    return (
      <div role="img" aria-label={label} style={style}>
        {content}
      </div>
    );
  }
  return (
    <button type="button" className="sg-tsoro-pit" data-testid={`tsoro4-pit-${hole}`} aria-label={label} disabled={disabled || !playable} tabIndex={-1} onClick={() => onSow(hole)} style={style}>
      {content}
    </button>
  );
});

export function TsoroView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<Tsoro4State>) {
  const motion = useMotion();
  // Your sowing and the computer's reply, played back seed by seed.
  const pb = usePlayback(real, tsoroFrames, motion.reduced);
  const state = pb.state;
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : tsoro4PlayableHoles(state).map((h) => [h])), [state, off]);
  const play = useCallback((path: number[]) => dispatch('SOW', { hole: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.moves, TSORO_KEY_LAYOUT);
  const sow = useCallback((hole: number) => pick.tap(hole), [pick]);
  const { events, seq } = useGameEvents(state, tsoroEvents, 'sow');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const skin = useSkin(TSORO_ID);
  const c = theme.colors;
  const accent = gameAccent(theme, TSORO_ID);

  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);

  const side = room.wide;
  const compact = room.width > 0 && room.width < 520;
  const gap = compact ? 4 : theme.spacing.sm;
  const pad = compact ? theme.spacing.sm : theme.spacing.md;
  const middle = gap * 3;
  const border = 4;
  const byWidth = (room.width - pad * 2 - border - gap * (COLS - 1)) / COLS;
  const byHeight = (Math.max(BOARD_MIN, room.height) - pad * 2 - border - gap * 2 - middle) / 4;
  const pit = room.width ? Math.max(34, Math.floor(Math.min(byWidth, byHeight, 80))) : 0;
  const boardWidth = pit * COLS + gap * (COLS - 1) + pad * 2 + border;

  const youGain = findEvent(events, 'seedsCaptured');
  const cpuGain = findEvent(events, 'seedsLost');
  const status = pb.busy ? labels.computerMoving : tsoroStatus(state, labels);
  const disabled = off || pick.locked;
  const last = state.lastMoves.slice(-2);
  const mark = (s: 0 | 1, hole: number): PitProps['mark'] => {
    // Holes about to be emptied by a capture being played back.
    if (pb.doomed.has(s * TSORO4_LOOP + hole)) return 'taken';
    for (const m of last) {
      const mover = m.by === 'you' ? 0 : 1;
      if (m.captured && mover !== s && m.from.includes(hole)) return 'taken';
    }
    const own = last.find((m) => (m.by === 'you' ? 0 : 1) === s && m.hole === hole);
    return own ? own.by : null;
  };

  const stats = (
    <div style={side ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.captured[0]} align={side ? 'left' : 'center'} icon="star" />
      <Shake trigger={cpuGain ? seq : null}>
        <Stat label={labels.computer} value={state.captured[1]} align={side ? 'left' : 'center'} />
      </Shake>
      <Stat label={labels.moves} value={state.moves} align={side ? 'left' : 'center'} />
    </div>
  );

  const boardEl = (
    <div
      ref={room.board}
      data-testid="tsoro4-board"
      style={{
        position: 'relative',
        width: boardWidth,
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: pad,
        borderRadius: theme.radii.xl,
        isolation: 'isolate',
        border: `2px solid ${skin ? 'transparent' : alpha(accent, 0.55)}`,
        background: skin ? 'none' : c.surface,
        boxShadow: skin ? 'none' : shadowCss(theme, 'md'),
        ...stack(gap),
      }}
    >
      {skin?.behind('board', boardWidth - border, pit * 4 + gap * 2 + middle + pad * 2)}
      {TSORO_ROWS.map((holes, r) => (
        <div key={r} style={row(gap, { marginTop: r === 2 ? middle - gap : 0 })}>
          {holes.map(({ side: s, hole }) => (
            <Pit
              labels={labels}
              key={`${s}-${hole}`}
              side={s}
              hole={hole}
              seeds={state.holes[s][hole]}
              size={pit}
              skin={skin}
              theme={theme}
              playable={s === 0 && pick.targets.has(hole)}
              mark={mark(s, hole)}
              focused={s === 0 && hole === pick.cursor && !disabled && pick.targets.size > 0}
              disabled={disabled}
              onSow={sow}
            />
          ))}
        </div>
      ))}
      <div aria-hidden style={{ position: 'absolute', display: skin ? 'none' : undefined, left: pad, right: pad, top: pad + border / 2 + pit * 2 + gap + middle / 2, height: 2, background: alpha(accent, 0.45), borderRadius: 1 }} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={{ top: '40%', right: '10%' }} />
    </div>
  );

  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: side ? 'left' : 'center' }}>
      {status}
    </div>
  ) : null;

  if (side) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <style>{PIT_CSS}</style>
        {boardEl}
        <div style={stack(theme.spacing.md, { width: 240, flex: 'none' })}>
          {stats}
          {statusEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.tsoroKeysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      <style>{PIT_CSS}</style>
      {stats}
      {statusEl}
      {boardEl}
    </div>
  );
}
