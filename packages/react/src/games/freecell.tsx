import React, { useMemo, useState } from 'react';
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
import { Button, Confetti, useMotion } from '../ui';
import { PatienceShell } from './solitaire/shell';
import { CardSkin } from './cards';
import { PatienceTableView } from './solitaire/table';
import { useBoardRoom, useGameKeys } from './views';

const ID = 'game_freecell_001';
const TABLE_MAX = 820;

export function FreecellView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<FreecellState>) {
  const motion = useMotion();
  // Your move, then each card the game sends up by itself, one at a time.
  const pb = usePlayback(real, freecellFrames, motion.reduced);
  const state = pb.state;
  const { events, seq } = useGameEvents(real, freecellEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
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
  // The keyboard cursor shows once the arrow keys are used.
  const [keyboard, setKeyboard] = useState(false);
  useGameKeys((e) => {
    if (pick.onKey(e.key)) {
      setKeyboard(true);
      return true;
    }
    const key = e.key.toLowerCase();
    if (key === 'u') dispatch('UNDO', {});
    else if (key === 'h') dispatch('HINT', {});
    else if (key === 'f' && canFinish) dispatch('FINISH', {});
    else return false;
    return true;
  }, !off && !pb.busy);

  const arrival = freecellArrival(state);
  const moving = arrival ? { ...arrival, key: `${real.turn}:${pb.key}` } : null;
  const scored = findEvent(events, 'scored');
  const width = room.width || 320;

  const board = (
    <CardSkin.Provider value={skin}>
      <PatienceTableView
        table={table}
        pick={pick}
        rules={rules}
        theme={theme}
        accent={accent}
        width={width}
        maxHeight={Math.max(width * 0.9, room.height)}
        disabled={off || pb.busy}
        moving={moving}
        hint={pb.busy ? null : freecellHintMark(real)}
        showFocus={keyboard && !off}
        onDrop={move}
        testId="freecell"
        boardRef={room.board}
      >
        <Confetti fire={real.won ? seq : null} colors={[accent, c.success, c.warning]} />
      </PatienceTableView>
    </CardSkin.Provider>
  );

  return (
    <PatienceShell
      theme={theme}
      wide={room.wide}
      areaRef={room.area}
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
          <Button compact variant="ghost" icon="back" label={text.undo} onClick={() => dispatch('UNDO', {})} disabled={off || pb.busy || real.history.length === 0} testId="freecell-undo" />
          <Button compact variant="ghost" icon="bulb" label={text.hint} onClick={() => dispatch('HINT', {})} disabled={off || pb.busy || real.stuck} testId="freecell-hint" />
          {canFinish && <Button compact variant="primary" icon="check" label={text.finish} onClick={() => dispatch('FINISH', {})} disabled={off || pb.busy} testId="freecell-finish" />}
        </>
      }
      table={board}
    />
  );
}
