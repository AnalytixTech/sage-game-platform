import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import type { SudokuState } from '@sagegames/game-sudoku';
import { alpha, fmt, GameEvent, GameViewProps, SageLabels, SageTheme, sudokuEvents, useGameEvents, useSudoku, Skin, sudokuBox, sudokuWash, useSkin } from '@sagegames/react-headless';
import { Button, font, Pop, shadowStyle, Shake, SIDE_PANEL, squareFit, Stat, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

/** A light wash over a cell that fades out (completed row/column/box), staggered into a sweep. */
function Flash({ trigger, delay, color }: { trigger: number | null; delay: number; color: string }) {
  const motion = useMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (trigger === null || motion.reduced) return;
    opacity.setValue(0);
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(opacity, { toValue: 0.75, duration: 120, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 520, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color, opacity }} />;
}

export function SudokuView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<SudokuState>) {
  const sudoku = useSudoku(state, dispatch);
  const { events, seq } = useGameEvents(state, sudokuEvents);
  const room = useBoardFit(460, theme.spacing.lg, { sidePanel: true });
  const boardWidth = squareFit(room);
  const c = theme.colors;
  const n = sudoku.size;
  const skin = useSkin('game_sudoku_001');
  const frame = skin ? 10 : 2;
  const cellSize = Math.floor((boardWidth - frame * 2) / n);
  const regionLine = alpha(c.text, 0.4);
  const box = sudokuBox(sudoku);

  // Which cells animate this time: popped, shaken, or swept (with their position in the sweep).
  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => sweep.set(cell, Math.min(sweep.get(cell) ?? Infinity, order)));
  });

  const controlsWidth = room.wide ? SIDE_PANEL : boardWidth;
  const padColumns = room.wide ? Math.min(n, 3) : n <= 6 ? n : Math.ceil(n / 2);
  const padButton = Math.floor((controlsWidth - (padColumns - 1) * 8) / padColumns);
  const padHeight = room.wide && n > 6 ? 48 : 56;

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
    </View>
  );

  const board = (
    <View onLayout={room.onBoardLayout} style={[{ padding: frame, borderRadius: theme.radii.md, backgroundColor: regionLine, overflow: skin ? 'visible' : 'hidden' }, skin ? bare : shadowStyle(theme, 'md')]}>
      {skin?.behind('board', cellSize * n + frame * 2, cellSize * n + frame * 2, { n, bw: box.w, bh: box.h, pad: frame })}
      <View style={{ width: cellSize * n, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: skin ? 'transparent' : c.border, borderRadius: Math.max(2, theme.radii.md - 2), overflow: 'hidden' }}>
        {Array.from({ length: n * n }, (_, i) => {
          const info = sudoku.cell(i);
          const bg = skin ? sudokuWash(skin, theme, info) : info.selected ? c.cellSelected : info.wrong ? c.cellConflict : info.sameValue ? alpha(c.primary, 0.22) : info.peer ? c.cellPeer : c.surface;
          const b = info.borders;
          return (
            <SudokuCell
              key={i}
              labels={labels}
              index={i}
              n={n}
              theme={theme}
              cellSize={cellSize}
              value={info.value}
              given={info.given}
              wrong={info.wrong}
              selected={info.selected}
              background={bg}
              skin={skin}
              borders={`${b.top ? 'T' : ''}${b.right ? 'R' : ''}${b.bottom ? 'B' : ''}${b.left ? 'L' : ''}`}
              notesKey={info.notes.join('')}
              paused={!!paused}
              pop={popped.has(i) ? seq : null}
              shake={shaken.has(i) ? seq : null}
              sweep={sweep.has(i) ? seq : null}
              sweepDelay={(sweep.get(i) ?? 0) * 45}
              onSelect={sudoku.select}
            />
          );
        })}
      </View>
    </View>
  );

  const pad = (
    <View style={{ width: controlsWidth, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {Array.from({ length: n }, (_, d) => {
        const digit = d + 1;
        const left = Math.max(0, n - sudoku.digitCounts[digit]);
        const done = left === 0;
        return (
          <Pressable
            key={digit}
            accessibilityRole="button"
            accessibilityLabel={fmt(labels, sudoku.notesMode ? labels.a11yNoteDigit : labels.a11yEnterDigit, { digit })}
            disabled={paused || ended || done}
            onPress={() => sudoku.input(digit)}
            style={({ pressed }) => [
              {
                width: padButton,
                height: padHeight,
                borderRadius: theme.radii.md,
                backgroundColor: pressed ? c.cellSelected : c.surfaceAlt,
                borderWidth: 1,
                borderColor: pressed ? c.primary : c.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: done ? 0.35 : 1,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
              skin ? bare : pressed ? null : shadowStyle(theme, 'sm'),
            ]}
          >
            {skin?.behind('pad', padButton, padHeight)}
            <Text style={[{ fontSize: 22, color: skin ? alpha(skin.color('printed'), sudoku.notesMode ? 0.6 : 1) : sudoku.notesMode ? c.textMuted : c.text }, font(theme, 'bold')]}>{digit}</Text>
            <Text style={[{ fontSize: 10, color: skin ? alpha(skin.color('printed'), 0.7) : c.textMuted, marginTop: -2 }, font(theme, 'medium')]}>{done ? '✓' : left}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const tools = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, width: controlsWidth }}>
      <Button
        compact
        icon="pencil"
        variant={sudoku.notesMode ? 'primary' : 'ghost'}
        label={labels.notes}
        accessibilityLabel={`${labels.notes}: ${sudoku.notesMode ? 'on' : 'off'}`}
        onPress={sudoku.toggleNotes}
        style={{ flex: 1 }}
      />
      <Button compact icon="erase" variant="ghost" label={labels.erase} onPress={sudoku.erase} disabled={paused || ended} style={{ flex: 1 }} />
      <Button compact icon="bulb" variant="ghost" label={labels.hint} onPress={sudoku.hint} disabled={paused || ended} style={{ flex: 1 }} />
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md, alignItems: 'center' }}>
          {stats}
          {pad}
          {tools}
        </View>
      </View>
    );
  }

  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {board}
      {pad}
      {tools}
    </View>
  );
}

