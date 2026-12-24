import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CRYPTOGRAM_GAME_ID, cryptogramCounts, cryptogramOpen, CryptogramState } from '@sagegames/game-cryptogram';
import {
  alpha,
  cryptogramCellName,
  cryptogramEvents,
  cryptogramFrames,
  cryptogramReading,
  cryptogramStatus,
  cryptogramStep,
  cryptogramText,
  cryptogramUsed,
  cryptogramWords,
  fmt,
  gameAccent,
  GameViewProps,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 640;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const codeIndex = (ch: string) => (ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 65 : -1);

export function CryptogramView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CryptogramState>) {
  const motion = useMotion();
  // A letter moved from one code letter to another leaves first, then lands.
  const pb = usePlayback(real, cryptogramFrames, motion.reduced);
  const state = pb.state;
  const text = cryptogramText(labels);
  const { events, seq } = useGameEvents(state, cryptogramEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(CRYPTOGRAM_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, CRYPTOGRAM_GAME_ID);
  const [picked, setPicked] = useState<number | null>(null);
  const active = !paused && !ended && !state.over && !pb.busy;
  const selected = picked !== null && !state.locked[picked] ? picked : cryptogramStep(state, null, 1);
  const counts = cryptogramCounts(state.code);
  const used = cryptogramUsed(state);
  const solved = events.some((e) => e.kind === 'solved');
  const bad = events.some((e) => e.kind === 'badGuess');
  const popped = new Set<number>();
  for (const e of events) if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);

  const set = (letter: string) => {
    if (!active || selected === null) return;
    dispatch('SET', { code: selected, letter });
    setPicked(cryptogramStep(state, selected, 1));
  };
  const clear = () => {
    if (active && selected !== null) dispatch('CLEAR', { code: selected });
  };
  const hint = () => {
    if (active) dispatch('HINT', selected === null ? {} : { code: selected });
  };

  const width = Math.min(room.width, BOARD_MAX);
  const cell = Math.max(20, Math.min(32, Math.floor((width - (skin ? 32 : 0)) / 13)));
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const puzzle = (
    <View onLayout={room.onBoardLayout} accessibilityLabel={fmt(labels, text.a11yPuzzle, { text: cryptogramReading(state) })} testID="cryptogram" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: cell * 0.6, rowGap: 10, width: '100%', maxWidth: BOARD_MAX, ...(skin ? { paddingVertical: 22, paddingHorizontal: 16, borderRadius: 4 * skin.look.corners, backgroundColor: skin.color('paper') } : null) }}>
      {skin ? <View style={{ position: 'absolute', right: 10, top: 6 }}>{skin.draw('stamp', 46)}</View> : null}
      <Confetti fire={solved ? seq : null} />
      {cryptogramWords(state).map((word, w) => (
        <View key={w} style={{ flexDirection: 'row', gap: 2 }}>
          {word.map((ch, k) => {
            const code = codeIndex(ch);
            if (code < 0)
              return (
                <Text key={k} style={[{ width: Math.round(cell * 0.45), fontSize: Math.round(cell * 0.6), color: skin ? skin.color('print') : c.text, textAlign: 'center' }, font(theme, 'bold')]}>
                  {ch}
                </Text>
              );
            const guess = state.guesses[code];
            const isSel = code === selected && !state.over;
            return (
              <Pressable
                key={k}
                testID={`cryptogram-cell-${code}`}
                accessibilityRole="button"
                accessibilityLabel={cryptogramCellName(state, code, labels)}
                accessibilityState={{ selected: isSel, disabled: state.locked[code] || !active }}
                disabled={state.locked[code] || !active}
                onPress={() => setPicked(code)}
                style={{ width: cell, alignItems: 'center', borderRadius: theme.radii.sm, backgroundColor: isSel ? (skin ? alpha(skin.color('chosen'), 0.55) : alpha(accent, 0.3)) : 'transparent' }}
              >
                <View style={{ width: '100%', height: cell * 1.1, borderBottomWidth: 2, borderBottomColor: skin ? skin.color(isSel ? 'print' : 'code') : isSel ? accent : c.border, alignItems: 'center', justifyContent: 'center' }}>
                  {guess && !paused ? (
                    <Pop trigger={popped.has(code) ? seq : null}>
                      <Text style={[{ fontSize: Math.round(cell * 0.66), color: skin ? skin.color(state.locked[code] ? 'solved' : 'print') : state.locked[code] ? accent : c.text }, font(theme, 'bold')]}>{guess.toUpperCase()}</Text>
                    </Pop>
                  ) : null}
                </View>
                <Text style={[{ fontSize: Math.round(cell * 0.42), color: skin ? skin.color('code') : c.textMuted, lineHeight: Math.round(cell * 0.7) }, font(theme, 'medium')]}>{ch}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  const present = counts.map((n, i) => [i, n] as const).filter(([, n]) => n > 0);
  const countStrip = state.showCounts ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' }}>
      {present.map(([code, n]) => (
        <Pressable
          key={code}
          accessibilityRole="button"
          accessibilityLabel={fmt(labels, text.a11yCount, { code: String.fromCharCode(65 + code), n })}
          disabled={state.locked[code] || !active}
          onPress={() => setPicked(code)}
          style={{ minWidth: 30, paddingVertical: 2, paddingHorizontal: 4, borderRadius: theme.radii.sm, borderWidth: 1, borderColor: code === selected ? accent : c.border, backgroundColor: code === selected ? alpha(accent, 0.2) : c.surfaceAlt, alignItems: 'center' }}
        >
          <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'bold'), { color: c.text }]}>{String.fromCharCode(65 + code)}</Text>
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{n}</Text>
        </Pressable>
      ))}
    </View>
  ) : null;

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.toFind} value={cryptogramOpen(state)} align={align} />
      </Shake>
      <Stat label={text.hints} value={state.hints} align={align} icon="bulb" />
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }]}>
      {cryptogramStatus(state, labels)}
    </Text>
  );

  const keyWidth = room.wide ? SIDE_PANEL : width;
  const key = Math.max(24, Math.min(40, Math.floor((keyWidth - 9 * 4) / 10)));
  const keyStyle = (w: number, dim: boolean) => ({
    width: w,
    height: Math.round(key * 1.2),
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: dim ? alpha(c.textMuted, 0.15) : c.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    opacity: active ? (skin && dim ? 0.55 : 1) : 0.6,
    ...(skin ? bare : null),
  });
  const keyboard = (
    <View style={{ gap: 5, alignItems: 'center' }}>
      {KEY_ROWS.map((keys, r) => (
        <View key={keys} style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
          {keys.split('').map((letter) => (
            <Pressable
              key={letter}
              testID={`cryptogram-key-${letter}`}
              accessibilityRole="button"
              accessibilityLabel={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              disabled={!active || selected === null}
              onPress={() => set(letter)}
              style={keyStyle(key, used.has(letter))}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.42), color: skin ? skin.color('keyPrint') : used.has(letter) ? c.textMuted : c.text }, font(theme, 'bold')]}>{letter.toUpperCase()}</Text>
            </Pressable>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={text.clear} disabled={!active || selected === null} onPress={clear} style={keyStyle(Math.round(key * 1.5), false)}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.45), color: skin ? skin.color('keyPrint') : c.text }, font(theme, 'bold')]}>⌫</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );

  const hintButton = <Button compact variant="ghost" icon="bulb" label={text.hint} testID="cryptogram-hint" disabled={!active} onPress={hint} />;

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: theme.spacing.md, alignItems: 'center' }}>
          {puzzle}
          {countStrip}
          {statusEl}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {state.over ? null : keyboard}
          {state.over ? null : hintButton}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {puzzle}
      {countStrip}
      {statusEl}
      {state.over ? null : keyboard}
      {state.over ? null : hintButton}
    </View>
  );
}
