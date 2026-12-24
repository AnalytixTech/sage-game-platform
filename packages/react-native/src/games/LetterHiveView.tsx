import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LETTER_HIVE_GAME_ID, LETTER_HIVE_LEVELS, LETTER_HIVE_RANKS, letterHiveRank, LetterHiveState } from '@sagegames/game-letter-hive';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  LETTER_HIVE_CELLS,
  letterHiveEvents,
  letterHiveFrames,
  letterHiveNextRank,
  letterHiveRankName,
  letterHiveStatus,
  letterHiveText,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { bare } from '../skin';

const BOARD_MAX = 420;

export function LetterHiveView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<LetterHiveState>) {
  const motion = useMotion();
  const pb = usePlayback(real, letterHiveFrames, motion.reduced);
  const state = pb.state;
  const text = letterHiveText(labels);
  const { events, seq } = useGameEvents(real, letterHiveEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const skin = useSkin(LETTER_HIVE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, LETTER_HIVE_GAME_ID);
  const [draft, setDraft] = useState('');
  const [order, setOrder] = useState(() => real.outer.map((_, i) => i));
  const [seenMoves, setSeenMoves] = useState(real.moves);
  if (seenMoves !== real.moves) {
    setSeenMoves(real.moves);
    setDraft('');
  }

  const live = !paused && !ended && !state.over;
  const letters = new Set([state.centre, ...state.outer]);
  const scored = events.find((e) => e.kind === 'scored');
  const bad = events.some((e) => e.kind === 'badGuess');
  const goalHit = events.some((e) => e.kind === 'solved');
  const rank = letterHiveRank(state.points, state.total);
  const reached = LETTER_HIVE_RANKS.findIndex((r) => r.id === rank);
  const goal = LETTER_HIVE_LEVELS[state.level].goal;
  const next = letterHiveNextRank(state);
  const status = letterHiveStatus(state, text, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);

  const type = (letter: string) => {
    if (live && draft.length < 20) setDraft(draft + letter);
  };
  const back = () => live && setDraft(draft.slice(0, -1));
  const submit = () => {
    if (live && draft) dispatch('WORD', { word: draft });
  };
  const shuffle = () => {
    // Only the order on screen changes; it is not part of the game.
    const nextOrder = order.slice();
    for (let i = nextOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nextOrder[i], nextOrder[j]] = [nextOrder[j], nextOrder[i]];
    }
    setOrder(nextOrder);
  };

  const width = Math.min(room.width, BOARD_MAX);
  // Round cells stand in for hexagons; neighbours sit a cell apart in the same honeycomb pattern.
  const cell = Math.max(54, Math.min(92, Math.floor(width / 3.3), Math.floor((room.height - 40) / 3.6)));
  const boxW = cell * 3.2;
  const boxH = cell * (skin ? 3.05 : 2.9);
  const cellLetters = [state.centre, ...order.map((i) => state.outer[i])];

  const hive = (
    <View testID="letter-hive" accessibilityLabel={text.hive} style={{ width: boxW, height: boxH }}>
      {LETTER_HIVE_CELLS.map((p, i) => {
        const letter = cellLetters[i] ?? '';
        const centre = i === 0;
        return (
          <Pressable
            key={i}
            testID={`letter-hive-cell-${i}`}
            accessibilityRole="button"
            accessibilityLabel={fmt(labels, centre ? text.centreA11y : text.letterA11y, { letter: letter.toUpperCase() })}
            accessibilityState={{ disabled: !live }}
            disabled={!live}
            onPress={() => type(letter)}
            style={{
              position: 'absolute',
              left: boxW / 2 + p.x * cell * 1.04 - (cell * 0.94) / 2,
              top: boxH / 2 + p.y * cell * 1.04 - (cell * 0.94) / 2,
              width: cell * 0.94,
              height: cell * 0.94,
              borderRadius: cell,
              backgroundColor: centre ? accent : alpha(accent, 0.2),
              alignItems: 'center',
              justifyContent: 'center',
              ...(skin
                ? { ...bare, left: boxW / 2 + p.x * cell * 1.06 - cell / 2, top: boxH / 2 + p.y * cell * 1.06 - (cell * 1.1547) / 2, width: cell, height: cell * 1.1547 }
                : null),
            }}
          >
            {skin?.behind('cell', cell, cell * 1.1547, { middle: centre })}
            <Text style={[font(theme, 'bold'), { fontSize: Math.round(cell * 0.4), color: skin ? skin.color(centre ? 'honeyPrint' : 'print') : centre ? '#ffffff' : c.text }]}>{paused ? '' : letter.toUpperCase()}</Text>
          </Pressable>
        );
      })}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '10%', left: '45%' }} />
    </View>
  );

  const typed = (
    <Shake trigger={bad ? seq : null}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={draft ? fmt(labels, text.typed, { word: draft.toUpperCase() }) : text.typedEmpty} style={{ minHeight: 40, minWidth: 180, borderBottomWidth: 2, borderBottomColor: c.border, flexDirection: 'row', justifyContent: 'center' }}>
        {draft.split('').map((ch, i) => (
          <Text key={i} style={[font(theme, 'bold'), { fontSize: 28, letterSpacing: 2, color: ch === state.centre ? accent : letters.has(ch) ? c.text : c.textMuted }]}>
            {ch.toUpperCase()}
          </Text>
        ))}
      </View>
    </Shake>
  );

  const buttons = state.over ? null : (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: 'center' }}>
      <Button compact variant="secondary" label={text.delete} disabled={!live || !draft} onPress={back} />
      <Button compact variant="secondary" label={text.shuffle} disabled={!live} onPress={shuffle} />
      <Button compact label={text.enter} disabled={!live || !draft} onPress={submit} testID="letter-hive-enter" />
      <Button compact variant="ghost" label={text.finish} disabled={!live} onPress={() => dispatch('FINISH', {})} />
    </View>
  );

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={text.rank} value={letterHiveRankName(rank, text)} align={align} icon="star" />
      <Stat label={text.points} value={state.points} align={align} />
      <Stat label={text.words} value={`${state.found.length}/${state.answerCount}`} align={align} />
    </View>
  );

  const track = (
    <View style={{ gap: 4, width: '100%', maxWidth: BOARD_MAX }}>
      <View accessible accessibilityLabel={`${text.rank}: ${letterHiveRankName(rank, text)}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
        {LETTER_HIVE_RANKS.map((r, i) => (
          <React.Fragment key={r.id}>
            {i > 0 ? <View style={{ flex: 1, height: 3, backgroundColor: i <= reached ? accent : c.border }} /> : null}
            <View style={{ width: r.id === goal ? 16 : 12, height: r.id === goal ? 16 : 12, borderRadius: 8, backgroundColor: i <= reached ? accent : c.surface, borderWidth: 2, borderColor: r.id === goal ? c.warning : i <= reached ? accent : c.border }} />
          </React.Fragment>
        ))}
      </View>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {fmt(labels, text.goal, { rank: letterHiveRankName(goal, text) })}
        {next && !state.over ? ` · ${fmt(labels, text.nextRank, { n: next.need, rank: letterHiveRankName(next.rank, text) })}` : ''}
      </Text>
    </View>
  );

  const wordList = (title: string, words: readonly string[], tone: string) => (
    <View style={{ gap: 4, width: '100%', maxWidth: BOARD_MAX }}>
      <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{title}</Text>
      <ScrollView style={{ maxHeight: 140 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {words.length ? (
          words.map((w) => (
            <View key={w} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: alpha(tone, 0.14) }}>
              <Text style={[font(theme, 'medium'), { fontSize: 13, color: c.text }]}>{w.toUpperCase()}</Text>
            </View>
          ))
        ) : (
          <Text style={[typeStyle(theme, theme.typography.caption), { color: c.textMuted }]}>{text.noneYet}</Text>
        )}
      </ScrollView>
    </View>
  );
  const missed = state.over ? state.answers.filter((w) => !state.found.includes(w)) : [];

  const statusEl = (
    <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: bad ? c.warning : state.outcome === 'win' ? c.success : c.textMuted, textAlign: 'center' }]}>
      {status}
    </Text>
  );

  const play = (
    <View onLayout={room.onBoardLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      <Confetti fire={goalHit ? seq : null} />
      {state.over ? null : typed}
      <Pop trigger={state.over ? 'over' : null}>{hive}</Pop>
      {buttons}
    </View>
  );

  const lists = (
    <>
      {wordList(text.foundList, state.found, accent)}
      {state.over && missed.length ? wordList(text.missedList, missed, c.warning) : null}
    </>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ gap: theme.spacing.md, alignItems: 'center' }}>
          {statusEl}
          {play}
        </View>
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          {stats}
          {track}
          {lists}
        </View>
      </View>
    );
  }
  return (
    <View onLayout={room.onLayout} style={{ gap: theme.spacing.md, alignItems: 'center' }}>
      {stats}
      {track}
      {statusEl}
      {play}
      {lists}
    </View>
  );
}
