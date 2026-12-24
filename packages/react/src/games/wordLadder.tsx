import React, { useState } from 'react';
import { WORD_LADDER_GAME_ID, wordLadderProblem, WordLadderState } from '@sagegames/game-word-ladder';
import {
  alpha,
  fmt,
  gameAccent,
  GameViewProps,
  SageTheme,
  useGameEvents,
  usePlayback,
  wordLadderChanged,
  wordLadderEvents,
  wordLadderFrames,
  wordLadderGap,
  wordLadderProblemText,
  wordLadderSpoken,
  wordLadderStatus,
  wordLadderText,
  wordLadderVisible,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 480;
const SIDE = 280;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

type TileTone = 'plain' | 'changed' | 'placed' | 'target' | 'draft' | 'empty';

function Tile({ ch, tone, size, theme, accent, pop }: { ch: string; tone: TileTone; size: number; theme: SageTheme; accent: string; pop?: unknown }) {
  const c = theme.colors;
  const skin = useSkin(WORD_LADDER_GAME_ID);
  const bg = tone === 'changed' ? alpha(accent, 0.35) : tone === 'target' ? alpha(accent, 0.18) : tone === 'empty' ? 'transparent' : c.surfaceAlt;
  const border = tone === 'empty' ? `2px dashed ${alpha(c.textMuted, 0.4)}` : tone === 'draft' ? `2px solid ${accent}` : tone === 'target' ? `2px solid ${accent}` : `1px solid ${c.border}`;
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: theme.radii.sm,
        background: bg,
        border,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.round(size * 0.5),
        color: c.text,
        textTransform: 'uppercase',
        boxShadow: tone === 'placed' ? `inset 0 -3px 0 ${c.success}` : undefined,
        ...font(theme, 'bold'),
        ...(skin ? { ...bare, color: skin.color('print') } : null),
      }}
    >
      {skin?.behind('tile', size, size, { tone })}
      {ch ? (
        <Pop trigger={pop ?? null} inline>
          <span>{ch}</span>
        </Pop>
      ) : null}
    </div>
  );
}

