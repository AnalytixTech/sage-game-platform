import React, { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { PEG_SOLITAIRE_GAME_ID, pegCount, PegSolitaireState } from '@sagegames/game-peg-solitaire';
import {
  findEvent,
  gameAccent,
  GameViewProps,
  pegGlow,
  pegLayout,
  pegPaths,
  pegPointCells,
  pegPointName,
  pegSolitaireEvents,
  pegSolitaireFrames,
  pegSolitaireStatus,
  pegSolitaireWords,
  useGameEvents,
  usePlayback,
  usePointPick,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, Shake, SIDE_PANEL, Stat, typeStyle, useBoardFit, useMotion } from '../ui/primitives';
import { PointBoard } from './PointBoard';

const BOARD_MAX = 560;

export function PegSolitaireView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<PegSolitaireState>) {
  const motion = useMotion();
  const pb = usePlayback(real, pegSolitaireFrames, motion.reduced);
  const state = pb.state;
  const words = pegSolitaireWords(labels);
  const shape = pegLayout(state.board);
  const over = real.completed || real.ended;
  const off = !!paused || !!ended || over || pb.busy;
  const moves = useMemo(() => (off ? [] : pegPaths(state)), [state, off]);
  const play = useCallback((path: number[]) => dispatch('JUMP', { from: shape.holes[path[0]], to: shape.holes[path[1]] }), [dispatch, shape]);
  const pick = usePointPick(moves, play, real.history.length * 2 + real.undos, shape.layout);
  const { events, seq } = useGameEvents(real, pegSolitaireEvents, 'move');
  const room = useBoardFit(BOARD_MAX, theme.spacing.lg, { sidePanel: true });
  const c = theme.colors;
  const accent = gameAccent(theme, PEG_SOLITAIRE_GAME_ID);

  const width = Math.round(Math.min(room.width, room.height));
  const cells = useMemo(() => pegPointCells(state), [state]);
  const glow = useMemo(() => pegGlow(real), [real]);
  const last = new Map<number, 'you' | 'cpu'>();
  const lastJump = state.history[state.history.length - 1];
  if (lastJump) last.set(shape.pointOf[lastJump.to], 'you');
  const scored = findEvent(events, 'scored');
  const stuck = findEvent(events, 'badGuess');
  const solved = findEvent(events, 'solved');
  const status = pegSolitaireStatus(real, pick.path.length > 0, labels);
  const align = room.wide ? ('flex-start' as const) : ('center' as const);
  const warn = real.stuck || real.hint?.kind === 'undo';

  const stats = (
    <View style={room.wide ? { gap: theme.spacing.md, alignSelf: 'stretch' } : { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }}>
      <Stat label={words.pegsLeft} value={pegCount(real.cells)} align={align} />
      <View>
        <Stat label={labels.score} value={real.score} align={align} icon="star" />
        <FloatUp trigger={scored && scored.points > 0 ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: 0, left: '40%' }} />
      </View>
      <Stat label={labels.moves} value={real.history.length} align={align} />
    </View>
  );

  const statusEl = (
    <Pop trigger={solved || stuck ? seq : null}>
      <Text accessibilityLiveRegion="polite" style={[typeStyle(theme, theme.typography.body), { color: real.completed ? c.success : warn ? c.warning : c.textMuted, textAlign: room.wide ? 'left' : 'center' }]}>
        {status}
      </Text>
    </Pop>
  );

  const buttons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, justifyContent: room.wide ? 'flex-start' : 'center' }}>
      <Button compact variant="ghost" icon="bulb" label={labels.hint} onPress={() => dispatch('HINT', {})} disabled={off} />
      <Button compact variant={real.stuck ? 'primary' : 'ghost'} icon="back" label={words.undo} onPress={() => dispatch('UNDO', {})} disabled={off || real.history.length === 0} />
      {real.stuck && <Button compact variant="ghost" label={words.end} onPress={() => dispatch('END', {})} disabled={off} />}
    </View>
  );

  const board = (
    <Shake trigger={stuck ? seq : null}>
      <PointBoard
        labels={labels}
        testID="peg-solitaire"
        gameId={PEG_SOLITAIRE_GAME_ID}
        onLayout={room.onBoardLayout}
        layout={shape.layout}
        lines={shape.lines}
        cells={cells}
        pick={pick}
        last={last}
        glow={glow}
        doomed={pb.doomed}
        slide={pb.slide}
        width={width}
        aspect={1}
        accent={accent}
        theme={theme}
        disabled={off || pick.locked}
        name={(p) => pegPointName(real, p, words, labels.locale)}
      >
        <Confetti fire={solved ? seq : null} colors={[accent, c.success, c.warning]} />
      </PointBoard>
    </Shake>
  );

  if (room.wide) {
    return (
      <View onLayout={room.onLayout} style={{ flexDirection: 'row', gap: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' }}>
        {board}
        <View style={{ width: SIDE_PANEL, gap: theme.spacing.md }}>
          <Text style={[typeStyle(theme, theme.typography.caption), font(theme, 'medium'), { color: c.textMuted }]}>{words[real.board]}</Text>
          {stats}
          {statusEl}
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
      {buttons}
    </View>
  );
}
