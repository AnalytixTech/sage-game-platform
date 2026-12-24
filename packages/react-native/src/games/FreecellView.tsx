import React, { useMemo } from 'react';
import { freecellCanFinish, FreecellState } from '@sagegames/game-freecell';
import {
  findEvent,
  freecellArrival,
  freecellCaption,
  freecellEvents,
  freecellFrames,
  freecellHintMark,
  freecellMovePayload,
  freecellPickRules,
  freecellStatus,
  freecellTable,
  freecellText,
  gameAccent,
  GameViewProps,
  patienceClock,
  useGameEvents,
  usePatiencePick,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, useBoardFit, useMotion } from '../ui/primitives';
import { PatienceShell } from './Solitaire/Shell';
import { CardSkin } from './Cards';
import { PatienceTableView } from './Solitaire/Table';

const ID = 'game_freecell_001';
const TABLE_MAX = 820;

export function FreecellView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<FreecellState>) {
  const motion = useMotion();
  const pb = usePlayback(real, freecellFrames, motion.reduced);
  const state = pb.state;
  const { events, seq } = useGameEvents(real, freecellEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.md, { sidePanel: true });
  const text = freecellText(labels);
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const c = theme.colors;
  const off = !!paused || !!ended || real.over;

  const table = useMemo(() => freecellTable(state, labels), [state, labels]);
  const rules = useMemo(() => freecellPickRules(real), [real]);
  const move = (from: number, index: number, to: number) => dispatch('MOVE', freecellMovePayload(real, from, index, to));
  const pick = usePatiencePick(table, rules, move, () => undefined, real.turn, off || pb.busy);

  const canFinish = freecellCanFinish(real);
  const arrival = freecellArrival(state);
  const scored = findEvent(events, 'scored');

  return (
    <PatienceShell
      theme={theme}
      wide={room.wide}
      onLayout={room.onLayout}
      caption={freecellCaption(real, labels)}
      stats={[
        { label: labels.score, value: Math.max(0, real.score), icon: 'star', float: scored ? { trigger: seq, text: `+${scored.points}`, color: c.success } : null },
        { label: labels.moves, value: real.moves },
        { label: labels.time, value: patienceClock(real.wonAtMs ?? elapsedMs), icon: 'clock' },
      ]}
      status={freecellStatus(real, pick.sel, labels)}
      warn={real.stuck}
      statusPop={real.stuck || real.won || canFinish ? seq : null}
      buttons={
        <>
          <Button compact variant="ghost" icon="back" label={text.undo} onPress={() => dispatch('UNDO', {})} disabled={off || pb.busy || real.history.length === 0} testID="freecell-undo" />
          <Button compact variant="ghost" icon="bulb" label={text.hint} onPress={() => dispatch('HINT', {})} disabled={off || pb.busy || real.stuck} testID="freecell-hint" />
          {canFinish && <Button compact variant="primary" icon="check" label={text.finish} onPress={() => dispatch('FINISH', {})} disabled={off || pb.busy} testID="freecell-finish" />}
        </>
      }
      table={
        <CardSkin.Provider value={skin}>
          <PatienceTableView
            table={table}
            pick={pick}
            theme={theme}
            accent={accent}
            width={room.width}
            maxHeight={room.height}
            disabled={off || pb.busy}
            moving={arrival ? { ...arrival, key: `${real.turn}:${pb.key}` } : null}
            hint={pb.busy ? null : freecellHintMark(real)}
            testID="freecell"
            onLayout={room.onBoardLayout}
          >
            <Confetti fire={real.won ? seq : null} colors={[accent, c.success, c.warning]} />
          </PatienceTableView>
        </CardSkin.Provider>
      }
    />
  );
}
