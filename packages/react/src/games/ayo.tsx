import React, { CSSProperties, memo } from 'react';
import type { AyoState } from '@sagegames/game-ayo';
import { alpha, AYO_ROWS, ayoBoardFrames, ayoEvents, ayoStoreStatus, defaultLabels, findEvent, fmt, gameAccent, GameViewProps, SageLabels, SageTheme, useAyo, useGameEvents, useGraphics, usePlayback } from '@sagegames/react-headless';
import { FloatUp, gradientCss, Pop, row, shadowCss, stack, Stat, typeStyle, useBump, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';

const AYO_ID = 'game_ayo_001';
const BOARD_MAX = 760;
const COMPACT_MAX = 560;

/**
 * Pit buttons: no double-tap zoom on phones, and the hover glow only on devices that really hover
 * (so it doesn't stick after a tap on a touch screen).
 */
const PIT_CSS = `
.sg-ayo-pit { touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 140ms cubic-bezier(.2,.8,.3,1.2), filter 140ms; }
.sg-ayo-pit:not(:disabled):active { transform: scale(0.94); }
@media (hover: hover) and (pointer: fine) { .sg-ayo-pit:not(:disabled):hover { filter: brightness(1.12); } }
.sg-ayo-pit:focus-visible { outline: none; }
`;

interface PitProps {
  labels?: SageLabels;
  /** Wait before the seeds bump, so a sowing move ripples from pit to pit (ms). */
  sowDelay?: number;
  pit: number;
  seeds: number;
  size: number;
  theme: SageTheme;
  playable: boolean;
  lastBy: 'you' | 'cpu' | null;
  /** Seeds about to be captured from this pit. */
  doomed?: boolean;
  focused: boolean;
  disabled: boolean;
  onSow: (pit: number) => void;
}

/** One pit. Memoised so a move only redraws the pits that changed. */
const Pit = memo(function Pit({ labels = defaultLabels, sowDelay = 0, pit, seeds, size, theme, playable, lastBy, doomed = false, focused, disabled, onSow }: PitProps) {
  const c = theme.colors;
  const mine = pit < 6;
  const ring = doomed ? c.danger : lastBy === 'cpu' ? c.text : lastBy === 'you' || focused ? c.primary : playable ? alpha(c.primary, 0.45) : c.border;
  const dot = Math.max(5, Math.round(size * 0.11));
  const style: CSSProperties = {
    width: size,
    height: size,
    borderRadius: '50%',
    border: `${lastBy || focused ? 3 : 2}px solid ${ring}`,
    background: c.surfaceAlt,
    boxShadow: focused ? `0 0 0 3px ${alpha(c.primary, 0.35)}` : 'inset 0 3px 8px rgba(0,0,0,.35)',
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    padding: 0,
    color: c.text,
    cursor: mine && playable && !disabled ? 'pointer' : 'default',
    opacity: mine && !playable && !disabled ? 0.55 : 1,
  };
  const seedsRef = useBump<HTMLSpanElement>(seeds, sowDelay);
  const label = fmt(labels, mine ? labels.a11yYourPit : labels.a11yComputerPit, { pit: mine ? pit + 1 : pit - 5, n: seeds });
  const content = (
    <>
      <span ref={seedsRef} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, width: size * 0.56, opacity: doomed ? 0.45 : 1, transition: 'opacity 240ms' }} aria-hidden>
        {Array.from({ length: Math.min(seeds, 8) }, (_, i) => (
          <span key={i} style={{ width: dot, height: dot, borderRadius: '50%', background: mine ? gradientCss([c.primary, c.primaryAlt]) : '#f7f6f8' }} />
        ))}
      </span>
      <span style={{ ...typeStyle(theme, theme.typography.caption), position: 'absolute', bottom: size * 0.06, fontSize: Math.max(11, size * 0.2), fontVariantNumeric: 'tabular-nums' }} aria-hidden>
        {seeds}
      </span>
    </>
  );
  if (!mine) {
    return (
      <div role="img" aria-label={label} style={style}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      className="sg-ayo-pit"
      data-testid={`ayo-pit-${pit}`}
      aria-label={label}
      disabled={disabled || !playable}
      tabIndex={-1}
      onClick={() => onSow(pit)}
      style={style}
    >
      {content}
    </button>
  );
});

/** A store: a tall capsule beside the rows, or a slim bar above or below them on narrow screens. */
function Store({ seeds, label, size, theme, color, popKey, bar }: { seeds: number; label: string; size: number; theme: SageTheme; color: string; popKey: number | null; bar?: number }) {
  if (bar) {
    return (
      <Pop trigger={popKey}>
        <div style={{ width: bar, height: 34, boxSizing: 'border-box', borderRadius: 17, border: `2px solid ${alpha(color, 0.6)}`, background: alpha(color, 0.12), ...row(8, { alignItems: 'center', justifyContent: 'center' }) }}>
          <span style={{ ...typeStyle(theme, theme.typography.caption), color: theme.colors.textMuted }}>{label}</span>
          <span style={{ ...typeStyle(theme, theme.typography.numeric), color: theme.colors.text, fontSize: 18 }}>{seeds}</span>
        </div>
      </Pop>
    );
  }
  return (
    <Pop trigger={popKey}>
      <div
        style={{
          width: size,
          height: size * 2 + theme.spacing.sm,
          borderRadius: size / 2,
          border: `2px solid ${alpha(color, 0.6)}`,
          background: alpha(color, 0.12),
          display: 'grid',
          placeContent: 'center',
          textAlign: 'center',
        }}
      >
        <span style={{ ...typeStyle(theme, theme.typography.numeric), color: theme.colors.text, fontSize: Math.max(16, size * 0.42) }}>{seeds}</span>
        <span style={{ ...typeStyle(theme, theme.typography.caption), color: theme.colors.textMuted, fontSize: Math.max(9, size * 0.16), whiteSpace: 'nowrap' }}>{label}</span>
      </div>
    </Pop>
  );
}

