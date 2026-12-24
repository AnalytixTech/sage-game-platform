import React, { useMemo, useState } from 'react';
import { SPIDER_STOCK, spiderSolitaireCanDeal, SpiderSolitaireState } from '@sagegames/game-spider-solitaire';
import {
  findEvent,
  gameAccent,
  GameViewProps,
  patienceClock,
  spiderSolitaireArrivals,
  spiderSolitaireCaption,
  spiderSolitaireEvents,
  spiderSolitaireFrames,
  spiderSolitaireHintMark,
  spiderSolitaireMovePayload,
  spiderSolitairePickRules,
  spiderSolitaireStatus,
  spiderSolitaireTable,
  spiderSolitaireText,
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

const ID = 'game_spider_solitaire_001';
const TABLE_MAX = 900;

export function SpiderSolitaireView({ state: real, dispatch, theme, labels, paused, ended, elapsedMs }: GameViewProps<SpiderSolitaireState>) {
  const motion = useMotion();
  // Your move or deal, then each finished run leaving the table, one at a time.
  const pb = usePlayback(real, spiderSolitaireFrames, motion.reduced);
  const state = pb.state;
  const { events, seq } = useGameEvents(real, spiderSolitaireEvents, 'card');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(TABLE_MAX, true);
  const text = spiderSolitaireText(labels);
  const skin = useSkin(ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, ID);
  const c = theme.colors;
  const off = !!paused || !!ended || real.over;

  const table = useMemo(() => spiderSolitaireTable(state, labels), [state, labels]);
  const rules = useMemo(() => spiderSolitairePickRules(real), [real]);
  const move = (from: number, index: number, to: number) => dispatch('MOVE', spiderSolitaireMovePayload(real, from, index, to));
  const canDeal = spiderSolitaireCanDeal(real);
  const deal = () => dispatch('DEAL', {});
  const pick = usePatiencePick(table, rules, move, (pile) => pile === SPIDER_STOCK && deal(), real.turn, off || pb.busy);

  // The keyboard cursor shows once the arrow keys are used.
  const [keyboard, setKeyboard] = useState(false);
  useGameKeys((e) => {
    if (pick.onKey(e.key)) {
      setKeyboard(true);
      return true;
    }
    const key = e.key.toLowerCase();
    if (key === 'd') deal();
    else if (key === 'u') dispatch('UNDO', {});
    else if (key === 'h') dispatch('HINT', {});
    else return false;
    return true;
  }, !off && !pb.busy);

  const moving = spiderSolitaireArrivals(state).map((m) => ({ ...m, key: `${real.turn}:${pb.key}` }));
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
        maxHeight={Math.max(width * 0.8, room.height)}
        disabled={off || pb.busy}
        moving={moving.length ? moving : null}
        hint={pb.busy ? null : spiderSolitaireHintMark(real)}
        showFocus={keyboard && !off}
        onDrop={move}
        testId="spider-solitaire"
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
      caption={spiderSolitaireCaption(real, labels)}
      stats={[
        { label: labels.score, value: Math.max(0, real.score), icon: 'star', float: scored ? { trigger: seq, text: `+${scored.points}`, color: c.success } : null },
        { label: text.runs, value: `${real.done.length}/8` },
        { label: labels.moves, value: real.moves },
        { label: labels.time, value: patienceClock(real.wonAtMs ?? elapsedMs), icon: 'clock' },
      ]}
      status={spiderSolitaireStatus(real, pick.sel, labels)}
      warn={real.stuck}
      statusPop={real.stuck || real.won ? seq : null}
      buttons={
        <>
          <Button compact variant="ghost" icon="back" label={text.undo} onClick={() => dispatch('UNDO', {})} disabled={off || pb.busy || real.history.length === 0} testId="spider-solitaire-undo" />
          <Button compact variant="ghost" icon="bulb" label={text.hint} onClick={() => dispatch('HINT', {})} disabled={off || pb.busy || real.stuck} testId="spider-solitaire-hint" />
          <Button compact variant="primary" label={text.deal} onClick={deal} disabled={off || pb.busy || !canDeal} testId="spider-solitaire-deal" />
        </>
      }
      table={board}
    />
  );
}
