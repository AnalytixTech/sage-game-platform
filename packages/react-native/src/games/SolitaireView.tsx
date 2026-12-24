import React, { useMemo } from 'react';
import { SOL_STOCK, solitaireCanFinish, SolitaireState } from '@sagegames/game-solitaire';
import {
  findEvent,
  gameAccent,
  GameViewProps,
  patienceClock,
  solitaireArrival,
  solitaireCaption,
  solitaireEvents,
  solitaireFrames,
  solitaireHintMark,
  solitaireMovePayload,
  solitairePickRules,
  solitaireStatus,
  solitaireTable,
  solitaireText,
  useGameEvents,
  usePatiencePick,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, useBoardFit, useMotion } from '../ui/primitives';
import { PatienceShell } from './Solitaire/Shell';
import { CardSkin } from './Cards';
import { PatienceTableView } from './Solitaire/Table';

const ID = 'game_solitaire_001';
const TABLE_MAX = 760;

export function SolitaireView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<SolitaireState>) {
  const motion = useMotion();
  const pb = usePlayback(real, solitaireFrames, motion.reduced);
  const state = pb.state;
  const { events, seq } = useGameEvents(real, solitaireEvents, 'card');
  const room = useBoardFit(TABLE_MAX, theme.spacing.md, { sidePanel: true });
  const text = solitaireText(labels);
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const c = theme.colors;
  const off = !!paused || !!ended || real.over;

  const table = useMemo(() => solitaireTable(state, labels), [state, labels]);
  const rules = useMemo(() => solitairePickRules(real), [real]);
  const move = (from: number, index: number, to: number) => dispatch('MOVE', solitaireMovePayload(real, from, index, to));
  const pick = usePatiencePick(table, rules, move, (pile) => pile === SOL_STOCK && dispatch('DRAW', {}), real.turn, off || pb.busy);

  const canFinish = solitaireCanFinish(real);
  const arrival = solitaireArrival(state);
  const scored = findEvent(events, 'scored');

  return (
    <PatienceShell
      theme={theme}
      wide={room.wide}
      onLayout={room.onLayout}
      caption={solitaireCaption(real, labels)}
      stats={[
        { label: labels.score, value: Math.max(0, real.score), icon: 'star', float: scored ? { trigger: seq, text: `+${scored.points}`, color: c.success } : null },
        { label: labels.moves, value: real.moves },
        { label: labels.time, value: patienceClock(real.wonAtMs ?? elapsedMs), icon: 'clock' },
      ]}
      status={solitaireStatus(real, pick.sel, labels)}
      warn={real.stuck}
      statusPop={real.stuck || real.won || canFinish ? seq : null}
      buttons={
        <>
          <Button compact variant="ghost" icon="back" label={text.undo} onPress={() => dispatch('UNDO', {})} disabled={off || pb.busy || real.history.length === 0} testID="solitaire-undo" />
          <Button compact variant="ghost" icon="bulb" label={text.hint} onPress={() => dispatch('HINT', {})} disabled={off || pb.busy || real.stuck} testID="solitaire-hint" />
          {canFinish && <Button compact variant="primary" icon="check" label={text.finish} onPress={() => dispatch('FINISH', {})} disabled={off || pb.busy} testID="solitaire-finish" />}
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
            hint={pb.busy ? null : solitaireHintMark(real)}
            testID="solitaire"
            onLayout={room.onBoardLayout}
          >
            <Confetti fire={real.won ? seq : null} colors={[accent, c.success, c.warning]} />
          </PatienceTableView>
        </CardSkin.Provider>
      }
    />
  );
}