/**
 * One cell. Memoised on plain values, so the 250ms clock tick and battle updates redraw only the
 * cells that actually changed instead of all 81.
 */
const SudokuCell = React.memo(function SudokuCell({
  labels,
  index,
  n,
  theme,
  cellSize,
  value,
  given,
  wrong,
  selected,
  background,
  skin,
  borders,
  notesKey,
  paused,
  pop,
  shake,
  sweep,
  sweepDelay,
  onSelect,
}: {
  labels: SageLabels;
  index: number;
  n: number;
  theme: SageTheme;
  cellSize: number;
  value: number;
  given: boolean;
  wrong: boolean;
  selected: boolean;
  background: string;
  skin: Skin | null;
  borders: string;
  notesKey: string;
  paused: boolean;
  pop: number | null;
  shake: number | null;
  sweep: number | null;
  sweepDelay: number;
  onSelect: (index: number) => void;
}) {
  const c = theme.colors;
  const regionLine = alpha(c.text, 0.4);
  const noteColumns = Math.ceil(Math.sqrt(n));
  const thick = skin ? 0 : 2;
  const thin = skin ? 0 : 0.5;
  const edge = (side: string) => borders.includes(side);
  return (
    <Shake trigger={shake}>
      <Pressable
        testID={`sudoku-cell-${index}`}
        accessibilityRole="button"
        accessibilityLabel={`${fmt(labels, labels.a11yCell, { row: Math.floor(index / n) + 1, col: (index % n) + 1 })}, ${value ? value : labels.a11yEmpty}`}
        onPress={() => onSelect(index)}
        style={{
          width: cellSize,
          height: cellSize,
          backgroundColor: background,
          borderTopWidth: edge('T') ? thick : thin,
          borderLeftWidth: edge('L') ? thick : thin,
          borderRightWidth: edge('R') ? thick : thin,
          borderBottomWidth: edge('B') ? thick : thin,
          borderTopColor: edge('T') ? regionLine : c.border,
          borderLeftColor: edge('L') ? regionLine : c.border,
          borderRightColor: edge('R') ? regionLine : c.border,
          borderBottomColor: edge('B') ? regionLine : c.border,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: skin ? 5 : 0,
        }}
      >
        <Flash trigger={sweep} delay={sweepDelay} color={alpha(c.success, 0.55)} />
        {selected && <View pointerEvents="none" style={{ position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderWidth: 2, borderColor: c.primary, borderRadius: 4 }} />}
        {paused ? null : value !== 0 ? (
          <Pop trigger={pop} peak={1.3}>
            <Text style={[{ fontSize: cellSize * 0.52, color: skin ? skin.color(wrong ? 'mistake' : given ? 'printed' : 'written') : wrong ? c.danger : given ? c.text : c.primary, fontVariant: ['tabular-nums'] }, font(theme, given ? 'bold' : 'medium')]}>{value}</Text>
          </Pop>
        ) : notesKey.length > 0 ? (
          <View style={{ width: cellSize - 6, flexDirection: 'row', flexWrap: 'wrap' }}>
            {Array.from({ length: n }, (_, d) => (
              <Text key={d} style={{ width: (cellSize - 6) / noteColumns, textAlign: 'center', fontSize: Math.max(8, cellSize / (noteColumns * 1.6)), color: skin ? alpha(skin.color('written'), 0.85) : c.textMuted }}>
                {notesKey.includes(String(d + 1)) ? d + 1 : ' '}
              </Text>
            ))}
          </View>
        ) : null}
      </Pressable>
    </Shake>
  );
});
