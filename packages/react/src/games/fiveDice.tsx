import React, { useCallback, useMemo, useRef } from 'react';
import { FIVE_DICE_ROLLS, FIVE_DICE_TARGETS, FiveDiceCard, fiveDiceOptions, FiveDiceState, fiveDiceTotal, fiveDiceUpper, fiveDiceUpperBonus } from '@sagegames/game-five-dice';
import {
  alpha,
  findEvent,
  FIVE_DICE_ID,
  fiveDiceBoxName,
  fiveDiceEvents,
  fiveDiceFrames,
  fiveDiceStatus,
  fiveDiceText,
  fmt,
  gameAccent,
  GameViewProps,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Button, CountUp, FloatUp, Pop, row, stack, Stat, typeStyle, useMotion } from '../ui';
import { Die } from './dice';
import { useBoardRoom, useGameKeys } from './views';

const CARD_MAX = 520;

/** A tumble key per die that changes only when that die was rolled (held dice stay still). */
function useDiceKeys(state: Pick<FiveDiceState, 'rolls' | 'held'>): number[] {
  const keys = useRef([0, 0, 0, 0, 0]);
  const seen = useRef(state.rolls);
  if (state.rolls !== seen.current) {
    keys.current = keys.current.map((k, i) => (state.held[i] ? k : k + 1));
    seen.current = state.rolls;
  }
  return keys.current;
}

