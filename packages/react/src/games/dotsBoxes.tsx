import React, { CSSProperties, memo, useCallback, useMemo } from 'react';
import { dotsBoxesPlayerMoves, DotsBoxesState, dotsGeometry } from '@sagegames/game-dots-boxes';
import {
  alpha,
  dotsBoxesEvents,
  dotsBoxesFrames,
  dotsBoxesScore,
  dotsBoxesStatus,
  dotsBoxesText,
  dotsDotName,
  dotsLayout,
  dotsLineEnds,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  usePlayback,
  usePointPick,
  useSkin,
} from '@sagegames/react-headless';
import { Pop, Stat, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { boardWidth, GridShell, levelName } from './ticTacToe/shell';

const DOTS_ID = 'game_dots_boxes_001';
const BOARD_MAX = 520;
const CPU_INK = '#64748b';

interface LineProps {
  line: number;
  value: number;
  x: number;
  y: number;
  w: number;
  h: number;
  thick: number;
  across: boolean;
  theme: SageTheme;
  accent: string;
  label: string;
  open: boolean;
  cursor: boolean;
  last: boolean;
  disabled: boolean;
  onTap: (line: number) => void;
}

const Line = memo(function Line({ line, value, x, y, w, h, thick, across, theme, accent, label, open, cursor, last, disabled, onTap }: LineProps) {
  const c = theme.colors;
  const motion = useMotion();
  const skin = useSkin(DOTS_ID);
  const ink = value > 0 ? accent : value < 0 ? CPU_INK : 'transparent';
  const style: CSSProperties = {
    position: 'absolute',
    left: x,
    top: y,
    width: w,
    height: h,
    padding: 0,
    border: 'none',
    background: 'transparent',
    display: 'grid',
    placeItems: 'center',
    cursor: open && !disabled ? 'pointer' : 'default',
    touchAction: 'manipulation',
    borderRadius: thick,
    boxShadow: cursor ? `inset 0 0 0 2px ${c.focus}` : 'none',
  };
  const bar: CSSProperties = {
    width: across ? '100%' : thick,
    height: across ? thick : '100%',
    borderRadius: thick,
    background: skin && value !== 0 ? 'none' : value !== 0 ? ink : alpha(c.text, skin ? 0.08 : 0.1),
    boxShadow: last && !skin ? `0 0 0 2px ${alpha(ink, 0.35)}` : 'none',
    transformOrigin: 'center',
    animation: value !== 0 && last && !motion.reduced ? `sg-pop ${Math.max(1, motion.ms('base'))}ms ease-out` : undefined,
  };
  return (
    <button type="button" className="sg-dots-line" data-testid={`dots-line-${line}`} aria-label={label} tabIndex={-1} disabled={disabled || !open} onClick={() => onTap(line)} style={style}>
      <span aria-hidden className="sg-dots-bar" style={bar}>
        {skin && value !== 0 ? <span style={{ display: 'block', margin: across ? `0 ${-thick}px` : `${-thick}px 0` }}>{skin.draw('line', across ? w + thick * 2 : thick, across ? thick : h + thick * 2, { mine: value > 0, seed: line % 5 })}</span> : null}
      </span>
    </button>
  );
});

const HOVER_CSS = `@media (hover: hover) and (pointer: fine) { .sg-dots-line:not(:disabled):hover .sg-dots-bar { background: rgba(127,127,127,0.55) !important; } }`;

export function DotsBoxesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DotsBoxesState>) {
  const motion = useMotion();
  // Your line and the computer's reply (a whole chain, box by box) played back one after the other.
  const pb = usePlayback(real, dotsBoxesFrames, motion.reduced);
  const state = pb.state;
  const text = dotsBoxesText(labels);
  const n = state.size;
  const g = dotsGeometry(n);
  const layout = useMemo(() => dotsLayout(n), [n]);
  const off = !!paused || !!ended || state.over || pb.busy;
  const moves = useMemo(() => (off ? [] : dotsBoxesPlayerMoves(state).map((l) => [l])), [state, off]);
  const play = useCallback((path: number[]) => dispatch('MOVE', { line: path[0] }), [dispatch]);
  const pick = usePointPick(moves, play, state.plies, layout);
  useGameEvents(state, dotsBoxesEvents, 'move');
  useGameKeys((e) => pick.onKey(e.key), !paused && !ended);
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const accent = gameAccent(theme, DOTS_ID);
  const skin = useSkin(DOTS_ID);
  const width = boardWidth(room);
  const margin = Math.max(14, Math.round(width * 0.06));
  const step = (width - margin * 2) / n;
  const thick = Math.max(5, Math.round(step * 0.09));
  const hit = Math.max(24, Math.round(step * 0.34));
  const dot = Math.max(8, Math.round(thick * 1.7));
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1]?.line;
  const [mine, theirs] = dotsBoxesScore(state);
  const status = pb.busy ? labels.computerMoving : dotsBoxesStatus(state, labels);
  const align = room.wide ? 'left' : 'center';
  const lineWho = (v: number) => (v > 0 ? text.a11yYours : v < 0 ? fmt(labels, text.a11yTheirs, { cpu: labels.computer }) : text.a11yOpen);

  const board = (
    <div ref={room.board} role="grid" aria-label={text.a11yBoard} data-testid="dots-boxes-board" style={{ position: 'relative', width, height: width, borderRadius: theme.radii.lg, background: skin ? 'none' : mix(accent, c.surface, 0.9), flex: 'none', userSelect: 'none', isolation: 'isolate' }}>
      {skin?.behind('board', width)}
      <style>{HOVER_CSS}</style>
      {state.boxes.map((v, b) => {
        const r = Math.floor(b / n);
        const col = b % n;
        const who = v > 0 ? text.a11yBoxYours : v < 0 ? fmt(labels, text.a11yBoxTheirs, { cpu: labels.computer }) : labels.a11yEmpty;
        return (
          <div
            key={`b${b}`}
            role="img"
            aria-label={fmt(labels, text.a11yBox, { name: `${dotsDotName(r, col)}`, who })}
            data-testid={`dots-box-${b}`}
            style={{ position: 'absolute', left: margin + col * step + thick / 2, top: margin + r * step + thick / 2, width: step - thick, height: step - thick, display: 'grid', placeItems: 'center' }}
          >
            {v !== 0 ? (
              <Pop trigger={v}>
                {skin ? skin.draw('box', step - thick * 1.6, step - thick * 1.6, { mine: v > 0, seed: b % 4 }) : <span aria-hidden style={{ display: 'block', width: (step - thick) * 0.78, height: (step - thick) * 0.78, borderRadius: theme.radii.md, background: alpha(v > 0 ? accent : CPU_INK, 0.42) }} />}
              </Pop>
            ) : null}
          </div>
        );
      })}
      {state.lines.map((v, l) => {
        const [[r1, c1]] = g.ends(l);
        const across = g.isAcross(l);
        const x = margin + c1 * step;
        const y = margin + r1 * step;
        const { from, to } = dotsLineEnds(n, l);
        return (
          <Line
            key={l}
            line={l}
            value={v}
            x={across ? x + dot / 2 : x - hit / 2}
            y={across ? y - hit / 2 : y + dot / 2}
            w={across ? step - dot : hit}
            h={across ? hit : step - dot}
            thick={thick}
            across={across}
            theme={theme}
            accent={accent}
            label={`${fmt(labels, text.a11yLine, { from, to })}, ${lineWho(v)}`}
            open={v === 0}
            cursor={!disabled && pick.cursor === l}
            last={l === last}
            disabled={disabled}
            onTap={pick.tap}
          />
        );
      })}
      {Array.from({ length: (n + 1) * (n + 1) }, (_, d) => (
        <span
          key={`d${d}`}
          aria-hidden
          style={{ position: 'absolute', left: margin + (d % (n + 1)) * step - dot / 2, top: margin + Math.floor(d / (n + 1)) * step - dot / 2, width: dot, height: dot, borderRadius: '50%', background: skin ? 'none' : c.text, pointerEvents: 'none' }}
        >
          {skin?.draw('dot', dot)}
        </span>
      ))}
    </div>
  );

  return (
    <GridShell
      theme={theme}
      room={room}
      stats={
        <>
          <Stat label={labels.you} value={mine} align={align} />
          <Stat label={labels.computer} value={theirs} align={align} />
          <Stat label={text.level} value={levelName(labels, state.level)} align={align} />
        </>
      }
      status={status}
      statusKey={state.plies}
      board={board}
      hint={labels.boardKeysHint}
    />
  );
}
