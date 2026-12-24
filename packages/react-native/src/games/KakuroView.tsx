import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { KAKURO_GAME_ID, KakuroState } from '@sagegames/game-kakuro';
import {
  alpha,
  findEvent,
  fmt,
  gameAccent,
  GameEvent,
  GameViewProps,
  kakuroCandidates,
  kakuroCellName,
  kakuroClues,
  kakuroEvents,
  kakuroFirstCell,
  kakuroNotes,
  kakuroRunCombos,
  kakuroStatus,
  kakuroWords,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
  Skin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, shadowStyle, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { Backing, bare } from '../skin';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** A light wash over a cell that fades out (a finished run), staggered into a sweep. */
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

export function KakuroView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<KakuroState>) {
  const t = kakuroWords(labels);
  const c = theme.colors;
  const skin = useSkin(KAKURO_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, KAKURO_GAME_ID);
  const room = useBoardFit(520, theme.spacing.lg, { sidePanel: true });
  const { events, seq } = useGameEvents(state, kakuroEvents, 'move');
  const [selected, setSelected] = useState(() => kakuroFirstCell(state));
  const [notesMode, setNotesMode] = useState(false);
  const off = !!paused || !!ended || state.completed;
  const cell = state.white[selected] ? selected : kakuroFirstCell(state);

  const input = (digit: number) => {
    if (off) return;
    if (notesMode && !state.values[cell]) dispatch('NOTE', { cell, value: digit });
    else dispatch('ENTER', { cell, value: digit });
  };

  const popped = new Set<number>();
  const shaken = new Set<number>();
  const sweep = new Map<number, number>();
  events.forEach((e: GameEvent) => {
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'unitComplete') e.cells.forEach((i, order) => sweep.set(i, Math.min(sweep.get(i) ?? Infinity, order)));
  });
  const solved = findEvent(events, 'solved');

  const wide = room.wide;
  const frame = skin ? 9 : 3;
  const cellSize = Math.max(22, Math.floor(Math.min((room.width - frame * 2) / state.cols, (room.height - frame * 2) / state.rows)));
  const clues = kakuroClues(state);
  const squares = clues.map((_, i) => i);
  const drawing = { n: state.cols, pad: frame, walls: squares.filter((i) => !state.white[i]).join(' '), clues: squares.filter((i) => clues[i].across > 0 || clues[i].down > 0).join(' ') };
  const inRun = new Set<number>();
  for (const k of [state.acrossRun[cell], state.downRun[cell]]) if (k >= 0) state.runs[k].cells.forEach((i) => inRun.add(i));
  const fits = state.showCombos ? new Set(kakuroCandidates(state, cell)) : null;
  const dark = mix(c.text, accent, 0.28);
  const controlsWidth = wide ? SIDE_PANEL : cellSize * state.cols + frame * 2;
  const padColumns = wide ? 3 : 5;
  const padButton = Math.floor((controlsWidth - (padColumns - 1) * 8) / padColumns);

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
      {kakuroStatus(state, labels)}
    </Text>
  );

  const combos =
    state.showCombos && !state.completed ? (
      <View testID="kakuro-combos" style={{ width: controlsWidth, gap: 4 }}>
        {([['across', state.acrossRun[cell]], ['down', state.downRun[cell]]] as const).map(([dir, k]) => {
          if (k < 0) return null;
          const run = state.runs[k];
          const sets = kakuroRunCombos(state, k);
          return (
            <View key={dir} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'bold'), { color: c.textMuted }]}>
                {dir === 'across' ? t.across : t.down} {fmt(labels, t.combos, { sum: run.sum, n: run.cells.length })}:
              </Text>
              {sets.length ? (
                sets.slice(0, 8).map((set) => (
                  <View key={set.join('')} style={{ paddingHorizontal: 6, borderRadius: 6, backgroundColor: alpha(accent, 0.16) }}>
                    <Text style={[typeStyle(theme, theme.typography.caption), { color: c.text }]}>{set.join(' ')}</Text>
                  </View>
                ))
              ) : (
                <Text style={[typeStyle(theme, theme.typography.caption), { color: c.danger }]}>{t.noCombos}</Text>
              )}
            </View>
          );
        })}
      </View>
    ) : null;

  const board = (
    <View onLayout={room.onBoardLayout} style={[{ padding: frame, borderRadius: theme.radii.md, backgroundColor: dark }, skin ? bare : shadowStyle(theme, 'md')]}>
      {skin?.behind('board', cellSize * state.cols + frame * 2, cellSize * state.rows + frame * 2, drawing)}
      <View testID="kakuro" accessibilityLabel={fmt(labels, t.board, { rows: state.rows, cols: state.cols })} style={{ width: cellSize * state.cols, flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: state.rows * state.cols }, (_, i) => (
          <KakuroCell
            key={i}
            index={i}
            theme={theme}
            accent={accent}
            dark={dark}
            skin={skin}
            cellSize={cellSize}
            white={state.white[i]}
            across={clues[i].across}
            down={clues[i].down}
            value={state.values[i]}
            notesKey={kakuroNotes(state.notes[i]).join('')}
            wrong={state.wrong[i]}
            selected={i === cell && !off}
            inRun={!off && inRun.has(i)}
            name={kakuroCellName(state, i, labels)}
            paused={!!paused}
            pop={popped.has(i) ? seq : null}
            shake={shaken.has(i) ? seq : null}
            sweep={sweep.has(i) ? seq : null}
            sweepDelay={(sweep.get(i) ?? 0) * 50}
            onSelect={setSelected}
          />
        ))}
      </View>
      <Confetti fire={solved ? seq : null} />
    </View>
  );

  const pad = (
    <View style={{ width: controlsWidth, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {DIGITS.map((digit) => {
        const fit = fits?.has(digit) ?? false;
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
                height: 48,
                borderRadius: theme.radii.md,
                backgroundColor: pressed ? c.cellSelected : fit ? alpha(accent, 0.14) : c.surfaceAlt,
                borderWidth: 1,
                borderColor: fit || pressed ? accent : c.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: fits && !fit ? 0.4 : 1,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
              skin ? { ...bare, borderColor: skin.color('chosen'), borderWidth: fit ? 2 : 0 } : pressed ? null : shadowStyle(theme, 'sm'),
            ]}
          >
            {skin ? <Backing skin={skin} name="pad" /> : null}
            <Text style={[{ fontSize: 22, color: skin ? alpha(skin.color('printed'), notesMode ? 0.6 : 1) : notesMode ? c.textMuted : c.text }, font(theme, 'bold')]}>{digit}</Text>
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
      <Button compact icon="erase" variant="ghost" label={labels.erase} onPress={() => !off && dispatch('ERASE', { cell })} disabled={off} style={{ flex: 1 }} />
      <Button compact icon="bulb" variant="ghost" label={labels.hint} onPress={() => !off && dispatch('HINT', { cell })} disabled={off} style={{ flex: 1 }} />
    </View>
  );

  if (wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md, alignItems: 'center' }}>
          {stats}
          {statusEl}
          {combos}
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
      {combos}
      {pad}
      {tools}
    </View>
  );
}