export function FiveDiceView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<FiveDiceState>) {
  const motion = useMotion();
  const pb = usePlayback(real, fiveDiceFrames, motion.reduced);
  const state = pb.state;
  const text = fiveDiceText(labels);
  const idle = !paused && !ended && !state.over && !pb.busy && state.turn === 0;
  const canRoll = idle && state.rollsLeft > 0;
  const canHold = idle && state.rollsLeft > 0 && state.rollsLeft < FIVE_DICE_ROLLS;
  const options = useMemo(() => new Map((idle ? fiveDiceOptions(state) : []).map((o) => [o.box, o.points])), [idle, state]);
  const { events, seq } = useGameEvents(state, fiveDiceEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(CARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(FIVE_DICE_ID);
  const accent = skin ? skin.color('tray') : gameAccent(theme, FIVE_DICE_ID);
  // The card is paper in the rich design, so its words are printed on it.
  const ink = skin ? { text: skin.color('print'), textMuted: skin.color('print', 'light') } : { text: c.text, textMuted: c.textMuted };
  const versus = state.cards.length > 1;
  const diceKeys = useDiceKeys(state);
  const lastCpu = state.log[state.log.length - 1]?.by === 1 ? state.log[state.log.length - 1].box : -1;

  const doRoll = useCallback(() => dispatch('ROLL', {}), [dispatch]);
  const doHold = useCallback((die: number) => dispatch('HOLD', { die }), [dispatch]);
  const doScore = useCallback((box: number) => dispatch('SCORE', { box }), [dispatch]);
  useGameKeys(
    (e) => {
      if ((e.key === 'r' || e.key === 'R') && canRoll) {
        doRoll();
        return true;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 5 && canHold) {
        doHold(n - 1);
        return true;
      }
      return false;
    },
    !paused && !ended
  );

  const status = fiveDiceStatus(state, labels, pb.busy);
  const scored = findEvent(events, 'scored');
  const mine = fiveDiceTotal(state.cards[0]);
  const rival = versus ? fiveDiceTotal(state.cards[1]) : FIVE_DICE_TARGETS[state.level];
  const wide = room.wide;
  const dieSize = Math.max(40, Math.min(skin && wide ? 52 : 60, Math.floor(((room.width || 320) - 4 * 10) / 5) - 8));

  const dice = (
    <div style={row(10, { justifyContent: 'center', flexWrap: skin ? 'nowrap' : 'wrap', ...(skin ? { position: 'relative', isolation: 'isolate', boxSizing: 'border-box', width: dieSize * 5 + 64, height: dieSize + 40, padding: '18px 12px', flex: 'none' } : null) })}>
      {skin?.behind('tray', dieSize * 5 + 64, dieSize + 40)}
      {state.dice.map((d, i) => (
        <Die
          key={i}
          skin={skin}
          value={d || null}
          size={dieSize}
          theme={theme}
          rollKey={diceKeys[i]}
          held={state.held[i] && d > 0}
          accent={skin ? skin.color('held') : state.turn === 0 ? accent : c.textMuted}
          onPress={canHold ? () => doHold(i) : undefined}
          disabled={!canHold}
          label={d ? `${fmt(labels, text.die, { n: i + 1, value: d })}${state.held[i] ? `, ${text.held}` : ''}` : fmt(labels, text.die, { n: i + 1, value: '–' })}
          testId={`five-dice-die-${i}`}
        />
      ))}
    </div>
  );
  const controls = (
    <div style={row(theme.spacing.md, { alignItems: 'center', justifyContent: 'center' })}>
      <Button label={`${text.roll} · ${fmt(labels, text.rollsLeft, { n: state.turn === 0 ? state.rollsLeft : FIVE_DICE_ROLLS })}`} onClick={doRoll} disabled={!canRoll} testId="five-dice-roll" />
    </div>
  );

  const cell: React.CSSProperties = { padding: '5px 8px', borderBottom: `1px solid ${alpha(ink.text, 0.1)}`, ...typeStyle(theme, theme.typography.body) };
  const num: React.CSSProperties = { ...cell, textAlign: 'center', width: 76, fontVariantNumeric: 'tabular-nums' };
  const total = (card: FiveDiceCard, what: 'upper' | 'bonus' | 'extra' | 'total') =>
    what === 'upper' ? `${fiveDiceUpper(card)}/63` : what === 'bonus' ? fiveDiceUpperBonus(card) : what === 'extra' ? card.extra : fiveDiceTotal(card);
  const boxRow = (box: number) => {
    const name = fiveDiceBoxName(box, labels);
    const value = state.cards[0].boxes[box];
    const offer = options.get(box);
    return (
      <tr key={box}>
        <th scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>
          {name}
        </th>
        <td style={num}>
          {value !== null ? (
            <span aria-label={fmt(labels, text.boxFilled, { box: name, n: value })} style={{ fontWeight: 700 }}>
              {value}
            </span>
          ) : offer !== undefined ? (
            <button
              type="button"
              data-testid={`five-dice-box-${box}`}
              aria-label={fmt(labels, text.boxButton, { box: name, n: offer })}
              onClick={() => doScore(box)}
              style={{
                width: '100%',
                padding: '2px 0',
                borderRadius: theme.radii.sm,
                border: `1px solid ${alpha(accent, offer > 0 ? 0.9 : 0.35)}`,
                background: offer > 0 ? alpha(accent, 0.16) : 'transparent',
                color: offer > 0 ? ink.text : ink.textMuted,
                cursor: 'pointer',
                font: 'inherit',
              }}
            >
              {offer}
            </button>
          ) : (
            <span aria-label={fmt(labels, text.boxOpen, { box: name })} style={{ color: ink.textMuted }}>
              ·
            </span>
          )}
        </td>
        {versus && (
          <td style={{ ...num, color: ink.textMuted, background: box === lastCpu ? alpha(accent, pb.busy ? 0.3 : 0.12) : undefined, transition: motion.reduced ? undefined : 'background 300ms' }}>
            {state.cards[1].boxes[box] ?? '·'}
          </td>
        )}
      </tr>
    );
  };
  const sumRow = (label: string, what: 'upper' | 'bonus' | 'extra' | 'total') => (
    <tr key={what}>
      <th scope="row" style={{ ...cell, textAlign: 'left', color: ink.textMuted, fontWeight: what === 'total' ? 700 : 400 }}>
        {label}
      </th>
      <td style={{ ...num, fontWeight: what === 'total' ? 700 : 400 }}>{total(state.cards[0], what)}</td>
      {versus && <td style={{ ...num, color: ink.textMuted, fontWeight: what === 'total' ? 700 : 400 }}>{total(state.cards[1], what)}</td>}
    </tr>
  );
  const card = (
    <div ref={room.board} data-testid="five-dice" role="group" aria-label={text.card} style={{ position: 'relative', width: '100%', maxWidth: CARD_MAX, background: skin ? `linear-gradient(${skin.color('paper', 'light')}, ${skin.color('paper')})` : c.surface, borderRadius: theme.radii.md, boxShadow: `0 2px 10px ${alpha('#000000', 0.14)}`, overflow: 'hidden' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', color: ink.text }}>
        <thead>
          <tr>
            <th style={{ ...cell, textAlign: 'left' }}>{text.card}</th>
            <th style={num}>{labels.you}</th>
            {versus && <th style={num}>{labels.computer}</th>}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3, 4, 5].map(boxRow)}
          {sumRow(text.topHalf, 'upper')}
          {sumRow(text.topBonus, 'bonus')}
          {[6, 7, 8, 9, 10, 11, 12].map(boxRow)}
          {state.fiveBonus && sumRow(text.extraBonus, 'extra')}
          {sumRow(text.total, 'total')}
        </tbody>
      </table>
      <FloatUp trigger={scored ? seq : null} text={scored ? `+${scored.points}` : ''} color={c.success} style={{ top: '40%', left: '45%' }} />
    </div>
  );
  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Pop trigger={scored ? seq : null}>
        <Stat label={text.total} value={<CountUp value={mine} />} align="center" icon="star" />
      </Pop>
      <Stat label={versus ? labels.computer : text.target} value={rival} align="center" />
      <Stat label={text.round} value={`${state.round}/13`} align="center" />
    </div>
  );
  const statusEl = status ? (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: state.turn === 0 && !pb.busy ? c.text : c.textMuted, textAlign: 'center', minHeight: 22 }}>
      {status}
    </div>
  ) : null;

  if (wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, maxWidth: 420, alignItems: 'center' })}>
          {stats}
          {dice}
          {controls}
          {statusEl}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted, textAlign: 'center' }}>{text.keysHint}</div>
        </div>
        <div style={{ flex: 1, maxWidth: CARD_MAX }}>{card}</div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {dice}
      {controls}
      {statusEl}
      {card}
    </div>
  );
}
