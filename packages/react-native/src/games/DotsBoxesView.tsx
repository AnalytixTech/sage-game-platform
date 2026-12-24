import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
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
import { Pop, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { fitWidth, GridShell, levelName } from './TicTacToe/Shell';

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
  last: boolean;
  disabled: boolean;
  onTap: (line: number) => void;
}

const Line = memo(function Line({ line, value, x, y, w, h, thick, across, theme, accent, label, open, last, disabled, onTap }: LineProps) {
  const skin = useSkin(DOTS_ID);
  const ink = value > 0 ? accent : value < 0 ? CPU_INK : alpha(theme.colors.text, 0.1);
  return (
    <Pressable
      testID={`dots-line-${line}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || !open }}
      disabled={disabled || !open}
      onPress={() => onTap(line)}
      style={{ position: 'absolute', left: x, top: y, width: w, height: h, alignItems: 'center', justifyContent: 'center' }}
    >
      <Pop trigger={last ? value : 0} style={{ width: across ? '100%' : thick, height: across ? thick : '100%' }}>
        <View style={{ width: '100%', height: '100%', borderRadius: thick, backgroundColor: skin && value !== 0 ? 'transparent' : ink }}>
          {skin && value !== 0 ? <View style={{ position: 'absolute', left: across ? -thick : 0, top: across ? 0 : -thick }}>{skin.draw('line', across ? w + thick * 2 : thick, across ? thick : h + thick * 2, { mine: value > 0, seed: line % 5 })}</View> : null}
        </View>
      </Pop>
    </Pressable>
  );
});

export function DotsBoxesView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<DotsBoxesState>) {
  const motion = useMotion();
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
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, DOTS_ID);
  const skin = useSkin(DOTS_ID);
  const width = fitWidth(room);
  const margin = Math.max(14, Math.round(width * 0.06));
  const step = (width - margin * 2) / n;
  const thick = Math.max(5, Math.round(step * 0.09));
  const hit = Math.max(28, Math.round(step * 0.36));
  const dot = Math.max(8, Math.round(thick * 1.7));
  const disabled = off || pick.locked;
  const last = state.lastMoves[state.lastMoves.length - 1]?.line;
  const [mine, theirs] = dotsBoxesScore(state);
  const status = pb.busy ? labels.computerMoving : dotsBoxesStatus(state, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const lineWho = (v: number) => (v > 0 ? text.a11yYours : v < 0 ? fmt(labels, text.a11yTheirs, { cpu: labels.computer }) : text.a11yOpen);

  const board = (
    <View testID="dots-boxes-board" accessibilityLabel={text.a11yBoard} onLayout={room.onBoardLayout} style={{ width, height: width, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.9) }}>
      {skin?.behind('board', width)}
      {state.boxes.map((v, b) => {
        const r = Math.floor(b / n);
        const col = b % n;
        const who = v > 0 ? text.a11yBoxYours : v < 0 ? fmt(labels, text.a11yBoxTheirs, { cpu: labels.computer }) : labels.a11yEmpty;
        const side = (step - thick) * 0.78;
        return (
          <View
            key={`b${b}`}
            accessible
            accessibilityLabel={fmt(labels, text.a11yBox, { name: dotsDotName(r, col), who })}
            style={{ position: 'absolute', left: margin + col * step + thick / 2, top: margin + r * step + thick / 2, width: step - thick, height: step - thick, alignItems: 'center', justifyContent: 'center' }}
          >
            {v !== 0 ? (
              <Pop trigger={v}>
                {skin ? skin.draw('box', step - thick * 1.6, step - thick * 1.6, { mine: v > 0, seed: b % 4 }) : <View style={{ width: side, height: side, borderRadius: theme.radii.md, backgroundColor: alpha(v > 0 ? accent : CPU_INK, 0.42) }} />}
              </Pop>
            ) : null}
          </View>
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
            last={l === last}
            disabled={disabled}
            onTap={pick.tap}
          />
        );
      })}
      {Array.from({ length: (n + 1) * (n + 1) }, (_, d) => (
        <View
          key={`d${d}`}
          pointerEvents="none"
          style={{ position: 'absolute', left: margin + (d % (n + 1)) * step - dot / 2, top: margin + Math.floor(d / (n + 1)) * step - dot / 2, width: dot, height: dot, borderRadius: dot, backgroundColor: skin ? 'transparent' : c.text }}
        >
          {skin?.draw('dot', dot)}
        </View>
      ))}
    </View>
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
    />
  );
}
