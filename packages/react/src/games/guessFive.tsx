import React, { useState } from 'react';
import { GUESS_FIVE_GAME_ID, GUESS_FIVE_LENGTH, GUESS_FIVE_TRIES, guessFiveCheck, guessFiveLetterMarks, GuessFiveMark, GuessFiveProblem, GuessFiveState } from '@sagegames/game-guess-five';
import {
  fmt,
  gameAccent,
  GameViewProps,
  GUESS_FIVE_COLORS,
  GUESS_FIVE_SIGNS,
  guessFiveEvents,
  guessFiveFrames,
  guessFiveRowLabel,
  guessFiveStatus,
  guessFiveText,
  guessFiveTileLook,
  useGameEvents,
  usePlayback,
  useSkin,
} from '@sagegames/react-headless';
import { Confetti, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 520;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function GuessFiveView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<GuessFiveState>) {
  const motion = useMotion();
  // The newest guess's marks turn over one letter at a time.
  const pb = usePlayback(real, guessFiveFrames, motion.reduced);
  const state = pb.state;
  const text = guessFiveText(labels);
  const { events, seq } = useGameEvents(state, guessFiveEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(GUESS_FIVE_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, GUESS_FIVE_GAME_ID);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<{ problem: GuessFiveProblem; word: string } | null>(null);
  const [bad, setBad] = useState(0);
  const [seen, setSeen] = useState(real.guesses.length);
  if (seen !== real.guesses.length) {
    // A guess went in: start a new row.
    setSeen(real.guesses.length);
    setDraft('');
    setProblem(null);
  }

  const live = !paused && !ended && !state.over && !pb.busy;
  const keyMarks = guessFiveLetterMarks(state);
  const solved = events.some((e) => e.kind === 'solved');
  const status = guessFiveStatus(state, text, labels, problem);

  const type = (letter: string) => {
    if (!live || draft.length >= GUESS_FIVE_LENGTH) return;
    setDraft(draft + letter);
    setProblem(null);
  };
  const back = () => {
    if (!live) return;
    setDraft(draft.slice(0, -1));
    setProblem(null);
  };
  const enter = () => {
    if (!live) return;
    const why = guessFiveCheck(state, draft);
    if (why) {
      setProblem({ problem: why, word: draft });
      setBad((n) => n + 1);
      return;
    }
    dispatch('GUESS', { word: draft });
  };

  useGameKeys((e) => {
    if (!live) return false;
    if (e.key === 'Enter') {
      enter();
      return true;
    }
    if (e.key === 'Backspace') {
      back();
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
  const gap = 6;
  const frame = skin ? 14 : 0;
  const inkOf = (mark?: GuessFiveMark) => skin?.color(mark === 'elsewhere' ? 'nearPrint' : mark === 'absent' ? 'wrongPrint' : 'print');
  const tile = Math.max(36, Math.min(62, Math.floor((width - frame * 2 - gap * 4) / 5), room.height ? Math.floor((room.height - 190) / 6.6) : 62));
  const keySize = Math.max(26, Math.min(44, Math.floor((width - 9 * 5) / 10)));
  const align = room.wide ? 'left' : 'center';

  const rows = Array.from({ length: GUESS_FIVE_TRIES }, (_, r) => {
    const done = r < state.guesses.length;
    const current = r === state.guesses.length && !state.over;
    const word = done ? state.guesses[r] : current ? draft : '';
    const marks = done ? state.marks[r] ?? [] : [];
    const rowEl = (
      <div key={r} role="group" aria-label={guessFiveRowLabel(word, marks, r + 1, text, labels)} data-testid={`guess-five-row-${r}`} style={row(gap, { justifyContent: 'center' })}>
        {Array.from({ length: GUESS_FIVE_LENGTH }, (_, i) => {
          const ch = word[i] ?? '';
          const mark = marks[i];
          const look = guessFiveTileLook(mark, !!ch, theme, accent);
          const face = (
            <div
              aria-hidden
              style={{
                width: tile,
                height: tile,
                position: 'relative',
                borderRadius: theme.radii.sm,
                border: `2px ${look.dashed ? 'dashed' : 'solid'} ${look.border}`,
                background: look.background,
                color: look.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: Math.round(tile * 0.5),
                textTransform: 'uppercase',
                ...font(theme, 'bold'),
                ...(skin ? { ...bare, color: inkOf(mark) } : null),
              }}
            >
              {skin?.behind('flap', tile, tile, { mark: mark ?? '', now: current })}
              {paused ? '' : ch}
              {mark && GUESS_FIVE_SIGNS[mark] ? <span style={{ position: 'absolute', top: 2, right: 4, fontSize: Math.round(tile * 0.22), lineHeight: 1 }}>{GUESS_FIVE_SIGNS[mark]}</span> : null}
            </div>
          );
          return mark ? (
            <Pop key={i} trigger={`${r}-${i}-${mark}`} inline>
              {face}
            </Pop>
          ) : (
            <React.Fragment key={i}>{face}</React.Fragment>
          );
        })}
      </div>
    );
    return current ? (
      <Shake key={r} trigger={bad || null}>
        {rowEl}
      </Shake>
    ) : (
      rowEl
    );
  });

  const keyButton = (key: string, label: string, a11y: string, onClick: () => void, wideKey = false, mark?: GuessFiveMark) => {
    const look = mark ? guessFiveTileLook(mark, true, theme, accent) : { background: c.surfaceAlt, border: c.border, color: c.text, dashed: false };
    const keyW = wideKey ? Math.round(keySize * 1.6) : keySize;
    return (
      <button
        key={key}
        type="button"
        className="sg-press"
        data-testid={`guess-five-key-${key}`}
        aria-label={a11y}
        disabled={!live}
        onClick={onClick}
        style={{
          minWidth: keyW,
          height: Math.round(keySize * 1.2),
          padding: wideKey ? '0 6px' : 0,
          borderRadius: theme.radii.sm,
          border: `1px ${look.dashed ? 'dashed' : 'solid'} ${look.border}`,
          background: look.background,
          color: look.color,
          fontSize: Math.round(keySize * (wideKey ? 0.32 : 0.42)),
          textTransform: wideKey ? undefined : 'uppercase',
          opacity: live ? 1 : 0.6,
          cursor: live ? 'pointer' : 'default',
          ...font(theme, 'bold'),
          ...(skin ? { ...bare, width: keyW, padding: 0, color: inkOf(mark) } : null),
        }}
      >
        {skin?.behind('key', keyW, Math.round(keySize * 1.2), { mark: mark ?? '' })}
        {label}
      </button>
    );
  };

  const keyboard = (
    <div style={stack(6, { alignItems: 'center' })} role="group" aria-label={text.letters}>
      {KEY_ROWS.map((keys, k) => (
        <div key={keys} style={row(5, { justifyContent: 'center' })}>
          {k === 2 ? keyButton('enter', text.enter, text.enterA11y, enter, true) : null}
          {keys.split('').map((letter) => {
            const mark = keyMarks[letter];
            const a11y = mark ? fmt(labels, text.keyMarked, { letter: letter.toUpperCase(), mark: text[mark] }) : fmt(labels, text.keyA11y, { letter: letter.toUpperCase() });
            return keyButton(letter, letter, a11y, () => type(letter), false, mark);
          })}
          {k === 2 ? keyButton('back', '⌫', text.backA11y, back, true) : null}
        </div>
      ))}
    </div>
  );

  const legend = (
    <div style={row(theme.spacing.md, { justifyContent: align === 'left' ? 'flex-start' : 'center', flexWrap: 'wrap' })}>
      {(['place', 'elsewhere', 'absent'] as const).map((m) => {
        const look = guessFiveTileLook(m, true, theme, accent);
        return (
          <span key={m} style={{ ...row(6, { alignItems: 'center' }), ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>
            <span aria-hidden style={{ width: 16, height: 16, borderRadius: 4, background: skin ? skin.color(m === 'place' ? 'right' : m === 'elsewhere' ? 'near' : 'wrong') : look.background, border: skin ? 'none' : `2px ${look.dashed ? 'dashed' : 'solid'} ${look.border}`, color: inkOf(m) ?? '#ffffff', fontSize: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              {GUESS_FIVE_SIGNS[m]}
            </span>
            {text[`${m}Short` as const]}
          </span>
        );
      })}
    </div>
  );

  const stats = (
    <div style={room.wide ? stack(theme.spacing.md) : row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.guessesLeft} value={GUESS_FIVE_TRIES - state.guesses.length} align={align} icon="star" />
      <Stat label={labels.moves} value={state.guesses.length} align={align} />
    </div>
  );

  const statusEl = (
    <div aria-live="polite" data-testid="guess-five-status" style={{ ...typeStyle(theme, theme.typography.body), color: problem ? c.warning : state.outcome === 'win' ? c.success : c.textMuted, textAlign: 'center' }}>
      {status}
    </div>
  );

  const board = (
    <div ref={room.board} data-testid="guess-five" role="group" aria-label={text.board} style={stack(gap, { alignItems: 'center', position: 'relative', ...(skin ? { isolation: 'isolate', padding: frame, width: tile * 5 + gap * 4 + frame * 2, boxSizing: 'border-box' } : null) })}>
      {skin?.behind('board', tile * 5 + gap * 4 + frame * 2, tile * GUESS_FIVE_TRIES + gap * (GUESS_FIVE_TRIES - 1) + frame * 2)}
      <Confetti fire={solved ? seq : null} />
      {rows}
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'center', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {board}
          {statusEl}
          {keyboard}
        </div>
        <div style={stack(theme.spacing.md, { width: 200, flex: 'none' })}>
          {stats}
          {legend}
          <div style={{ ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{text.keysHint}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {board}
      {statusEl}
      {legend}
      {keyboard}
    </div>
  );
}