export function AyoView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<AyoState>) {
  const motion = useMotion();
  const graphics = useGraphics(AYO_ID);
  const RichBoard = graphics?.art.Board;

  // Your sowing and the computer's reply, played back seed by seed.
  const pb = usePlayback(real, ayoBoardFrames, motion.reduced);
  const state = pb.state;
  const board = useAyo(state, dispatch, { paused: paused || pb.busy, ended });
  const { events, seq } = useGameEvents(state, ayoEvents, 'sow');
  // Room for the board (shared with the other games): its width, and the height left once the
  // launcher header, stats and status line are drawn. `wide` puts the stats beside the board
  // on wide, short screens such as a landscape phone or a laptop.
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, AYO_ID);

  // Keyboard: digits 1 to 6, or arrows and Enter, on the whole page while the game runs.
  useGameKeys((e) => board.onKey(e.key), !paused && !ended);

  // On narrow screens the stores move above and below the rows, so the six pits get the whole width.
  const side = room.wide;
  const compact = !side && room.width > 0 && room.width < COMPACT_MAX;
  const gap = compact ? 6 : theme.spacing.sm;
  const pad = compact ? theme.spacing.sm : theme.spacing.md;
  const border = 4;
  // Pits that fit both across and down. Below BOARD_MIN of height the page scrolls instead, like
  // the other games, so pits never get too small to tap.
  const columns = compact ? 6 : 8;
  const byWidth = (room.width - pad * 2 - border - gap * (columns - 1)) / columns;
  const extraRows = compact ? 2 * (34 + gap) : 0;
  const byHeight = (Math.max(BOARD_MIN, room.height) - pad * 2 - border - gap - extraRows) / 2;
  const pit = room.width ? Math.max(32, Math.floor(Math.min(byWidth, byHeight, 92))) : 0;
  const boardWidth = pit * columns + gap * (columns - 1) + pad * 2 + border;
  const rowsWidth = pit * 6 + gap * 5;

  const youGain = findEvent(events, 'seedsCaptured');
  const cpuGain = findEvent(events, 'seedsLost');
  const status = state.over
    ? null
    : pb.busy
      ? labels.computerMoving
      : labels.boardWaiting ??
        ayoStoreStatus(state, labels) ??
        (board.lastCpu
      ? board.lastCpu.captured > 0
        ? labels.computerCaptured.replace('{n}', String(board.lastCpu.captured))
        : labels.computerPlayed
      : labels.yourTurn);
  const disabled = paused || ended || board.locked || pb.busy;

  const stats = (
    <div style={side ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.stores[0]} align={side ? 'left' : 'center'} icon="star" />
      <Stat label={labels.computer} value={state.stores[1]} align={side ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={side ? 'left' : 'center'} />
    </div>
  );

  const boardEl = graphics && RichBoard ? (
    <div ref={room.board} style={{ position: 'relative', maxWidth: '100%' }}>
      <RichBoard state={state} model={board} playback={pb} look={graphics.look} animation={graphics.animation} motion={motion} theme={theme} labels={labels} width={room.width} height={Math.max(BOARD_MIN, room.height)} wide={room.wide} disabled={disabled} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={compact ? { bottom: 40 } : { top: '8%', right: pit }} />
    </div>
  ) : (
    <div
      ref={room.board}
      data-testid="ayo-board"
      style={{
        position: 'relative',
        width: boardWidth,
        maxWidth: '100%',
        padding: pad,
        borderRadius: theme.radii.xl,
        border: `2px solid ${alpha(accent, 0.55)}`,
        background: c.surface,
        boxShadow: shadowCss(theme, 'md'),
        ...(compact ? stack(gap, { alignItems: 'center', boxSizing: 'border-box' }) : row(gap, { alignItems: 'center', boxSizing: 'border-box' })),
      }}
    >
      <Store seeds={state.stores[1]} label={labels.computer} size={pit} theme={theme} color={c.textMuted} popKey={cpuGain ? seq : null} bar={compact ? rowsWidth : undefined} />
      <div style={stack(gap)}>
        {AYO_ROWS.map((pits, r) => (
          <div key={r} style={row(gap)}>
            {pits.map((p) => (
              <Pit
                key={p}
                labels={labels}
                pit={p}
                seeds={state.pits[p]}
                size={pit}
                theme={theme}
                playable={p < 6 && board.playable.has(p)}
                lastBy={board.lastCpu?.pit === p ? 'cpu' : board.lastYou?.pit === p ? 'you' : null}
                doomed={pb.doomed.has(p)}
                focused={p < 6 && p === board.focus && !disabled && board.playable.size > 0}
                disabled={disabled}
                onSow={board.sow}
              />
            ))}
          </div>
        ))}
      </div>
      <Store seeds={state.stores[0]} label={labels.you} size={pit} theme={theme} color={c.primary} popKey={youGain ? seq : null} bar={compact ? rowsWidth : undefined} />
      <FloatUp trigger={youGain ? seq : null} text={youGain ? `+${youGain.seeds}` : ''} color={c.success} style={compact ? { bottom: 40 } : { top: '8%', right: pit }} />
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
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.ayoKeysHint}</div>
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
