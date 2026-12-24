import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CodeBreakerState } from '@sagegames/game-code-breaker';
import {
  alpha,
  choiceName,
  CODE_BREAKER_HEX,
  CODE_BREAKER_SYMBOLS,
  codeBreakerColourName,
  codeBreakerEvents,
  CodeBreakerDraft,
  codeBreakerPut,
  codeBreakerReady,
  codeBreakerStatus,
  codeBreakerTakeBack,
  codeBreakerWords,
  emptyCodeBreakerDraft,
  fmt,
  gameAccent,
  GameViewProps,
  mix,
  SageTheme,
  useGameEvents,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit } from '../ui/primitives';

const CODE_BREAKER_ID = 'game_code_breaker_001';
const BOARD_MAX = 420;

function Gem({ colour, size, theme }: { colour: number | null; size: number; theme: SageTheme }) {
  const skin = useSkin(CODE_BREAKER_ID);
  if (skin && colour === null) return skin.draw('hole', size * 0.92);
  if (colour === null) return <View style={{ width: size * 0.42, height: size * 0.42, borderRadius: size, backgroundColor: alpha(theme.colors.textMuted, 0.35) }} />;
  return (
    <View style={{ width: size * 0.8, height: size * 0.8, borderRadius: size, backgroundColor: skin ? 'transparent' : CODE_BREAKER_HEX[colour], borderWidth: skin ? 0 : 2, borderColor: mix(CODE_BREAKER_HEX[colour], '#ffffff', 0.35), alignItems: 'center', justifyContent: 'center' }}>
      {skin?.behind('gem', size * 0.8, size * 0.8, { i: colour })}
      <Text style={{ color: colour === 6 ? '#3b2f12' : '#ffffff', fontSize: size * 0.3 }}>{CODE_BREAKER_SYMBOLS[colour]}</Text>
    </View>
  );
}

function Marks({ exact, near, length, size, theme }: { exact: number; near: number; length: number; size: number; theme: SageTheme }) {
  const accent = gameAccent(theme, CODE_BREAKER_ID);
  const d = Math.max(7, Math.round(size * 0.22));
  const skin = useSkin(CODE_BREAKER_ID);
  const marks = [...Array(exact).fill('x'), ...Array(near).fill('n'), ...Array(length - exact - near).fill('.')];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: (d + 4) * Math.ceil(length / 2), gap: 3 }}>
      {marks.map((m, i) => (
        <View
          key={i}
          style={{
            width: d,
            height: d,
            transform: skin ? [] : [{ rotate: '45deg' }, { scale: 0.8 }],
            backgroundColor: m === 'x' && !skin ? accent : 'transparent',
            borderWidth: skin ? 0 : m === '.' ? 1 : 2,
            borderColor: m === '.' ? alpha(theme.colors.textMuted, 0.3) : m === 'x' ? accent : theme.colors.text,
          }}
        >
          {skin?.draw('mark', d, d, { kind: m === 'x' ? 'exact' : m === 'n' ? 'near' : 'none' })}
        </View>
      ))}
    </View>
  );
}