export function WordLadderView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<WordLadderState>) {
  const motion = useMotion();
  // Reaching the target lights the climb up rung by rung.
  const pb = usePlayback(real, wordLadderFrames, motion.reduced);
  const state = pb.state;
  const text = wordLadderText(labels);
  const { events, seq } = useGameEvents(state, wordLadderEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(WORD_LADDER_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, WORD_LADDER_GAME_ID);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<{ text: string; n: number } | null>(null);
  const active = !paused && !ended && !state.over && !pb.busy;
  const current = state.ladder[state.ladder.length - 1];
  const solved = events.some((e) => e.kind === 'solved');
  const bad = !!problem || events.some((e) => e.kind === 'badGuess');

  const submit = () => {
    if (!active || !draft) return;
    const word = draft.toLowerCase();
    const why = wordLadderProblem(state, word);
    if (why) {
      setProblem({ text: wordLadderProblemText(state, why, word, labels), n: (problem?.n ?? 0) + 1 });
      return;
    }
    dispatch('STEP', { word });
    setDraft('');
    setProblem(null);
  };
  const typeLetter = (letter: string) => {
    if (!active || draft.length >= 8) return;
    setDraft(draft + letter);
    setProblem(null);
  };
  const erase = () => {
    setDraft(draft.slice(0, -1));
    setProblem(null);
  };
  const help = (type: 'HINT' | 'UNDO') => {
    if (!active) return;
    dispatch(type, {});
    setDraft('');
    setProblem(null);
  };

  useGameKeys((e) => {
    if (/^[a-zA-Z]$/.test(e.key)) {
      typeLetter(e.key.toLowerCase());
      return true;
    }
    if (e.key === 'Backspace') {
      erase();
      return true;
    }
    if (e.key === 'Enter') {
      submit();
      return true;
    }
  }, active);

  const width = Math.min(room.width || 320, BOARD_MAX);
  const longest = Math.max(state.target.length, current.length, draft.length, ...state.ladder.map((w) => w.length));
  const tile = Math.max(26, Math.min(48, Math.floor((width - 40 - 6 * (longest - 1)) / longest)));
  const align = room.wide ? 'left' : 'center';
  const { rungs, hidden } = wordLadderVisible(state);

  const rowW = tile * longest + 6 * (longest - 1) + 36;
  const rungRow = (key: React.Key, children: React.ReactNode, label: string, testId?: string) => (
    <div key={key} role="listitem" aria-label={label} data-testid={testId} style={row(6, { justifyContent: 'center', padding: '4px 10px', position: 'relative', ...(skin ? { isolation: 'isolate', width: rowW, boxSizing: 'border-box' } : null) })}>
      {skin?.behind('rung', rowW, tile + 8, { ghost: String(key).startsWith('gap') })}
      {children}
    </div>
  );
  const lettersOf = (word: string, prev: string | null, popKey?: unknown) => {
    const changed = new Set(prev ? wordLadderChanged(prev, word) : []);
    return word.split('').map((ch, i) => (
      <Tile key={i} ch={ch} tone={changed.has(i) ? 'changed' : ch === state.target[i] && word.length === state.target.length ? 'placed' : 'plain'} size={tile} theme={theme} accent={accent} pop={changed.has(i) ? popKey : undefined} />
    ));
  };

  const draftSlots = Math.max(current.length, draft.length);
  const ladder = (
    <div ref={room.board} role="list" aria-label={wordLadderSpoken(state, labels)} data-testid="word-ladder" style={stack(2, { position: 'relative', alignSelf: 'center', padding: '6px 0' })}>
      <Confetti fire={solved ? seq : null} />
      {/* The ladder's rails. */}
      {skin ? (
        (['left', 'right'] as const).map((edge) => (
          <div key={edge} aria-hidden style={{ position: 'absolute', top: -8, bottom: -8, [edge]: 3, width: 14, overflow: 'hidden' }}>
            {skin.draw('rope', 14, 900)}
          </div>
        ))
      ) : (
        <>
          <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: 2, width: 4, borderRadius: 2, background: alpha(accent, 0.45) }} />
          <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, right: 2, width: 4, borderRadius: 2, background: alpha(accent, 0.45) }} />
        </>
      )}
      {rungs.map(([index, word], k) => (
        <React.Fragment key={index}>
          {k === 1 && hidden ? <div style={{ textAlign: 'center', ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>⋮ {fmt(labels, text.more, { n: hidden })}</div> : null}
          {rungRow(index, lettersOf(word, index ? state.ladder[index - 1] : null, `${index}-${word}`), fmt(labels, text.a11yRung, { n: index, word: word.toUpperCase() }), `word-ladder-rung-${index}`)}
        </React.Fragment>
      ))}
      {!state.over ? (
        <Shake trigger={problem ? problem.n : null}>
          {rungRow(
            'draft',
            Array.from({ length: draftSlots }, (_, i) => <Tile key={i} ch={draft[i] ?? ''} tone={i === draft.length ? 'draft' : draft[i] ? 'plain' : 'empty'} size={tile} theme={theme} accent={accent} />),
            fmt(labels, text.a11yDraft, { word: draft.toUpperCase() || '…' }),
            'word-ladder-draft'
          )}
        </Shake>
      ) : null}
      {Array.from({ length: wordLadderGap(state) }, (_, g) =>
        rungRow(`gap-${g}`, Array.from({ length: state.target.length }, (_, i) => <Tile key={i} ch="" tone="empty" size={tile} theme={theme} accent={accent} />), '')
      )}
      {!state.over
        ? rungRow(
            'target',
            state.target.split('').map((ch, i) => <Tile key={i} ch={ch} tone="target" size={tile} theme={theme} accent={accent} />),
            fmt(labels, text.a11yTarget, { word: state.target.toUpperCase() }),
            'word-ladder-target'
          )
        : null}
    </div>
  );

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.steps} value={state.ladder.length - 1} align={align} />
      <Stat label={text.par} value={state.par} align={align} icon="star" />
      <Stat label={text.hints} value={state.hints} align={align} icon="bulb" />
    </div>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }}>
      {problem ? problem.text : wordLadderStatus(state, labels)}
    </div>
  );

  const keyWidth = room.wide ? SIDE : width;
  const key = Math.max(24, Math.min(42, Math.floor((keyWidth - 9 * 4) / 10)));
  const keyStyle = (w: number): React.CSSProperties => ({
    width: w,
    height: Math.round(key * 1.2),
    padding: 0,
    borderRadius: theme.radii.sm,
    border: `1px solid ${c.border}`,
    background: c.surfaceAlt,
    color: c.text,
    fontSize: Math.round(key * 0.42),
    textTransform: 'uppercase',
    opacity: active ? 1 : 0.6,
    cursor: active ? 'pointer' : 'default',
    ...font(theme, 'bold'),
    ...(skin ? bare : null),
  });
  const keyboard = (
    <div style={stack(5, { alignItems: 'center' })} role="group" aria-label={text.keys}>
      {KEY_ROWS.map((keys, r) => (
        <div key={keys} style={row(4, { justifyContent: 'center' })}>
          {r === KEY_ROWS.length - 1 ? (
            <button type="button" className="sg-press" aria-label={text.go} data-testid="word-ladder-go" disabled={!active || !draft} onClick={submit} style={{ ...keyStyle(Math.round(key * 1.5)), ...(skin ? null : { background: accent }), color: c.onPrimary, fontSize: Math.round(key * 0.32) }}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2), { go: true })}
              {text.go}
            </button>
          ) : null}
          {keys.split('').map((letter) => (
            <button
              key={letter}
              type="button"
              className="sg-press"
              data-testid={`word-ladder-key-${letter}`}
              aria-label={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              disabled={!active}
              onClick={() => typeLetter(letter)}
              style={keyStyle(key)}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              {letter}
            </button>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <button type="button" className="sg-press" aria-label={text.erase} disabled={!active} onClick={erase} style={keyStyle(Math.round(key * 1.5))}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              ⌫
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );

  const buttons = (
    <div style={row(theme.spacing.sm, { justifyContent: 'center', width: '100%' })}>
      <Button compact variant="ghost" icon="back" label={text.undo} testId="word-ladder-undo" disabled={!active || state.ladder.length < 2} onClick={() => help('UNDO')} style={{ flex: 1 }} />
      <Button compact variant="ghost" icon="bulb" label={text.hint} testId="word-ladder-hint" disabled={!active} onClick={() => help('HINT')} style={{ flex: 1 }} />
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.md, { flex: 1, alignItems: 'center' })}>
          {ladder}
          {statusEl}
        </div>
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none' })}>
          {stats}
          {buttons}
          {state.over ? null : keyboard}
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.md, { alignItems: 'center', width: '100%' })}>
      {stats}
      {ladder}
      {statusEl}
      {state.over ? null : keyboard}
      <div style={{ width: '100%', maxWidth: BOARD_MAX }}>{buttons}</div>
    </div>
  );
}
