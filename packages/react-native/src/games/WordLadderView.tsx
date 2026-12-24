import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { WORD_LADDER_GAME_ID, wordLadderProblem, WordLadderState } from '@sagegames/game-word-ladder';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  SageTheme,
  useGameEvents,
  usePlayback,
  wordLadderChanged,
  wordLadderEvents,
  wordLadderFrames,
  wordLadderGap,
  wordLadderProblemText,
  wordLadderSpoken,
  wordLadderStatus,
  wordLadderText,
  wordLadderVisible,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 480;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

type TileTone = 'plain' | 'changed' | 'placed' | 'target' | 'draft' | 'empty';

function Tile({ ch, tone, size, theme, accent, pop }: { ch: string; tone: TileTone; size: number; theme: SageTheme; accent: string; pop?: unknown }) {
  const c = theme.colors;
  const skin = useSkin(WORD_LADDER_GAME_ID);
  const bg = tone === 'changed' ? alpha(accent, 0.35) : tone === 'target' ? alpha(accent, 0.18) : tone === 'empty' ? 'transparent' : c.surfaceAlt;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: theme.radii.sm,
        backgroundColor: bg,
        borderWidth: tone === 'plain' || tone === 'changed' || tone === 'placed' ? 1 : 2,
        borderStyle: tone === 'empty' ? 'dashed' : 'solid',
        borderColor: tone === 'draft' || tone === 'target' ? accent : tone === 'empty' ? alpha(c.textMuted, 0.4) : c.border,
        borderBottomWidth: tone === 'placed' ? 3 : undefined,
        borderBottomColor: tone === 'placed' ? c.success : undefined,
        alignItems: 'center',
        justifyContent: 'center',
        ...(skin ? { ...bare, borderBottomWidth: 0 } : null),
      }}
    >
      {skin?.behind('tile', size, size, { tone })}
      {ch ? (
        <Pop trigger={pop ?? null}>
          <Text style={[{ fontSize: Math.round(size * 0.5), color: skin ? skin.color('print') : c.text }, font(theme, 'bold')]}>{ch.toUpperCase()}</Text>
        </Pop>
      ) : null}
    </View>
  );
}