export function CodeBreakerView({ state, dispatch, theme, labels, paused, ended }: GameViewProps<CodeBreakerState>) {
  const t = codeBreakerWords(labels);
  const c = theme.colors;
  const accent = gameAccent(theme, CODE_BREAKER_ID);
  const [draft, setDraft] = useState<CodeBreakerDraft>(() => emptyCodeBreakerDraft(state.length));
  const [at, setAt] = useState(0);
  const { events, seq } = useGameEvents(state, codeBreakerEvents);
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const off = !!paused || !!ended || state.over;

  useEffect(() => {
    setDraft(emptyCodeBreakerDraft(state.length));
    setAt(0);
  }, [state.guesses.length, state.length]);

  const put = useCallback((colour: number) => {
    const r = codeBreakerPut(draft, colour, at);
    setDraft(r.draft);
    setAt(r.at);
  }, [draft, at]);
  const takeBack = useCallback(() => {
    const r = codeBreakerTakeBack(draft, draft[at] !== null ? at : undefined);
    setDraft(r.draft);
    setAt(r.at);
  }, [draft, at]);
  const ready = codeBreakerReady(draft);
  const check = useCallback(() => {
    if (ready && !off) dispatch('GUESS', { pegs: ready });
  }, [ready, off, dispatch]);

  const solved = events.some((e) => e.kind === 'solved');
  const miss = events.some((e) => e.kind === 'badGuess');
  const status = codeBreakerStatus(state, draft, labels);
  const rows = state.maxGuesses + 1;
  const gem = Math.max(26, Math.min(44, (room.height - 16) / (rows + 0.6), (room.width - 24) / (state.length + 2.6)));
  const skin = useSkin(CODE_BREAKER_ID);
  const dots = (Math.max(7, Math.round(gem * 0.22)) + 4) * Math.ceil(state.length / 2);
  const boardW = gem * (state.length + 0.7) + dots + 2 * (state.length + 1) + 24;
  const boardH = gem * rows + 4 * (rows - 1) + 16;
  const rowStyle = (current: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    height: gem,
    gap: 2,
    paddingHorizontal: 4,
    borderRadius: theme.radii.md,
    backgroundColor: current ? alpha(accent, 0.16) : 'transparent',
    borderWidth: current ? 2 : 0,
    borderColor: alpha(accent, 0.6),
  });
  const cell = { width: gem, height: gem, alignItems: 'center' as const, justifyContent: 'center' as const };
  const num = (n: number) => (
    <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, width: gem * 0.7, textAlign: 'center' }]}>{n}</Text>
  );

  const board = (
    <View onLayout={room.onBoardLayout} testID="code-breaker-board" style={{ padding: 8, gap: 4, borderRadius: theme.radii.lg, backgroundColor: skin ? 'transparent' : mix(accent, c.surface, 0.88) }}>
      {skin?.behind('board', boardW, boardH)}
      {Array.from({ length: state.maxGuesses }, (_, r) => {
        const g = state.guesses[r];
        const current = !state.over && r === state.guesses.length;
        if (g) {
          const marks = <Marks exact={g.exact} near={g.near} length={state.length} size={gem} theme={theme} />;
          return (
            <View key={r} accessible accessibilityLabel={`${t.guess} ${r + 1}: ${g.pegs.map((p) => codeBreakerColourName(labels, p)).join(', ')}. ${fmt(labels, t.marksA11y, { exact: g.exact, near: g.near })}`} style={rowStyle(false)}>
              {num(r + 1)}
              {g.pegs.map((p, i) => (
                <View key={i} style={cell}>
                  <Gem colour={p} size={gem} theme={theme} />
                </View>
              ))}
              {r === state.guesses.length - 1 ? <Pop trigger={seq}>{marks}</Pop> : marks}
            </View>
          );
        }
        if (current) {
          return (
            <Shake key={r} trigger={miss ? seq : null}>
              <View style={rowStyle(true)}>
                {num(r + 1)}
                {draft.map((d, i) => (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={`${fmt(labels, t.slot, { n: i + 1 })}, ${d === null ? t.emptySlot : codeBreakerColourName(labels, d)}`}
                    accessibilityState={{ selected: i === at, disabled: off }}
                    disabled={off}
                    onPress={() => (i === at && d !== null ? takeBack() : setAt(i))}
                    style={[cell, { borderRadius: gem, backgroundColor: i === at ? alpha(accent, 0.25) : 'transparent', borderWidth: i === at ? 2 : 0, borderColor: accent }]}
                  >
                    <Gem colour={d} size={gem} theme={theme} />
                  </Pressable>
                ))}
              </View>
            </Shake>
          );
        }
        return (
          <View key={r} style={[rowStyle(false), { opacity: 0.5 }]} importantForAccessibility="no-hide-descendants">
            {num(r + 1)}
            {Array.from({ length: state.length }, (_, i) => (
              <View key={i} style={cell}>
                <Gem colour={null} size={gem} theme={theme} />
              </View>
            ))}
          </View>
        );
      })}
      <View accessible accessibilityLabel={state.over ? `${t.secret}: ${state.code.map((p) => codeBreakerColourName(labels, p)).join(', ')}` : t.secret} style={[rowStyle(false), { borderTopWidth: 2, borderStyle: 'dashed', borderColor: alpha(c.text, 0.25), borderRadius: 0 }]}>
        <Text style={{ width: gem * 0.7, textAlign: 'center' }}>🔒</Text>
        {Array.from({ length: state.length }, (_, i) => (
          <View key={i} style={cell}>
            {state.over && state.code.length ? (
              <Pop trigger={state.over}>
                <Gem colour={state.code[i]} size={gem} theme={theme} />
              </Pop>
            ) : (
              <Text style={{ color: c.textMuted, fontSize: gem * 0.4 }}>?</Text>
            )}
          </View>
        ))}
      </View>
      <Confetti fire={solved ? seq : null} />
    </View>
  );

  const palette = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: room.wide ? SIDE_PANEL : 320 }}>
      {Array.from({ length: state.colours }, (_, colour) => (
        <Pressable
          key={colour}
          accessibilityRole="button"
          accessibilityLabel={codeBreakerColourName(labels, colour)}
          accessibilityState={{ disabled: off }}
          testID={`code-breaker-colour-${colour}`}
          disabled={off}
          onPress={() => put(colour)}
          style={{ width: 52, height: 48, borderRadius: theme.radii.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.5 : 1 }}
        >
          <Gem colour={colour} size={42} theme={theme} />
        </Pressable>
      ))}
    </View>
  );
  const buttons = (
    <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      <Button label={t.undo} variant="secondary" compact icon="back" onPress={takeBack} disabled={off || draft.every((d) => d === null)} />
      <Button label={t.check} compact onPress={check} disabled={off || !ready} testID="code-breaker-check" />
    </View>
  );
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={t.guessesLeft} value={state.maxGuesses - state.guesses.length} align={align} />
      <Stat label={labels.optionNames.level ?? 'Level'} value={choiceName(labels, 'level', { value: state.level, label: state.level })} align={align} />
    </View>
  );
  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: state.won ? c.success : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
      {status}
    </Text>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {statusEl}
          {palette}
          {buttons}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {statusEl}
      {board}
      {palette}
      {buttons}
    </View>
  );
}
