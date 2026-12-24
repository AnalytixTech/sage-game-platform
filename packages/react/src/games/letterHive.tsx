import React, { useState } from 'react';
import { LETTER_HIVE_GAME_ID, LETTER_HIVE_LEVELS, LETTER_HIVE_RANKS, letterHiveRank, letterHiveRankPoints, LetterHiveState } from '@sagegames/game-letter-hive';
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
  SageTheme,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, FloatUp, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';

const BOARD_MAX = 420;
const HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';

/** The rank track: a dot for each rank, filled up to the one reached, with the goal ringed. */
function RankTrack({ state, theme, accent, text, labels }: { state: LetterHiveState; theme: SageTheme; accent: string; text: ReturnType<typeof letterHiveText>; labels: GameViewProps['labels'] }) {
  const c = theme.colors;
  const now = letterHiveRank(state.points, state.total);
  const reached = LETTER_HIVE_RANKS.findIndex((r) => r.id === now);
  const goal = LETTER_HIVE_LEVELS[state.level].goal;
  return (
    <div role="img" aria-label={`${text.rank}: ${letterHiveRankName(now, text)}, ${fmt(labels, text.goal, { rank: letterHiveRankName(goal, text) })}`} style={row(0, { alignItems: 'center', width: '100%' })}>
      {LETTER_HIVE_RANKS.map((r, i) => (
        <React.Fragment key={r.id}>
          {i > 0 ? <div style={{ flex: 1, height: 3, background: i <= reached ? accent : c.border }} /> : null}
          <div
            title={`${letterHiveRankName(r.id, text)}: ${letterHiveRankPoints(r.id, state.total)}`}
            style={{
              width: r.id === goal ? 16 : 12,
              height: r.id === goal ? 16 : 12,
              borderRadius: 999,
              background: i <= reached ? accent : c.surface,
              border: `2px solid ${r.id === goal ? c.warning : i <= reached ? accent : c.border}`,
              flex: 'none',
            }}
          />
        </React.Fragment>
      ))}
    </div>
  );
}

