import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { UNSCRAMBLE_GAME_ID, unscrambleHintCost, unscrambleHintsLeft, UnscrambleState, unscrambleTimeLeft } from '@sagegames/game-unscramble';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  unscrambleEvents,
  unscrambleFrames,
  unscrambleHintLabel,
  unscrambleStatus,
  unscrambleText,
  unscrambleTilesFor,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, ProgressBar, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 520;

export function UnscrambleView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<UnscrambleState>) {
  const motion = useMotion();
  const pb = usePlayback(real, unscrambleFrames, motion.reduced);
  const state = pb.state;
  const text = unscrambleText(labels);
  const { events, seq } = useGameEvents(real, unscrambleEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(UNSCRAMBLE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, UNSCRAMBLE_GAME_ID);
  const [picked, setPicked] = useState<number[]>([]);
  // Tile order on screen only; shuffling it is not part of the game.
  const [order, setOrder] = useState<number[]>([]);
  const key = `${real.round}|${real.revealed}`;
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setPicked([]);
    if (!real.revealed) setOrder([]);
  }

  const jumble = state.scrambles[state.round] ?? '';
  const roundEnd = state.results[state.round];
  const live = !paused && !ended && !state.over && !pb.busy && !roundEnd;
  const locked = live ? unscrambleTilesFor(jumble, state.revealed) : [];
  const used = new Set([...locked, ...picked]);
  const word = state.revealed + picked.map((i) => jumble[i]).join('');
  const tileOrder = order.length === jumble.length ? order : jumble.split('').map((_, i) => i);
  const left = unscrambleTimeLeft(state, Math.max(elapsedMs, state.elapsedMs));
  const hintsLeft = unscrambleHintsLeft(state);
  const scored = events.find((e) => e.kind === 'scored');
  const bad = events.some((e) => e.kind === 'badGuess' || e.kind === 'passed');
  const allSolved = state.over && state.results.every((r) => r.solved);
  const status = unscrambleStatus(state, text, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const pick = (i: number) => {
    if (live && !used.has(i)) setPicked([...picked, i]);
  };
  const clear = () => live && setPicked([]);
  const submit = () => {
    if (live && word.length === jumble.length) dispatch('GUESS', { word });
  };
  const shuffle = () => {
    const next = jumble.split('').map((_, i) => i);
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setOrder(next);
  };

  const width = Math.min(room.width, BOARD_MAX);
  const n = Math.max(4, jumble.length);
  const tile = Math.max(32, Math.min(58, Math.floor((width - 6 * (n - 1)) / n)));

  /** The tile that each place's letter came from, so it keeps its colour. */
  const from = (i: number) => locked[i] ?? picked[i - locked.length] ?? i;
  const slot = (ch: string, i: number, look: 'empty' | 'typed' | 'given' | 'solved' | 'missed') => {
    const bg = look === 'solved' ? alpha(c.success, 0.3) : look === 'missed' ? alpha(c.warning, 0.3) : look === 'given' ? alpha(accent, 0.35) : look === 'typed' ? alpha(accent, 0.14) : 'transparent';
    return (
      <View
        key={i}
        style={{ width: tile, height: tile, borderRadius: theme.radii.sm, borderWidth: 2, borderStyle: look === 'empty' ? 'dashed' : 'solid', borderColor: look === 'empty' ? c.border : accent, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', ...(skin ? bare : null) }}
      >
        {skin?.behind('slot', tile, tile, { look })}
        {skin ? (ch ? skin.behind('magnet', tile, tile, { letter: ch.toUpperCase(), i: from(i) }) : null) : <Text style={[font(theme, 'bold'), { fontSize: Math.round(tile * 0.5), color: c.text }]}>{ch.toUpperCase()}</Text>}
      </View>
    );
  };

  const answerRow = roundEnd ? (
    <Pop trigger={`end-${state.round}`}>
      <View accessible accessibilityLabel={fmt(labels, roundEnd.solved ? text.resultSolved : text.resultMissed, { word: roundEnd.word.toUpperCase(), n: roundEnd.points })} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {roundEnd.word.split('').map((ch, i) => slot(ch, i, roundEnd.solved ? 'solved' : 'missed'))}
      </View>
    </Pop>
  ) : (
    <Shake trigger={bad ? seq : null}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={word ? fmt(labels, text.answer, { word: word.toUpperCase() }) : text.answerEmpty} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {jumble.split('').map((_, i) => slot(paused ? '' : word[i] ?? '', i, i < state.revealed.length ? 'given' : word[i] ? 'typed' : 'empty'))}
      </View>
    </Shake>
  );

  const tiles = (
    <View accessibilityLabel={text.jumble} testID="unscramble-jumble" style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
      {tileOrder.map((i) => {
        const ch = jumble[i];
        const isUsed = used.has(i) || !!roundEnd;
        return (
          <Pressable
            key={i}
            testID={`unscramble-tile-${i}`}
            accessibilityRole="button"
            accessibilityLabel={fmt(labels, isUsed ? text.tileUsed : text.tileA11y, { letter: ch.toUpperCase() })}
            accessibilityState={{ disabled: !live || isUsed }}
            disabled={!live || isUsed}
            onPress={() => pick(i)}
            style={{ width: tile, height: tile, borderRadius: theme.radii.sm, borderWidth: 1, borderColor: c.border, backgroundColor: isUsed ? 'transparent' : c.surfaceRaised, opacity: isUsed && !skin ? 0.35 : 1, alignItems: 'center', justifyContent: 'center', ...(skin ? bare : null) }}
          >
            {skin ? skin.behind('magnet', tile, tile, { letter: paused ? '' : ch.toUpperCase(), i, used: isUsed }) : <Text style={[font(theme, 'bold'), { fontSize: Math.round(tile * 0.5), color: isUsed ? c.textMuted : c.text }]}>{paused ? '' : ch.toUpperCase()}</Text>}
          </Pressable>
        );
      })}
    </View>
  );

  const buttons = state.over ? null : (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: 'center' }}>
      <Button compact variant="secondary" label={text.shuffle} disabled={!live} onPress={shuffle} />
      <Button compact variant="secondary" label={text.clear} disabled={!live || !picked.length} onPress={clear} />
      {state.hints ? (
        <Button
          compact
          variant="secondary"
          label={unscrambleHintLabel(state, text, labels)}
          accessibilityLabel={hintsLeft ? fmt(labels, text.hintA11y, { n: unscrambleHintCost(jumble.length) }) : text.noHints}
          disabled={!live || hintsLeft <= 0}
          onPress={() => dispatch('HINT', {})}
          testID="unscramble-hint"
        />
      ) : null}
      <Button compact variant="ghost" label={text.skip} disabled={!live} onPress={() => dispatch('SKIP', {})} />
      <Button compact label={text.enter} disabled={!live || word.length !== jumble.length} onPress={submit} testID="unscramble-enter" />
    </View>
  );

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={text.round} value={`${Math.min(state.round + 1, state.words.length)}/${state.words.length}`} align={align} />
      <Stat label={text.points} value={state.points} align={align} icon="star" />
      <Stat label={text.timeLeft} value={fmt(labels, text.seconds, { n: Math.ceil(left / 1000) })} align={align} icon="clock" />
    </View>
  );

  const results = (
    <View style={{ gap: 4, width: '100%', maxWidth: BOARD_MAX }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text.results}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {state.results.map((r, i) => (
          <View key={i} accessible accessibilityLabel={fmt(labels, r.solved ? text.resultSolved : text.resultMissed, { word: r.word.toUpperCase(), n: r.points })} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: alpha(r.solved ? c.success : c.warning, 0.16) }}>
            <Text style={[font(theme, 'medium'), { fontSize: 13, color: c.text }]}>
              {r.solved ? '✓' : '✗'} {r.word.toUpperCase()}
              {r.solved ? ` +${r.points}` : ''}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.warning : c.textMuted, textAlign: 'center' }]}>
      {status}
    </Text>
  );

  const play = (
    <View onLayout={room.onBoardLayout} testID="unscramble" style={{ gap: theme.spacing.md, alignItems: 'center', width: '100%', maxWidth: BOARD_MAX }}>
      <Confetti fire={allSolved ? seq : null} />
      {state.over ? null : <View style={{ alignSelf: 'stretch' }}><ProgressBar fraction={state.roundMs ? left / state.roundMs : 0} color={left < 10000 ? c.warning : accent} /></View>}
      {state.over ? null : answerRow}
      {state.over ? null : tiles}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '20%', left: '45%' }} />
      {buttons}
    </View>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ gap: theme.spacing.md, alignItems: 'center', flex: 1 }}>
          {play}
          {statusEl}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {results}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {play}
      {statusEl}
      {results}
    </View>
  );
}
