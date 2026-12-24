import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { MATH_CAGE_GAME_ID, MathCageState } from '@sagegames/game-math-cage';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameEvent,
  GameViewProps,
  mathCageAnchor,
  mathCageCellName,
  mathCageColors,
  mathCageEvents,
  mathCageLabel,
  mathCageNotes,
  mathCageRemaining,
  mathCageStatus,
  mathCageTint,
  mathCageWalls,
  mathCageWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, shadowStyle, Shake, SIDE_PANEL, squareFit, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

/** A light wash over a cell that fades out (a finished cage, row or column), staggered into a sweep. */
function Flash({ trigger, delay, color }: { trigger: number | null; delay: number; color: string }) {
  const motion = useMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (trigger === null || motion.reduced) return;
    opacity.setValue(0);
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(opacity, { toValue: 0.7, duration: 120, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color, opacity }} />;
}

export function MathCageView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<MathCageState>) {
  const t = mathCageWords(labels);
  const c = theme.colors;
  const n = state.size;
  const skin = useSkin(MATH_CAGE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, MATH_CAGE_GAME_ID);
  const room = useBoardFit(480, theme.spacing.lg, { sidePanel: true });
  const { events, seq } = useGameEvents(state, mathCageEvents, 'move');
  const [selected, setSelected] = useState(0);
  const [notesMode, setNotesMode] = useState(false);
  const off = !!paused || !!ended || state.completed;

  const input = (digit: number) => {
    if (off) return;
    if (notesMode && !state.values[selected]) dispatch('NOTE', { cell: selected, value: digit });
    else dispatch('ENTER', { cell: selected, value: digit });
  };
  const select = useCallback((cell: number) => setSelected(cell), []);

  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((cell, order) => sweep.set(cell, Math.min(sweep.get(cell) ?? Infinity, order)));
  });
  const solved = findEvent(events, 'solved');

  const boardWidth = squareFit(room);
  const frame = skin ? 12 : 4;
  const cellSize = Math.floor((boardWidth - frame * 2) / n);
  const colors = mathCageColors(state);
  const cells = state.cageOf.map((k, i) => {
    const w = mathCageWalls(state, i);
    return `${(colors[k] % 4) + 1}${+w.top}${+w.right}${+w.bottom}${+w.left}`;
  }).join(' ');
  const remaining = mathCageRemaining(state);
  const wall = mix(c.text, accent, 0.35);
  const wide = room.wide;
  const controlsWidth = wide ? SIDE_PANEL : cellSize * n + frame * 2;
  const padColumns = wide ? 3 : n;
  const padButton = Math.floor((controlsWidth - (padColumns - 1) * 8) / padColumns);
  const selR = Math.floor(selected / n);
  const selC = selected % n;

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={labels.mistakes} value={state.mistakes} align="center" icon="cross" />
      <Stat label={labels.hints} value={state.hintsUsed} align="center" icon="bulb" />
      <Stat label={labels.score} value={Math.max(0, state.score)} align="center" />
    </View>
  );
  const statusEl = (
    <Text
      accessibilityLiveRegion="polite"
      style={[typeStyle(theme, theme.typography.body), { textAlign: 'center', color: state.completed ? c.success : state.lastCell >= 0 && state.wrong[state.lastCell] ? c.danger : c.textMuted }]}
    >
      {mathCageStatus(state, labels)}
    </Text>
  );

  const board = (
    <View onLayout={room.onBoardLayout} style={[{ padding: frame, borderRadius: theme.radii.md, backgroundColor: wall }, skin ? bare : shadowStyle(theme, 'md')]}>
      {skin?.behind('board', cellSize * n + frame * 2, cellSize * n + frame * 2, { n, pad: frame, cells })}
      <View testID="math-cage" accessibilityLabel={fmt(labels, t.board, { size: n })} style={{ width: cellSize * n, flexDirection: 'row', flexWrap: 'wrap', borderRadius: Math.max(2, theme.radii.md - 3), overflow: 'hidden' }}>
        {Array.from({ length: n * n }, (_, i) => {
          const k = state.cageOf[i];
          const cage = state.cages[k];
          const w = mathCageWalls(state, i);
          return (
            <CageCell
              key={i}
              index={i}
              theme={theme}
              cellSize={cellSize}
              n={n}
              value={state.values[i]}
              notesKey={mathCageNotes(state.notes[i], n).join(',')}
              wrong={state.wrong[i]}
              selected={selected === i && !off}
              peer={!off && (Math.floor(i / n) === selR || i % n === selC)}
              tint={skin ? skin.color(`cage${(colors[k] % 4) + 1}`) : mathCageTint(theme, accent, colors[k])}
              skin={skin}
              wall={wall}
              walls={`${+w.top}${+w.right}${+w.bottom}${+w.left}`}
              tag={mathCageAnchor(cage) === i ? mathCageLabel(cage) : ''}
              name={mathCageCellName(state, i, labels)}
              paused={!!paused}
              pop={popped.has(i) ? seq : null}
              shake={shaken.has(i) ? seq : null}
              sweep={sweep.has(i) ? seq : null}
              sweepDelay={(sweep.get(i) ?? 0) * 50}
              onSelect={select}
            />
          );
        })}
      </View>
      <Confetti fire={solved ? seq : null} />
    </View>
  );

  const pad = (
    <View style={{ width: controlsWidth, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {Array.from({ length: n }, (_, d) => {
        const digit = d + 1;
        const left = Math.max(0, remaining[digit]);
        return (
          <Pressable
            key={digit}
            accessibilityRole="button"
            accessibilityLabel={fmt(labels, notesMode ? labels.a11yNoteDigit : labels.a11yEnterDigit, { digit })}
            disabled={off}
            onPress={() => input(digit)}
            style={({ pressed }) => [
              {
                width: padButton,
                height: 54,
                borderRadius: theme.radii.md,
                backgroundColor: pressed ? c.cellSelected : c.surfaceAlt,
                borderWidth: 1,
                borderColor: pressed ? accent : c.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: left === 0 ? 0.4 : 1,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
              skin ? bare : pressed ? null : shadowStyle(theme, 'sm'),
            ]}
          >
            {skin?.behind('pad', padButton, 54)}
            <Text style={[{ fontSize: 22, color: skin ? alpha(skin.color('padPrint'), notesMode ? 0.6 : 1) : notesMode ? c.textMuted : c.text }, font(theme, 'bold')]}>{digit}</Text>
            <Text style={[{ fontSize: 10, color: skin ? alpha(skin.color('padPrint'), 0.7) : c.textMuted, marginTop: -2 }, font(theme, 'medium')]}>{left === 0 ? '✓' : left}</Text>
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
        variant={notesMode ? 'primary' : 'ghost'}
        label={labels.notes}
        accessibilityLabel={`${labels.notes}: ${notesMode ? 'on' : 'off'}`}
        onPress={() => setNotesMode((m) => !m)}
        disabled={off}
        style={{ flex: 1 }}
      />
      <Button compact icon="erase" variant="ghost" label={labels.erase} onPress={() => !off && dispatch('ERASE', { cell: selected })} disabled={off} style={{ flex: 1 }} />
      <Button compact icon="bulb" variant="ghost" label={labels.hint} onPress={() => !off && dispatch('HINT', { cell: selected })} disabled={off} style={{ flex: 1 }} />
    </View>
  );

  if (wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md, alignItems: 'center' }}>
          {stats}
          {statusEl}
          {pad}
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
      {pad}
      {tools}
    </View>
  );
}

const CageCell = React.memo(function CageCell({
  index,
  theme,
  cellSize,
  n,
  value,
  notesKey,
  wrong,
  selected,
  peer,
  tint,
  skin,
  wall,
  walls,
  tag,
  name,
  paused,
  pop,
  shake,
  sweep,
  sweepDelay,
  onSelect,
}: {
  index: number;
  theme: SageTheme;
  cellSize: number;
  n: number;
  value: number;
  notesKey: string;
  wrong: boolean;
  selected: boolean;
  peer: boolean;
  tint: string;
  skin: Skin | null;
  wall: string;
  walls: string;
  tag: string;
  name: string;
  paused: boolean;
  pop: number | null;
  shake: number | null;
  sweep: number | null;
  sweepDelay: number;
  onSelect: (cell: number) => void;
}) {
  const c = theme.colors;
  const [top, right, bottom, left] = walls.split('').map((b) => b === '1');
  const base = mix(c.surface, tint, 0.16);
  const bg = skin ? (wrong ? alpha(c.danger, 0.4) : alpha(selected ? skin.color('chosen') : '#ffffff', selected ? 0.24 : peer ? 0.07 : 0)) : wrong ? c.cellConflict : selected ? mix(c.surface, tint, 0.42) : peer ? mix(base, c.text, 0.05) : base;
  const thin = alpha(c.border, 0.55);
  const notes = notesKey ? notesKey.split(',').map(Number) : [];
  const noteColumns = Math.ceil(Math.sqrt(n));
  return (
    <Shake trigger={shake}>
      <Pressable
        testID={`math-cage-cell-${index}`}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ selected }}
        onPress={() => onSelect(index)}
        style={{
          width: cellSize,
          height: cellSize,
          backgroundColor: bg,
          borderTopWidth: skin ? 0 : top ? 2 : 0.5,
          borderRightWidth: skin ? 0 : right ? 2 : 0.5,
          borderBottomWidth: skin ? 0 : bottom ? 2 : 0.5,
          borderLeftWidth: skin ? 0 : left ? 2 : 0.5,
          borderTopColor: top ? wall : thin,
          borderRightColor: right ? wall : thin,
          borderBottomColor: bottom ? wall : thin,
          borderLeftColor: left ? wall : thin,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Flash trigger={sweep} delay={sweepDelay} color={alpha(c.success, 0.5)} />
        {selected && <View pointerEvents="none" style={{ position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderWidth: 2, borderColor: skin?.color('chosen') ?? c.focus, borderRadius: 4 }} />}
        {tag ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: skin ? cellSize * 0.09 : 2, left: skin ? cellSize * 0.07 : 2, paddingHorizontal: 4, borderRadius: 6, backgroundColor: skin ? 'transparent' : alpha(tint, 0.85) }}>
            <Text style={[{ fontSize: Math.max(9, Math.round(cellSize * 0.19)), color: skin ? tint : '#ffffff' }, font(theme, 'bold')]}>{tag}</Text>
          </View>
        ) : null}
        {paused ? null : value ? (
          <Pop trigger={pop} peak={1.25}>
            <Text style={[{ fontSize: Math.max(13, Math.round(cellSize * 0.48)), color: skin ? skin.color('print') : wrong ? c.danger : c.text, fontVariant: ['tabular-nums'] }, font(theme, 'bold')]}>{value}</Text>
          </Pop>
        ) : notes.length ? (
          <View style={{ width: cellSize * 0.7, marginTop: cellSize * 0.2, flexDirection: 'row', flexWrap: 'wrap' }}>
            {Array.from({ length: n }, (_, d) => (
              <Text key={d} style={{ width: (cellSize * 0.7) / noteColumns, textAlign: 'center', fontSize: Math.max(7, cellSize / (noteColumns * 2.6)), color: skin ? alpha(skin.color('print'), 0.8) : c.textMuted }}>
                {notes.includes(d + 1) ? d + 1 : ' '}
              </Text>
            ))}
          </View>
        ) : null}
      </Pressable>
    </Shake>
  );
});
