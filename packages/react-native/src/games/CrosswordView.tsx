import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CROSSWORD_GAME_ID, CrosswordScope, CrosswordState } from '@sagegames/game-crossword';
import {
  alpha,
  crosswordCellName,
  crosswordClueLine,
  crosswordEvents,
  crosswordFrames,
  crosswordLeft,
  crosswordStatus,
  crosswordText,
  fmt,
  gameAccent,
  GameViewProps,
  SageLabels,
  SageTheme,
  useCrosswordCursor,
  useGameEvents,
  usePlayback,
  gameOutcome,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, IconButton, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 560;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const SCOPES: CrosswordScope[] = ['square', 'word', 'grid'];

function shadesOf(theme: SageTheme) {
  const c = theme.colors;
  return { black: theme.mode === 'dark' ? c.background : c.text, white: theme.mode === 'dark' ? c.surfaceRaised : c.surface };
}

/** The on-screen letters. */
function LetterKeys({ onLetter, onBack, disabled, width, theme, labels }: { onLetter: (l: string) => void; onBack: () => void; disabled: boolean; width: number; theme: SageTheme; labels: SageLabels }) {
  const c = theme.colors;
  const text = crosswordText(labels);
  const skin = useSkin(CROSSWORD_GAME_ID);
  const key = Math.max(24, Math.min(40, Math.floor((width - 9 * 4) / 10)));
  const keyStyle = (w: number) => ({
    width: w,
    height: Math.round(key * 1.2),
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    opacity: disabled ? 0.6 : 1,
    ...(skin ? bare : null),
  });
  return (
    <View style={{ gap: 5, alignItems: 'center' }}>
      {KEY_ROWS.map((keys, r) => (
        <View key={keys} style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
          {keys.split('').map((letter) => (
            <Pressable
              key={letter}
              testID={`crossword-key-${letter}`}
              accessibilityRole="button"
              accessibilityLabel={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => onLetter(letter)}
              style={keyStyle(key)}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.42), color: c.text }, font(theme, 'bold')]}>{letter.toUpperCase()}</Text>
            </Pressable>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={text.erase} disabled={disabled} onPress={onBack} style={keyStyle(Math.round(key * 1.5))}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.45), color: c.text }, font(theme, 'bold')]}>⌫</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function CrosswordView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CrosswordState>) {
  const motion = useMotion();
  // A revealed word or grid fills in one square at a time.
  const pb = usePlayback(real, crosswordFrames, motion.reduced);
  const state = pb.state;
  const text = crosswordText(labels);
  const { events, seq } = useGameEvents(state, crosswordEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(CROSSWORD_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, CROSSWORD_GAME_ID);
  const shades = shadesOf(theme);
  const active = !paused && !ended && !state.over && !pb.busy;
  const cursor = useCrosswordCursor(state, dispatch, active);
  const n = state.size;

  const shaken = new Set<number>();
  const popped = new Set<number>();
  for (const e of events) {
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
  }
  const bad = events.some((e) => e.kind === 'badGuess' || e.kind === 'mistake');
  const solved = events.some((e) => e.kind === 'solved');

  const boardSide = Math.max(200, Math.min(room.width, room.wide ? room.height : Math.max(300, room.height)));
  const cellPx = Math.floor((boardSide - 4 - (n - 1)) / n);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={text.squaresLeft} value={crosswordLeft(state)} align={align} />
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.checks} value={state.checks} align={align} icon="check" />
      </Shake>
      <Stat label={text.revealedStat} value={state.revealedCount} align={align} icon="bulb" />
    </View>
  );

  const blocks = skin ? state.black.flatMap((b, i) => (b ? [i] : [])).join(' ') : '';
  const clueBar = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        width: '100%',
        maxWidth: boardSide,
        padding: 4,
        borderRadius: theme.radii.md,
        backgroundColor: alpha(accent, 0.16),
        borderWidth: 1,
        borderColor: alpha(accent, 0.4),
      }}
    >
      <IconButton icon="back" label={text.prevClue} onPress={() => cursor.jump(-1)} />
      <Pressable testID="crossword-clue" accessibilityRole="button" accessibilityLiveRegion="polite" onPress={cursor.toggle} style={{ flex: 1, minHeight: 40, justifyContent: 'center' }}>
        <Text style={[typeStyle(theme, theme.typography.body), font(theme, 'medium'), { color: c.text }]}>{crosswordClueLine(state, cursor.clue, labels)}</Text>
      </Pressable>
      <View style={{ transform: [{ scaleX: -1 }] }}>
        <IconButton icon="back" label={text.nextClue} onPress={() => cursor.jump(1)} />
      </View>
    </View>
  );

  const grid = (
    <View onLayout={room.onBoardLayout} testID="crossword" accessibilityLabel={fmt(labels, text.a11yGrid, { size: n })} style={{ padding: 2, borderRadius: theme.radii.md, backgroundColor: skin ? 'transparent' : shades.black, alignSelf: 'center' }}>
      {skin?.behind('grid', cellPx * n + n + 3, cellPx * n + n + 3, { n, blocks })}
      <Confetti fire={solved && gameOutcome(CROSSWORD_GAME_ID, state) === 'win' ? seq : null} />
      {Array.from({ length: n }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 1, marginTop: r ? 1 : 0 }}>
          {Array.from({ length: n }, (_, col) => {
            const i = r * n + col;
            if (state.black[i]) return <View key={i} accessible accessibilityLabel={crosswordCellName(state, i, labels)} style={{ width: cellPx, height: cellPx, backgroundColor: skin ? 'transparent' : shades.black }} />;
            const selected = i === cursor.cell;
            const wrong = state.wrong[i] && !!state.entries[i];
            const bg = skin ? (selected ? skin.color('chosen') : cursor.word.has(i) ? skin.color('word') : 'transparent') : selected ? c.cellSelected : cursor.word.has(i) ? alpha(accent, 0.22) : shades.white;
            return (
              <Shake key={i} trigger={shaken.has(i) ? seq : null}>
                <Pressable
                  testID={`crossword-cell-${i}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={crosswordCellName(state, i, labels)}
                  onPress={() => cursor.select(i)}
                  style={{ width: cellPx, height: cellPx, backgroundColor: bg, borderWidth: selected ? 2 : 0, borderColor: accent, alignItems: 'center', justifyContent: 'center' }}
                >
                  {state.numbers[i] ? (
                    <Text style={[{ position: 'absolute', top: 1, left: 3, fontSize: Math.max(8, Math.round(cellPx * 0.24)), color: skin ? skin.color('number') : c.textMuted }, font(theme, 'medium')]}>{state.numbers[i]}</Text>
                  ) : null}
                  {state.revealed[i] ? (
                    <View style={{ position: 'absolute', top: 0, right: 0, width: 0, height: 0, borderTopWidth: Math.round(cellPx * 0.2), borderLeftWidth: Math.round(cellPx * 0.2), borderTopColor: c.warning, borderLeftColor: 'transparent' }} />
                  ) : null}
                  {state.entries[i] && !paused ? (
                    <Pop trigger={popped.has(i) ? seq : null}>
                      <Text style={[{ fontSize: Math.max(12, Math.round(cellPx * 0.56)), color: wrong ? c.danger : state.revealed[i] ? c.textMuted : skin ? skin.color('pen') : c.text }, font(theme, 'bold')]}>{state.entries[i].toUpperCase()}</Text>
                    </Pop>
                  ) : null}
                  {wrong ? <View style={{ position: 'absolute', left: '12%', right: '12%', top: '50%', height: 2, backgroundColor: c.danger, transform: [{ rotate: '-35deg' }] }} /> : null}
                </Pressable>
              </Shake>
            );
          })}
        </View>
      ))}
    </View>
  );

  const helpRow = (type: 'CHECK' | 'REVEAL', title: string) => (
    <View style={{ flexDirection: 'row', gap: theme.spacing.xs, alignItems: 'center' }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { width: 64, color: c.textMuted }]}>{title}</Text>
      {SCOPES.map((scope) => (
        <View key={scope} style={{ flex: 1 }}>
          <Button compact variant="ghost" label={text[scope]} accessibilityLabel={fmt(labels, text.a11yScope, { action: title, scope: text[scope].toLowerCase() })} disabled={!active} onPress={() => cursor.help(type, scope)} />
        </View>
      ))}
    </View>
  );
  const help = (
    <View style={{ gap: theme.spacing.xs, alignSelf: 'stretch' }}>
      {helpRow('CHECK', text.check)}
      {helpRow('REVEAL', text.reveal)}
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }]}>
      {crosswordStatus(state, labels)}
    </Text>
  );

  const clueList = (dir: 'across' | 'down') => (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'bold'), { color: accent }]}>{(dir === 'across' ? text.across : text.down).toUpperCase()}</Text>
      {state.clues.map((clue, index) =>
        clue.dir === dir ? (
          <Pressable
            key={index}
            accessibilityRole="button"
            onPress={() => cursor.pickClue(index)}
            style={{ flexDirection: 'row', gap: 6, paddingVertical: 3, paddingHorizontal: 6, borderRadius: theme.radii.sm, backgroundColor: index === cursor.clue ? alpha(accent, 0.2) : 'transparent' }}
          >
            <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'bold'), { minWidth: 16, color: c.text }]}>{clue.number}</Text>
            <Text style={[typeStyle(theme, theme.typography.caption), { flex: 1, color: clue.cells.every((cell) => state.entries[cell]) ? c.textMuted : c.text }]}>{clue.clue}</Text>
          </Pressable>
        ) : null
      )}
    </View>
  );
  const clues = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignSelf: 'stretch' }}>
      {clueList('across')}
      {clueList('down')}
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        <View style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
          {clueBar}
          {grid}
          {statusEl}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {help}
          <LetterKeys onLetter={cursor.type} onBack={cursor.back} disabled={!active} width={SIDE_PANEL} theme={theme} labels={labels} />
          <ScrollView style={{ maxHeight: 220 }}>{clues}</ScrollView>
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.sm, alignItems: 'center' }}>
      {stats}
      {clueBar}
      {grid}
      {statusEl}
      <LetterKeys onLetter={cursor.type} onBack={cursor.back} disabled={!active} width={room.width} theme={theme} labels={labels} />
      {help}
      {clues}
    </View>
  );
}
