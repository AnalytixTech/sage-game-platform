import React, { CSSProperties, memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AyoState } from '@sagegames/game-ayo';
import { alpha, AYO_ROWS, ayoEvents, findEvent, gameAccent, GameViewProps, SageTheme, useAyo, useGameEvents } from '@sagegames/react-headless';
import { FloatUp, gradientCss, Pop, row, shadowCss, stack, Stat, typeStyle } from '../ui';

const AYO_ID = 'game_ayo_001';
const BOARD_MAX = 760;
const SIDE_PANEL_MIN = 900;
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

/** Width of the container and the height of the window, kept up to date. */
function useSpace<T extends HTMLElement>(): [React.RefObject<T>, number, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    if (typeof ResizeObserver === 'undefined') return () => window.removeEventListener('resize', onResize);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return [ref, width, height];
}

interface PitProps {
  pit: number;
  seeds: number;
  size: number;
  theme: SageTheme;
  playable: boolean;
  lastBy: 'you' | 'cpu' | null;
  focused: boolean;
  disabled: boolean;
  onSow: (pit: number) => void;
}

/** One pit. Memoised so a move only redraws the pits that changed. */
const Pit = memo(function Pit({ pit, seeds, size, theme, playable, lastBy, focused, disabled, onSow }: PitProps) {
  const c = theme.colors;
  const mine = pit < 6;
  const ring = lastBy === 'cpu' ? c.text : lastBy === 'you' || focused ? c.primary : playable ? alpha(c.primary, 0.45) : c.border;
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
  const label = `${mine ? 'Your' : 'Computer'} pit ${mine ? pit + 1 : pit - 5}, ${seeds} seeds`;
  const content = (
    <>
      <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, width: size * 0.56 }} aria-hidden>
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

export function AyoView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<AyoState>) {
  const board = useAyo(state, dispatch, { paused, ended });
  const { events, seq } = useGameEvents(state, ayoEvents);
  const [ref, width, windowHeight] = useSpace<HTMLDivElement>();
  const c = theme.colors;
  const accent = gameAccent(theme, AYO_ID);

  // Keyboard: digits 1 to 6, or arrows and Enter. Listens on the whole window while the game runs,
  // so it keeps working after a click anywhere, and is attached once (the handler reads the latest state).
  const onKey = useRef(board.onKey);
  onKey.current = board.onKey;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (onKey.current(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Side panel next to the board when there is room; otherwise stats above it. On narrow screens
  // the stores move above and below the rows, so the six pits get the whole width.
  const side = width >= SIDE_PANEL_MIN;
  const compact = width > 0 && width < COMPACT_MAX;
  const boardSpace = Math.min(side ? width - 260 - theme.spacing.lg : width, BOARD_MAX);
  const gap = compact ? 6 : theme.spacing.sm;
  const pad = compact ? theme.spacing.sm : theme.spacing.md;
  // Fit both the free width and the window height (leaving room for the launcher header, stats
  // and status line on short screens such as a landscape phone).
  const columns = compact ? 6 : 8;
  const byWidth = (boardSpace - pad * 2 - gap * (columns - 1)) / columns;
  const extraRows = compact ? 2 * (34 + gap) : 0;
  const byHeight = (windowHeight - (side ? 180 : 260) - pad * 2 - gap - extraRows) / 2;
  const pit = Math.max(32, Math.floor(Math.min(byWidth, byHeight, 92)));
  const boardWidth = pit * columns + gap * (columns - 1) + pad * 2;
  const rowsWidth = pit * 6 + gap * 5;

  const youGain = findEvent(events, 'seedsCaptured');
  const cpuGain = findEvent(events, 'seedsLost');
  const status = state.over
    ? null
    : board.lastCpu
      ? board.lastCpu.captured > 0
        ? labels.computerCaptured.replace('{n}', String(board.lastCpu.captured))
        : labels.computerPlayed
      : labels.yourTurn;
  const disabled = paused || ended || board.locked;

  const stats = (
    <div style={side ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={labels.you} value={state.stores[0]} align={side ? 'left' : 'center'} icon="star" />
      <Stat label={labels.computer} value={state.stores[1]} align={side ? 'left' : 'center'} />
      <Stat label={labels.moves} value={state.moves} align={side ? 'left' : 'center'} />
    </div>
  );

  const boardEl = (
    <div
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
                pit={p}
                seeds={state.pits[p]}
                size={pit}
                theme={theme}
                playable={p < 6 && board.playable.has(p)}
                lastBy={board.lastCpu?.pit === p ? 'cpu' : board.lastYou?.pit === p ? 'you' : null}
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

  return (
    <div ref={ref} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      <style>{PIT_CSS}</style>
      {!side && stats}
      {status && (
        <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: c.textMuted, textAlign: 'center' }}>
          {status}
        </div>
      )}
      <div style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        {boardEl}
        {side && (
          <div style={stack(theme.spacing.md, { width: 240, flexShrink: 0 })}>
            {stats}
            <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{labels.ayoKeysHint}</div>
          </div>
        )}
      </div>
    </div>
  );
}