export function LetterHiveView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<LetterHiveState>) {
  const motion = useMotion();
  // At the end the missed words appear a few at a time.
  const pb = usePlayback(real, letterHiveFrames, motion.reduced);
  const state = pb.state;
  const text = letterHiveText(labels);
  const { events, seq } = useGameEvents(real, letterHiveEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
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
  const goal = events.some((e) => e.kind === 'solved');
  const rank = letterHiveRank(state.points, state.total);
  const next = letterHiveNextRank(state);
  const status = letterHiveStatus(state, text, labels);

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

  useGameKeys((e) => {
    if (!live) return false;
    if (e.key === 'Enter') {
      submit();
      return true;
    }
    if (e.key === 'Backspace') {
      back();
      return true;
    }
    if (e.key === ' ') {
      shuffle();
      return true;
    }
    const key = e.key.toLowerCase();
    if (/^[a-z]$/.test(key)) {
      type(key);
      return true;
    }
    return false;
  }, !paused && !ended);

  const width = Math.min(room.width || 320, BOARD_MAX);
  const cell = Math.max(56, Math.min(96, Math.floor(width / 3.3), room.height ? Math.floor((room.height - 40) / 3.6) : 96));
  const hexH = cell * 1.1547;
  const boxW = cell * 3 + 8;
  const boxH = hexH + cell * Math.sqrt(3) + 8;
  const align = room.wide ? 'left' : 'center';
  const cellLetters = [state.centre, ...order.map((i) => state.outer[i])];

  const hive = (
    <div role="group" aria-label={text.hive} data-testid="letter-hive" style={{ position: 'relative', width: boxW, height: boxH, flex: 'none' }}>
      {LETTER_HIVE_CELLS.map((p, i) => {
        const letter = cellLetters[i] ?? '';
        const centre = i === 0;
        const gap = 1.06;
        const cellEl = (
          <button
            key={i}
            type="button"
            className="sg-press"
            data-testid={`letter-hive-cell-${i}`}
            aria-label={fmt(labels, centre ? text.centreA11y : text.letterA11y, { letter: letter.toUpperCase() })}
            disabled={!live}
            onClick={() => type(letter)}
            style={{
              position: 'absolute',
              left: skin ? 0 : boxW / 2 + p.x * cell * gap - cell / 2,
              top: skin ? 0 : boxH / 2 + p.y * cell * gap - hexH / 2,
              width: cell,
              height: hexH,
              clipPath: HEX,
              border: 'none',
              padding: 0,
              background: skin ? 'none' : centre ? accent : alpha(accent, 0.2),
              color: skin ? skin.color(centre ? 'honeyPrint' : 'print') : centre ? '#ffffff' : c.text,
              fontSize: Math.round(cell * 0.42),
              textTransform: 'uppercase',
              cursor: live ? 'pointer' : 'default',
              ...font(theme, 'bold'),
            }}
          >
            {paused ? '' : letter}
          </button>
        );
        if (!skin) return cellEl;
        return (
          <div key={i} style={{ position: 'absolute', left: boxW / 2 + p.x * cell * gap - cell / 2, top: boxH / 2 + p.y * cell * gap - hexH / 2, width: cell, height: hexH, isolation: 'isolate' }}>
            {skin.behind('cell', cell, hexH, { middle: centre })}
            {cellEl}
          </div>
        );
      })}
      <FloatUp trigger={scored ? seq : null} text={scored && scored.kind === 'scored' ? `+${scored.points}` : ''} color={c.success} style={{ top: '10%', left: '45%' }} />
    </div>
  );

  const typed = (
    <Shake trigger={bad ? seq : null}>
      <div
        aria-live="polite"
        aria-label={draft ? fmt(labels, text.typed, { word: draft.toUpperCase() }) : text.typedEmpty}
        data-testid="letter-hive-typed"
        style={{ minHeight: 40, fontSize: 28, letterSpacing: 2, textTransform: 'uppercase', textAlign: 'center', borderBottom: `2px solid ${c.border}`, minWidth: 180, ...font(theme, 'bold') }}
      >
        {draft.split('').map((ch, i) => (
          <span key={i} style={{ color: ch === state.centre ? accent : letters.has(ch) ? c.text : c.textMuted }}>
            {ch}
          </span>
        ))}
      </div>
    </Shake>
  );

  const buttons = state.over ? null : (
    <div style={row(theme.spacing.sm, { flexWrap: 'wrap', justifyContent: 'center' })}>
      <Button compact variant="secondary" label={text.delete} disabled={!live || !draft} onClick={back} />
      <Button compact variant="secondary" label={text.shuffle} disabled={!live} onClick={shuffle} />
      <Button compact label={text.enter} disabled={!live || !draft} onClick={submit} testId="letter-hive-enter" />
      <Button compact variant="ghost" label={text.finish} disabled={!live} onClick={() => dispatch('FINISH', {})} />
    </div>
  );

  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.rank} value={letterHiveRankName(rank, text)} align={align} icon="star" />
      <Stat label={text.points} value={state.points} align={align} />
      <Stat label={text.words} value={`${state.found.length}/${state.answerCount}`} align={align} />
    </div>
  );

  const track = (
    <div style={stack(4, { width: '100%', maxWidth: BOARD_MAX })}>
      <RankTrack state={state} theme={theme} accent={accent} text={text} labels={labels} />
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: align }}>
        {fmt(labels, text.goal, { rank: letterHiveRankName(LETTER_HIVE_LEVELS[state.level].goal, text) })}
        {next && !state.over ? ` · ${fmt(labels, text.nextRank, { n: next.need, rank: letterHiveRankName(next.rank, text) })}` : ''}
      </div>
    </div>
  );

  const wordList = (title: string, words: readonly string[], tone: string, testId: string) => (
    <div style={stack(4, { width: '100%', maxWidth: BOARD_MAX })} data-testid={testId}>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{title}</div>
      <div style={{ ...row(6, { flexWrap: 'wrap' }), maxHeight: 140, overflowY: 'auto' }}>
        {words.length ? (
          words.map((w) => (
            <span key={w} style={{ padding: '2px 8px', borderRadius: 999, background: alpha(tone, 0.14), color: c.text, textTransform: 'uppercase', fontSize: 13, ...font(theme, 'medium') }}>
              {w}
            </span>
          ))
        ) : (
          <span style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.noneYet}</span>
        )}
      </div>
    </div>
  );
  const missed = state.over ? state.answers.filter((w) => !state.found.includes(w)) : [];

  const statusEl = (
    <div aria-live="polite" data-testid="letter-hive-status" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.warning : state.outcome === 'win' ? c.success : c.textMuted, textAlign: 'center' }}>
      {status}
    </div>
  );

  const play = (
    <div ref={room.board} style={stack(theme.spacing.md, { alignItems: 'center', position: 'relative' })}>
      <Confetti fire={goal ? seq : null} />
      {state.over ? null : typed}
      <Pop trigger={state.over ? 'over' : null}>{hive}</Pop>
      {buttons}
    </div>
  );

  const lists = (
    <>
      {wordList(text.foundList, state.found, accent, 'letter-hive-found')}
      {state.over && missed.length ? wordList(text.missedList, missed, c.warning, 'letter-hive-missed') : null}
    </>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {statusEl}
          {play}
        </div>
        <div style={stack(theme.spacing.md, { width: 260, flex: 'none' })}>
          {stats}
          {track}
          {lists}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {track}
      {statusEl}
      {play}
      {lists}
    </div>
  );
}
