import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { CROSS, FILL, NONOGRAM_GAME_ID, NonogramMark, NonogramState } from '@sagegames/game-nonogram';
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
  nonogramStrokeMark,
  nonogramWords,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

type Tool = typeof FILL | typeof CROSS;

/** A light wash over a cell that fades out (a finished line), staggered into a sweep. */
function Flash({ trigger, delay, color }: { trigger: number | null; delay: number; color: string }) {
  const motion = useMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (trigger === null || motion.reduced) return;
    opacity.setValue(0);
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(opacity, { toValue: 0.7, duration: 110, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 450, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color, opacity }} />;
}

export function NonogramView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<NonogramState>) {
  const t = nonogramWords(labels);
  const c = theme.colors;
  const skin = useSkin(NONOGRAM_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, NONOGRAM_GAME_ID);
  const room = useBoardFit(560, theme.spacing.lg, { sidePanel: true });
  const { events, seq } = useGameEvents(state, nonogramEvents, 'move');
  const [tool, setTool] = useState<Tool>(FILL);
  const off = !!paused || !!ended || state.completed;

  const maxRowClue = Math.max(1, ...state.rowClues.map((cl) => cl.length));
  const maxColClue = Math.max(1, ...state.colClues.map((cl) => cl.length));
  const cellSize = Math.max(14, Math.floor(Math.min((room.width - 8) / (state.cols + maxRowClue * 0.6 + 0.3), (room.height - 8) / (state.rows + maxColClue * 0.55 + 0.3))));
  const rowClueW = Math.ceil(cellSize * (maxRowClue * 0.6 + 0.3));
  const colClueH = Math.ceil(cellSize * (maxColClue * 0.55 + 0.3));
  const wide = room.wide;
  const ink = state.completed ? accent : mix(c.text, accent, 0.25);

  const act = (cell: number, useTool: Tool) => {
    if (off) return;
    dispatch('MARK', { cells: [cell], mark: nonogramStrokeMark(state.marks[cell], useTool) });
  };

  const flashed = new Map<number, number>();
  const shaken = new Set<number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => flashed.set(cell, Math.min(flashed.get(cell) ?? Infinity, order)));
    if (e.kind === 'mistake') shaken.add(e.cell);
  });
  const solved = findEvent(events, 'solved');

  const clueText = (done: boolean) => [{ fontSize: Math.max(9, Math.round(cellSize * 0.46)), color: skin ? alpha(skin.color('clue'), done ? 0.45 : 1) : done ? alpha(c.textMuted, 0.6) : c.text, fontVariant: ['tabular-nums' as const] }, font(theme, 'bold')];

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      {state.showMistakes && <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />}
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
      <Stat label={labels.score} value={Math.max(0, state.bonus - state.penalty)} align="center" />
    </View>
  );
  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { textAlign: 'center', color: state.completed ? c.success : state.lastCells.some((x) => state.wrong[x]) ? c.danger : c.textMuted }]}>
      {nonogramStatus(state, labels)}
    </Text>
  );
  const tools = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
      <Button compact variant={tool === FILL ? 'primary' : 'ghost'} label={t.fillTool} accessibilityLabel={`${t.fillTool}: ${tool === FILL ? 'on' : 'off'}`} onPress={() => setTool(FILL)} disabled={off} />
      <Button compact variant={tool === CROSS ? 'primary' : 'ghost'} label={t.crossTool} accessibilityLabel={`${t.crossTool}: ${tool === CROSS ? 'on' : 'off'}`} onPress={() => setTool(CROSS)} disabled={off} />
      <Button compact icon="bulb" variant="ghost" label={labels.hint} onPress={() => !off && dispatch('HINT', {})} disabled={off} />
    </View>
  );

  const board = (
    <Shake trigger={findEvent(events, 'mistake') ? seq : null}>
      <View onLayout={room.onBoardLayout} testID="nonogram" accessibilityLabel={fmt(labels, t.board, { rows: state.rows, cols: state.cols })} style={[{ padding: 4, borderRadius: theme.radii.md, backgroundColor: c.surface }, skin ? bare : shadowStyle(theme, 'md')]}>
        {skin?.behind('board', rowClueW + cellSize * state.cols + 8, colClueH + cellSize * state.rows + 8, { cols: state.cols, rows: state.rows, left: rowClueW + 4, top: colClueH + 4, size: cellSize })}
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: rowClueW, height: colClueH }} />
          {state.colClues.map((clue, col) => (
            <View key={col} accessibilityLabel={nonogramClueName(state, 'col', col, labels)} style={{ width: cellSize, height: colClueH, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 3 }}>
              {(clue.length ? clue : [0]).map((n, k) => (
                <Text key={k} style={clueText(nonogramLineDone(state, 'col', col))}>
                  {n}
                </Text>
              ))}
            </View>
          ))}
        </View>
        {Array.from({ length: state.rows }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            <View accessibilityLabel={nonogramClueName(state, 'row', r, labels)} style={{ width: rowClueW, height: cellSize, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: Math.round(cellSize * 0.18), paddingRight: 4 }}>
              {(state.rowClues[r].length ? state.rowClues[r] : [0]).map((n, k) => (
                <Text key={k} style={clueText(nonogramLineDone(state, 'row', r))}>
                  {n}
                </Text>
              ))}
            </View>
            {Array.from({ length: state.cols }, (_, col) => {
              const i = r * state.cols + col;
              return (
                <NonoCell
                  key={i}
                  index={i}
                  theme={theme}
                  ink={ink}
                  skin={skin}
                  cellSize={cellSize}
                  mark={state.marks[i]}
                  wrong={state.wrong[i]}
                  edgeRight={(col + 1) % 5 === 0 && col + 1 < state.cols}
                  edgeBottom={(r + 1) % 5 === 0 && r + 1 < state.rows}
                  name={nonogramCellName(state, i, labels)}
                  paused={!!paused}
                  shake={shaken.has(i) ? seq : null}
                  flash={flashed.has(i) ? seq : null}
                  flashDelay={(flashed.get(i) ?? 0) * 30}
                  tool={tool}
                  onAct={act}
                />
              );
            })}
          </View>
        ))}
        <Confetti fire={solved ? seq : null} />
      </View>
    </Shake>
  );

  if (wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md, alignItems: 'center' }}>
          {stats}
          {statusEl}
          {tools}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {tools}
    </View>
  );
}

