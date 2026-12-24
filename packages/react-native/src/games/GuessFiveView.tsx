import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GUESS_FIVE_GAME_ID, GUESS_FIVE_LENGTH, GUESS_FIVE_TRIES, guessFiveCheck, guessFiveLetterMarks, GuessFiveMark, GuessFiveProblem, GuessFiveState } from '@sagegames/game-guess-five';
import {
  fmt,
  gameAccent,
  GameViewProps,
  GUESS_FIVE_SIGNS,
  guessFiveEvents,
  guessFiveFrames,
  guessFiveRowLabel,
  guessFiveStatus,
  guessFiveText,
  guessFiveTileLook,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Confetti, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 520;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function GuessFiveView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<GuessFiveState>) {
  const motion = useMotion();
  // The newest guess's marks turn over one letter at a time.
  const pb = usePlayback(real, guessFiveFrames, motion.reduced);
  const state = pb.state;
  const text = guessFiveText(labels);
  const { events, seq } = useGameEvents(state, guessFiveEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(GUESS_FIVE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, GUESS_FIVE_GAME_ID);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<{ problem: GuessFiveProblem; word: string } | null>(null);
  const [bad, setBad] = useState(0);
  const [seen, setSeen] = useState(real.guesses.length);
  if (seen !== real.guesses.length) {
    setSeen(real.guesses.length);
    setDraft('');
    setProblem(null);
  }

  const live = !paused && !ended && !state.over && !pb.busy;
  const keyMarks = guessFiveLetterMarks(state);
  const solved = events.some((e) => e.kind === 'solved');
  const status = guessFiveStatus(state, text, labels, problem);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const type = (letter: string) => {
    if (!live || draft.length >= GUESS_FIVE_LENGTH) return;
    setDraft(draft + letter);
    setProblem(null);
  };
  const back = () => {
    if (!live) return;
    setDraft(draft.slice(0, -1));
    setProblem(null);
  };
  const enter = () => {
    if (!live) return;
    const why = guessFiveCheck(state, draft);
    if (why) {
      setProblem({ problem: why, word: draft });
      setBad((n) => n + 1);
      return;
    }
    dispatch('GUESS', { word: draft });
  };

  const width = Math.min(room.width, BOARD_MAX);
  const gap = 6;
  const frame = skin ? 14 : 0;
  const inkOf = (mark?: GuessFiveMark) => skin?.color(mark === 'elsewhere' ? 'nearPrint' : mark === 'absent' ? 'wrongPrint' : 'print');
  const tile = Math.max(34, Math.min(60, Math.floor((width - frame * 2 - gap * 4) / 5), Math.floor((room.height - 200) / 6.6)));
  const keySize = Math.max(24, Math.min(42, Math.floor((width - 9 * 5) / 10)));

  const rows = Array.from({ length: GUESS_FIVE_TRIES }, (_, r) => {
    const done = r < state.guesses.length;
    const current = r === state.guesses.length && !state.over;
    const word = done ? state.guesses[r] : current ? draft : '';
    const marks = done ? state.marks[r] ?? [] : [];
    const rowEl = (
      <View key={r} accessible accessibilityLabel={guessFiveRowLabel(word, marks, r + 1, text, labels)} testID={`guess-five-row-${r}`} style={{ flexDirection: 'row', gap, justifyContent: 'center' }}>
        {Array.from({ length: GUESS_FIVE_LENGTH }, (_, i) => {
          const ch = word[i] ?? '';
          const mark = marks[i];
          const look = guessFiveTileLook(mark, !!ch, theme, accent);
          const face = (
            <View
              style={{
                width: tile,
                height: tile,
                borderRadius: theme.radii.sm,
                borderWidth: 2,
                borderStyle: look.dashed ? 'dashed' : 'solid',
                borderColor: look.border,
                backgroundColor: look.background,
                alignItems: 'center',
                justifyContent: 'center',
                ...(skin ? bare : null),
              }}
            >
              {skin?.behind('flap', tile, tile, { mark: mark ?? '', now: current })}
              <Text style={[font(theme, 'bold'), { fontSize: Math.round(tile * 0.5), color: inkOf(mark) ?? look.color }]}>{paused ? '' : ch.toUpperCase()}</Text>
              {mark && GUESS_FIVE_SIGNS[mark] ? <Text style={{ position: 'absolute', top: 1, right: 4, fontSize: Math.round(tile * 0.22), color: inkOf(mark) ?? look.color }}>{GUESS_FIVE_SIGNS[mark]}</Text> : null}
            </View>
          );
          return mark ? (
            <Pop key={i} trigger={`${r}-${i}-${mark}`}>
              {face}
            </Pop>
          ) : (
            <React.Fragment key={i}>{face}</React.Fragment>
          );
        })}
      </View>
    );
    return current ? (
      <Shake key={r} trigger={bad || null}>
        {rowEl}
      </Shake>
    ) : (
      rowEl
    );
  });

  const keyButton = (key: string, label: string, a11y: string, onPress: () => void, wideKey = false, mark?: GuessFiveMark) => {
    const look = mark ? guessFiveTileLook(mark, true, theme, accent) : { background: c.surfaceAlt, border: c.border, color: c.text, dashed: false };
    const keyW = wideKey ? Math.round(keySize * 1.6) : keySize;
    return (
      <Pressable
        key={key}
        testID={`guess-five-key-${key}`}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: !live }}
        disabled={!live}
        onPress={onPress}
        style={{
          minWidth: keyW,
          height: Math.round(keySize * 1.2),
          paddingHorizontal: wideKey ? 6 : 0,
          borderRadius: theme.radii.sm,
          borderWidth: 1,
          borderStyle: look.dashed ? 'dashed' : 'solid',
          borderColor: look.border,
          backgroundColor: look.background,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: live ? 1 : 0.6,
          ...(skin ? { ...bare, width: keyW, paddingHorizontal: 0 } : null),
        }}
      >
        {skin?.behind('key', keyW, Math.round(keySize * 1.2), { mark: mark ?? '' })}
        <Text style={[font(theme, 'bold'), { fontSize: Math.round(keySize * (wideKey ? 0.32 : 0.42)), color: inkOf(mark) ?? look.color }]}>{wideKey ? label : label.toUpperCase()}</Text>
      </Pressable>
    );
  };

  const keyboard = (
    <View style={{ gap: 6, alignItems: 'center' }}>
      {KEY_ROWS.map((keys, k) => (
        <View key={keys} style={{ flexDirection: 'row', gap: 5, justifyContent: 'center' }}>
          {k === 2 ? keyButton('enter', text.enter, text.enterA11y, enter, true) : null}
          {keys.split('').map((letter) => {
            const mark = keyMarks[letter];
            const a11y = mark ? fmt(labels, text.keyMarked, { letter: letter.toUpperCase(), mark: text[mark] }) : fmt(labels, text.keyA11y, { letter: letter.toUpperCase() });
            return keyButton(letter, letter, a11y, () => type(letter), false, mark);
          })}
          {k === 2 ? keyButton('back', '⌫', text.backA11y, back, true) : null}
        </View>
      ))}
    </View>
  );

  const legend = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md, justifyContent: align, flexWrap: 'wrap' }}>
      {(['place', 'elsewhere', 'absent'] as const).map((m) => {
        const look = guessFiveTileLook(m, true, theme, accent);
        return (
          <View key={m} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: skin ? skin.color(m === 'place' ? 'right' : m === 'elsewhere' ? 'near' : 'wrong') : look.background, borderWidth: skin ? 0 : 2, borderStyle: look.dashed ? 'dashed' : 'solid', borderColor: look.border, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 9, color: inkOf(m) ?? '#ffffff' }}>{GUESS_FIVE_SIGNS[m]}</Text>
            </View>
            <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text[`${m}Short` as const]}</Text>
          </View>
        );
      })}
    </View>
  );

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={text.guessesLeft} value={GUESS_FIVE_TRIES - state.guesses.length} align={align} icon="star" />
      <Stat label={labels.moves} value={state.guesses.length} align={align} />
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: problem ? c.warning : state.outcome === 'win' ? c.success : c.textMuted, textAlign: 'center' }]}>
      {status}
    </Text>
  );

  const board = (
    <View onLayout={room.onBoardLayout} testID="guess-five" accessibilityLabel={text.board} style={{ gap, alignItems: 'center', padding: frame }}>
      {skin?.behind('board', tile * 5 + gap * 4 + frame * 2, tile * GUESS_FIVE_TRIES + gap * (GUESS_FIVE_TRIES - 1) + frame * 2)}
      <Confetti fire={solved ? seq : null} />
      {rows}
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ gap: theme.spacing.md, alignItems: 'center' }}>
          {board}
          {statusEl}
          {keyboard}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {legend}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {board}
      {statusEl}
      {legend}
      {keyboard}
    </View>
  );
}