export function WordLadderView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<WordLadderState>) {
  const motion = useMotion();
  // Reaching the target lights the climb up rung by rung.
  const pb = usePlayback(real, wordLadderFrames, motion.reduced);
  const state = pb.state;
  const text = wordLadderText(labels);
  const { events, seq } = useGameEvents(state, wordLadderEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(WORD_LADDER_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, WORD_LADDER_GAME_ID);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<{ text: string; n: number } | null>(null);
  const active = !paused && !ended && !state.over && !pb.busy;
  const current = state.ladder[state.ladder.length - 1];
  const solved = events.some((e) => e.kind === 'solved');
  const bad = !!problem || events.some((e) => e.kind === 'badGuess');

  const submit = () => {
    if (!active || !draft) return;
    const word = draft.toLowerCase();
    const why = wordLadderProblem(state, word);
    if (why) {
      setProblem({ text: wordLadderProblemText(state, why, word, labels), n: (problem?.n ?? 0) + 1 });
      return;
    }
    dispatch('STEP', { word });
    setDraft('');
    setProblem(null);
  };
  const typeLetter = (letter: string) => {
    if (!active || draft.length >= 8) return;
    setDraft(draft + letter);
    setProblem(null);
  };
  const erase = () => {
    setDraft(draft.slice(0, -1));
    setProblem(null);
  };
  const help = (type: 'HINT' | 'UNDO') => {
    if (!active) return;
    dispatch(type, {});
    setDraft('');
    setProblem(null);
  };

  const width = Math.min(room.width, BOARD_MAX);
  const longest = Math.max(state.target.length, current.length, draft.length, ...state.ladder.map((w) => w.length));
  const tile = Math.max(26, Math.min(46, Math.floor((width - 40 - 6 * (longest - 1)) / longest)));
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const { rungs, hidden } = wordLadderVisible(state);

  const rowW = tile * longest + 6 * (longest - 1) + 36;
  const rungRow = (key: React.Key, children: React.ReactNode, label: string, testID?: string) => (
    <View key={key} accessible accessibilityLabel={label} testID={testID} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 10, ...(skin ? { width: rowW } : null) }}>
      {skin?.behind('rung', rowW, tile + 8, { ghost: String(key).startsWith('gap') })}
      {children}
    </View>
  );
  const lettersOf = (word: string, prev: string | null, popKey?: unknown) => {
    const changed = new Set(prev ? wordLadderChanged(prev, word) : []);
    return word.split('').map((ch, i) => (
      <Tile key={i} ch={ch} tone={changed.has(i) ? 'changed' : ch === state.target[i] && word.length === state.target.length ? 'placed' : 'plain'} size={tile} theme={theme} accent={accent} pop={changed.has(i) ? popKey : undefined} />
    ));
  };

  const draftSlots = Math.max(current.length, draft.length);
  const ladder = (
    <View onLayout={room.onBoardLayout} accessibilityLabel={wordLadderSpoken(state, labels)} testID="word-ladder" style={{ gap: 2, alignSelf: 'center', paddingVertical: 6 }}>
      <Confetti fire={solved ? seq : null} />
      {skin ? (
        (['left', 'right'] as const).map((edge) => (
          <View key={edge} style={{ position: 'absolute', top: -8, bottom: -8, [edge]: 3, width: 14, overflow: 'hidden' }}>
            {skin.draw('rope', 14, 900)}
          </View>
        ))
      ) : (
        <>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 2, width: 4, borderRadius: 2, backgroundColor: alpha(accent, 0.45) }} />
          <View style={{ position: 'absolute', top: 0, bottom: 0, right: 2, width: 4, borderRadius: 2, backgroundColor: alpha(accent, 0.45) }} />
        </>
      )}
      {rungs.map(([index, word], k) => (
        <React.Fragment key={index}>
          {k === 1 && hidden ? <Text style={[typeStyle(theme, theme.typography.caption), { textAlign: 'center', color: c.textMuted }]}>⋮ {fmt(labels, text.more, { n: hidden })}</Text> : null}
          {rungRow(index, lettersOf(word, index ? state.ladder[index - 1] : null, `${index}-${word}`), fmt(labels, text.a11yRung, { n: index, word: word.toUpperCase() }), `word-ladder-rung-${index}`)}
        </React.Fragment>
      ))}
      {!state.over ? (
        <Shake trigger={problem ? problem.n : null}>
          {rungRow(
            'draft',
            Array.from({ length: draftSlots }, (_, i) => <Tile key={i} ch={draft[i] ?? ''} tone={i === draft.length ? 'draft' : draft[i] ? 'plain' : 'empty'} size={tile} theme={theme} accent={accent} />),
            fmt(labels, text.a11yDraft, { word: draft.toUpperCase() || '…' }),
            'word-ladder-draft'
          )}
        </Shake>
      ) : null}
      {Array.from({ length: wordLadderGap(state) }, (_, g) =>
        rungRow(`gap-${g}`, Array.from({ length: state.target.length }, (_, i) => <Tile key={i} ch="" tone="empty" size={tile} theme={theme} accent={accent} />), '')
      )}
      {!state.over
        ? rungRow(
            'target',
            state.target.split('').map((ch, i) => <Tile key={i} ch={ch} tone="target" size={tile} theme={theme} accent={accent} />),
            fmt(labels, text.a11yTarget, { word: state.target.toUpperCase() }),
            'word-ladder-target'
          )
        : null}
    </View>
  );

  const stats = (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={text.steps} value={state.ladder.length - 1} align={align} />
      <Stat label={text.par} value={state.par} align={align} icon="star" />
      <Stat label={text.hints} value={state.hints} align={align} icon="bulb" />
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }]}>
      {problem ? problem.text : wordLadderStatus(state, labels)}
    </Text>
  );

  const keyWidth = room.wide ? SIDE_PANEL : width;
  const key = Math.max(24, Math.min(40, Math.floor((keyWidth - 9 * 4) / 10)));
  const keyStyle = (w: number) => ({
    width: w,
    height: Math.round(key * 1.2),
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    opacity: active ? 1 : 0.6,
    ...(skin ? bare : null),
  });
  const keyboard = (
    <View style={{ gap: 5, alignItems: 'center' }}>
      {KEY_ROWS.map((keys, r) => (
        <View key={keys} style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
          {r === KEY_ROWS.length - 1 ? (
            <Pressable testID="word-ladder-go" accessibilityRole="button" accessibilityLabel={text.go} disabled={!active || !draft} onPress={submit} style={[keyStyle(Math.round(key * 1.5)), skin ? null : { backgroundColor: accent }]}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2), { go: true })}
              <Text style={[{ fontSize: Math.round(key * 0.32), color: c.onPrimary }, font(theme, 'bold')]}>{text.go}</Text>
            </Pressable>
          ) : null}
          {keys.split('').map((letter) => (
            <Pressable
              key={letter}
              testID={`word-ladder-key-${letter}`}
              accessibilityRole="button"
              accessibilityLabel={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              disabled={!active}
              onPress={() => typeLetter(letter)}
              style={keyStyle(key)}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.42), color: c.text }, font(theme, 'bold')]}>{letter.toUpperCase()}</Text>
            </Pressable>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={text.erase} disabled={!active} onPress={erase} style={keyStyle(Math.round(key * 1.5))}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              <Text style={[{ fontSize: Math.round(key * 0.45), color: c.text }, font(theme, 'bold')]}>⌫</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );

  const buttons = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignSelf: 'stretch' }}>
      <View style={{ flex: 1 }}>
        <Button compact variant="ghost" icon="back" label={text.undo} testID="word-ladder-undo" disabled={!active || state.ladder.length < 2} onPress={() => help('UNDO')} />
      </View>
      <View style={{ flex: 1 }}>
        <Button compact variant="ghost" icon="bulb" label={text.hint} testID="word-ladder-hint" disabled={!active} onPress={() => help('HINT')} />
      </View>
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: theme.spacing.md, alignItems: 'center' }}>
          {ladder}
          {statusEl}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {buttons}
          {state.over ? null : keyboard}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {ladder}
      {statusEl}
      {state.over ? null : keyboard}
      {buttons}
    </View>
  );
}