const NonoCell = React.memo(function NonoCell({
  index,
  theme,
  ink,
  skin,
  cellSize,
  mark,
  wrong,
  edgeRight,
  edgeBottom,
  name,
  paused,
  shake,
  flash,
  flashDelay,
  tool,
  onAct,
}: {
  index: number;
  theme: SageTheme;
  ink: string;
  skin: Skin | null;
  cellSize: number;
  mark: NonogramMark;
  wrong: boolean;
  edgeRight: boolean;
  edgeBottom: boolean;
  name: string;
  paused: boolean;
  shake: number | null;
  flash: number | null;
  flashDelay: number;
  tool: Tool;
  onAct: (cell: number, tool: Tool) => void;
}) {
  const c = theme.colors;
  const line = alpha(c.text, 0.18);
  const guide = alpha(c.text, 0.5);
  return (
    <Shake trigger={shake}>
      <Pressable
        testID={`nonogram-cell-${index}`}
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={() => onAct(index, tool)}
        onLongPress={() => onAct(index, CROSS)}
        delayLongPress={350}
        style={{
          width: cellSize,
          height: cellSize,
          backgroundColor: skin ? 'transparent' : c.surface,
          borderTopWidth: skin ? 0 : 0.5,
          borderLeftWidth: skin ? 0 : 0.5,
          borderRightWidth: skin ? 0 : edgeRight ? 2 : 0.5,
          borderBottomWidth: skin ? 0 : edgeBottom ? 2 : 0.5,
          borderTopColor: line,
          borderLeftColor: line,
          borderRightColor: edgeRight ? guide : line,
          borderBottomColor: edgeBottom ? guide : line,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {paused ? null : mark === FILL && skin ? (
          skin.behind('stitch', cellSize, cellSize, { wrong })
        ) : mark === FILL ? (
          <View style={{ position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderRadius: Math.max(1, Math.round(cellSize * 0.12)), backgroundColor: wrong ? c.danger : ink }} />
        ) : mark === CROSS ? (
          <View style={{ width: Math.max(3, Math.round(cellSize * 0.2)), height: Math.max(3, Math.round(cellSize * 0.2)), borderRadius: cellSize, backgroundColor: wrong ? c.danger : alpha(skin?.color('clue') ?? c.text, 0.45) }} />
        ) : null}
        <Flash trigger={flash} delay={flashDelay} color={alpha(c.success, 0.45)} />
      </Pressable>
    </Shake>
  );
});