const KakuroCell = React.memo(function KakuroCell({
  index,
  theme,
  accent,
  dark,
  skin,
  cellSize,
  white,
  across,
  down,
  value,
  notesKey,
  wrong,
  selected,
  inRun,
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
  accent: string;
  dark: string;
  skin: Skin | null;
  cellSize: number;
  white: boolean;
  across: number;
  down: number;
  value: number;
  notesKey: string;
  wrong: boolean;
  selected: boolean;
  inRun: boolean;
  name: string;
  paused: boolean;
  pop: number | null;
  shake: number | null;
  sweep: number | null;
  sweepDelay: number;
  onSelect: (cell: number) => void;
}) {
  const c = theme.colors;
  const line = alpha(c.text, 0.25);
  const clueFont = Math.max(8, Math.round(cellSize * 0.27));
  if (!white) {
    return (
      <View testID={`kakuro-cell-${index}`} accessibilityLabel={name} style={{ width: cellSize, height: cellSize, backgroundColor: skin ? 'transparent' : dark, borderWidth: skin ? 0 : 0.5, borderColor: line, overflow: 'hidden' }}>
        {across > 0 || down > 0 ? (
          <>
            <View
              style={{
                position: 'absolute',
                left: -cellSize * 0.207,
                top: cellSize / 2,
                width: cellSize * 1.414,
                height: 1,
                backgroundColor: skin ? 'transparent' : alpha('#ffffff', 0.45),
                transform: [{ rotate: '45deg' }],
              }}
            />
            {across > 0 && <Text style={[{ position: 'absolute', top: '6%', right: '10%', fontSize: clueFont, color: skin?.color('clue') ?? '#ffffff' }, font(theme, 'bold')]}>{across}</Text>}
            {down > 0 && <Text style={[{ position: 'absolute', bottom: '6%', left: '10%', fontSize: clueFont, color: skin?.color('clue') ?? '#ffffff' }, font(theme, 'bold')]}>{down}</Text>}
          </>
        ) : null}
      </View>
    );
  }
  const bg = skin ? alpha(skin.color(wrong ? 'mistake' : 'chosen'), wrong || selected ? 0.34 : inRun ? 0.15 : 0) : wrong ? c.cellConflict : selected ? mix(c.surface, accent, 0.36) : inRun ? mix(c.surface, accent, 0.12) : c.surface;
  return (
    <Shake trigger={shake}>
      <Pressable
        testID={`kakuro-cell-${index}`}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ selected }}
        onPress={() => onSelect(index)}
        style={{ width: cellSize, height: cellSize, backgroundColor: bg, borderWidth: skin ? 0 : 0.5, borderColor: line, borderRadius: skin ? 4 : 0, alignItems: 'center', justifyContent: 'center' }}
      >
        <Flash trigger={sweep} delay={sweepDelay} color={alpha(c.success, 0.5)} />
        {selected && <View pointerEvents="none" style={{ position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, borderWidth: 2, borderColor: skin?.color('chosen') ?? c.focus, borderRadius: 3 }} />}
        {paused ? null : value ? (
          <Pop trigger={pop} peak={1.25}>
            <Text style={[{ fontSize: Math.max(12, Math.round(cellSize * 0.55)), color: skin ? skin.color(wrong ? 'mistake' : 'printed') : wrong ? c.danger : c.text, fontVariant: ['tabular-nums'] }, font(theme, 'bold')]}>{value}</Text>
          </Pop>
        ) : notesKey ? (
          <View style={{ width: cellSize * 0.88, flexDirection: 'row', flexWrap: 'wrap' }}>
            {DIGITS.map((d) => (
              <Text key={d} style={{ width: (cellSize * 0.88) / 3, textAlign: 'center', fontSize: Math.max(7, Math.round(cellSize * 0.24)), color: skin ? alpha(skin.color('printed'), 0.75) : c.textMuted }}>
                {notesKey.includes(String(d)) ? d : ' '}
              </Text>
            ))}
          </View>
        ) : null}
      </Pressable>
    </Shake>
  );
});
