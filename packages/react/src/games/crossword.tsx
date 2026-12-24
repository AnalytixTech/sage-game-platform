import React from 'react';
import { CROSSWORD_GAME_ID, CrosswordScope, CrosswordState } from '@sagegames/game-crossword';
import {
  alpha,
  crosswordCellName,
  crosswordClueLine,
  crosswordEvents,
  crosswordFrames,
  crosswordLeft,
  crosswordStatus,
  crosswordText,
  fmt,
  gameAccent,
  GameViewProps,
  SageTheme,
  useCrosswordCursor,
  useGameEvents,
  usePlayback,
  gameOutcome,
  useSkin,
} from '@sagegames/react-headless';
import { Button, Confetti, font, IconButton, Pop, row, Shake, stack, Stat, typeStyle, useMotion } from '../ui';
import { BOARD_MIN, useBoardRoom, useGameKeys } from './views';
import { bare } from '../skin';

const BOARD_MAX = 560;
const SIDE = 280;
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const SCOPES: CrosswordScope[] = ['square', 'word', 'grid'];

/** Colours of the squares: black squares stand out in both light and dark themes. */
export function crosswordColors(theme: SageTheme) {
  const c = theme.colors;
  return { black: theme.mode === 'dark' ? c.background : c.text, white: theme.mode === 'dark' ? c.surfaceRaised : c.surface };
}

/** The on-screen letters, for touch screens (a keyboard works too). */
function LetterKeys({ onLetter, onBack, disabled, width, theme, labels }: { onLetter: (l: string) => void; onBack: () => void; disabled: boolean; width: number; theme: SageTheme; labels: GameViewProps['labels'] }) {
  const c = theme.colors;
  const text = crosswordText(labels);
  const skin = useSkin(CROSSWORD_GAME_ID);
  const key = Math.max(24, Math.min(42, Math.floor((width - 9 * 4) / 10)));
  const style = (w: number): React.CSSProperties => ({
    width: w,
    height: Math.round(key * 1.2),
    padding: 0,
    borderRadius: theme.radii.sm,
    border: `1px solid ${c.border}`,
    background: c.surfaceAlt,
    color: c.text,
    fontSize: Math.round(key * 0.42),
    textTransform: 'uppercase',
    opacity: disabled ? 0.6 : 1,
    cursor: disabled ? 'default' : 'pointer',
    ...font(theme, 'bold'),
    ...(skin ? bare : null),
  });
  return (
    <div style={stack(5, { alignItems: 'center' })} role="group" aria-label={text.keys}>
      {KEY_ROWS.map((keys, r) => (
        <div key={keys} style={row(4, { justifyContent: 'center' })}>
          {keys.split('').map((letter) => (
            <button
              key={letter}
              type="button"
              className="sg-press"
              data-testid={`crossword-key-${letter}`}
              aria-label={fmt(labels, text.a11yLetter, { letter: letter.toUpperCase() })}
              disabled={disabled}
              onClick={() => onLetter(letter)}
              style={style(key)}
            >
              {skin?.behind('key', key, Math.round(key * 1.2))}
              {letter}
            </button>
          ))}
          {r === KEY_ROWS.length - 1 ? (
            <button type="button" className="sg-press" aria-label={text.erase} disabled={disabled} onClick={onBack} style={style(Math.round(key * 1.5))}>
              {skin?.behind('key', Math.round(key * 1.5), Math.round(key * 1.2))}
              ⌫
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function CrosswordView({ state: real, dispatch, theme, labels, paused, ended }: GameViewProps<CrosswordState>) {
  const motion = useMotion();
  // A revealed word or grid fills in one square at a time.
  const pb = usePlayback(real, crosswordFrames, motion.reduced);
  const state = pb.state;
  const text = crosswordText(labels);
  const { events, seq } = useGameEvents(state, crosswordEvents, 'move');
  const room = useBoardRoom<HTMLDivElement, HTMLDivElement>(BOARD_MAX, true);
  const c = theme.colors;
  const skin = useSkin(CROSSWORD_GAME_ID);
  const accent = skin ? theme.colors.primary : gameAccent(theme, CROSSWORD_GAME_ID);
  const shades = crosswordColors(theme);
  const active = !paused && !ended && !state.over && !pb.busy;
  const cursor = useCrosswordCursor(state, dispatch, active);
  const n = state.size;

  const shaken = new Set<number>();
  const popped = new Set<number>();
  const swept = new Set<number>();
  for (const e of events) {
    if (e.kind === 'mistake') shaken.add(e.cell);
    if (e.kind === 'placed' || e.kind === 'hint') popped.add(e.cell);
    if (e.kind === 'cleared') e.cells.forEach((cell) => swept.add(cell));
  }
  const bad = events.some((e) => e.kind === 'badGuess' || e.kind === 'mistake');
  const solved = events.some((e) => e.kind === 'solved');

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      cursor.move(...arrows[e.key]);
      return true;
    }
    if (/^[a-zA-Z]$/.test(e.key)) {
      cursor.type(e.key.toLowerCase());
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      cursor.back();
      return true;
    }
    if (e.key === ' ') {
      cursor.toggle();
      return true;
    }
    if (e.key === 'Tab' || e.key === 'Enter') {
      cursor.jump(e.shiftKey ? -1 : 1);
      return true;
    }
  }, !paused && !ended);

  // As wide as there is room for, but short enough to leave the clue and the letters in view.
  const boardSide = room.width ? Math.min(room.width, Math.max(room.wide ? BOARD_MIN : 300, room.height)) : 320;
  const cellPx = (boardSide - 4) / n;
  const align = room.wide ? 'left' : 'center';

  const stats = (
    <div style={row(0, { justifyContent: 'space-around', alignSelf: 'stretch' })}>
      <Stat label={text.squaresLeft} value={crosswordLeft(state)} align={align} />
      <Shake trigger={bad ? seq : null}>
        <Stat label={text.checks} value={state.checks} align={align} icon="check" />
      </Shake>
      <Stat label={text.revealedStat} value={state.revealedCount} align={align} icon="bulb" />
    </div>
  );

  const blocks = skin ? state.black.flatMap((b, i) => (b ? [i] : [])).join(' ') : '';
  const clueBar = (
    <div
      style={row(theme.spacing.xs, {
        alignItems: 'center',
        width: '100%',
        maxWidth: boardSide || BOARD_MAX,
        padding: '6px 4px',
        borderRadius: theme.radii.md,
        background: alpha(accent, 0.16),
        border: `1px solid ${alpha(accent, 0.4)}`,
      })}
    >
      <IconButton icon="back" label={text.prevClue} onClick={() => cursor.jump(-1)} />
      <button
        type="button"
        onClick={cursor.toggle}
        aria-live="polite"
        data-testid="crossword-clue"
        style={{ flex: 1, minHeight: 40, background: 'none', border: 'none', color: c.text, textAlign: 'left', cursor: 'pointer', ...typeStyle(theme, theme.typography.body), ...font(theme, 'medium') }}
      >
        {crosswordClueLine(state, cursor.clue, labels)}
      </button>
      <span style={{ transform: 'scaleX(-1)', display: 'inline-flex' }}>
        <IconButton icon="back" label={text.nextClue} onClick={() => cursor.jump(1)} />
      </span>
    </div>
  );

  const grid = (
    <div ref={room.board} style={{ width: boardSide, maxWidth: '100%', flex: 'none', padding: 2, borderRadius: theme.radii.md, background: skin ? 'none' : shades.black, position: 'relative', isolation: 'isolate' }}>
      {skin?.behind('grid', boardSide, boardSide, { n, blocks })}
      <Confetti fire={solved && gameOutcome(CROSSWORD_GAME_ID, state) === 'win' ? seq : null} />
      <div role="grid" aria-label={fmt(labels, text.a11yGrid, { size: n })} data-testid="crossword" style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, gap: 1, background: skin ? 'none' : shades.black }}>
        {Array.from({ length: n * n }, (_, i) => {
          if (state.black[i]) return <div key={i} role="gridcell" aria-label={crosswordCellName(state, i, labels)} style={{ aspectRatio: '1', background: skin ? 'none' : shades.black }} />;
          const selected = i === cursor.cell;
          const inWord = cursor.word.has(i);
          const wrong = state.wrong[i] && !!state.entries[i];
          const bg = skin ? (selected ? skin.color('chosen') : inWord ? skin.color('word') : 'transparent') : selected ? c.cellSelected : inWord ? alpha(accent, 0.22) : shades.white;
          return (
            <Shake key={i} trigger={shaken.has(i) ? seq : null} style={{ position: 'relative' }}>
              <div
                role="gridcell"
                data-testid={`crossword-cell-${i}`}
                aria-selected={selected}
                aria-label={crosswordCellName(state, i, labels)}
                onClick={() => cursor.select(i)}
                style={{
                  position: 'relative',
                  aspectRatio: '1',
                  background: bg,
                  boxShadow: selected ? `inset 0 0 0 2px ${accent}` : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  userSelect: 'none',
                  transition: motion.reduced ? undefined : 'background-color 160ms',
                }}
              >
                {swept.has(i) && !motion.reduced ? (
                  <span key={seq} aria-hidden style={{ position: 'absolute', inset: 0, background: alpha(c.success, 0.5), opacity: 0, animation: 'sg-flash 640ms ease-out both', pointerEvents: 'none' }} />
                ) : null}
                {state.numbers[i] ? (
                  <span aria-hidden style={{ position: 'absolute', top: 1, left: 3, fontSize: Math.max(8, Math.round(cellPx * 0.24)), color: skin ? skin.color('number') : c.textMuted, lineHeight: 1, ...font(theme, 'medium') }}>
                    {state.numbers[i]}
                  </span>
                ) : null}
                {state.revealed[i] ? <span aria-hidden style={{ position: 'absolute', top: 0, right: 0, width: 0, height: 0, borderTop: `${Math.round(cellPx * 0.2)}px solid ${c.warning}`, borderLeft: `${Math.round(cellPx * 0.2)}px solid transparent` }} /> : null}
                {state.entries[i] && !paused ? (
                  <Pop trigger={popped.has(i) ? seq : null} inline>
                    <span aria-hidden style={{ fontSize: Math.max(12, Math.round(cellPx * 0.56)), color: wrong ? c.danger : state.revealed[i] ? c.textMuted : skin ? skin.color('pen') : c.text, textTransform: 'uppercase', ...font(theme, 'bold') }}>
                      {state.entries[i]}
                    </span>
                  </Pop>
                ) : null}
                {wrong ? <span aria-hidden style={{ position: 'absolute', left: '12%', right: '12%', top: '50%', height: 2, background: c.danger, transform: 'rotate(-35deg)', pointerEvents: 'none' }} /> : null}
              </div>
            </Shake>
          );
        })}
      </div>
    </div>
  );

  const helpRow = (type: 'CHECK' | 'REVEAL', title: string) => (
    <div style={row(theme.spacing.xs, { alignItems: 'center', width: '100%' })}>
      <span style={{ width: 64, ...typeStyle(theme, theme.typography.caption), color: c.textMuted }}>{title}</span>
      {SCOPES.map((scope) => (
        <Button
          key={scope}
          compact
          variant="ghost"
          label={text[scope]}
          ariaLabel={fmt(labels, text.a11yScope, { action: title, scope: text[scope].toLowerCase() })}
          testId={`crossword-${type.toLowerCase()}-${scope}`}
          disabled={!active}
          onClick={() => cursor.help(type, scope)}
          style={{ flex: 1 }}
        />
      ))}
    </div>
  );

  const statusEl = (
    <div aria-live="polite" style={{ ...typeStyle(theme, theme.typography.body), color: bad ? c.danger : state.over ? c.success : c.textMuted, textAlign: 'center' }}>
      {crosswordStatus(state, labels)}
    </div>
  );

  const clueList = (dir: 'across' | 'down') => (
    <div style={stack(2, { flex: 1, minWidth: 0 })}>
      <div style={{ ...typeStyle(theme, theme.typography.caption), color: accent, textTransform: 'uppercase', ...font(theme, 'bold') }}>{dir === 'across' ? text.across : text.down}</div>
      {state.clues.map((clue, index) =>
        clue.dir === dir ? (
          <button
            key={index}
            type="button"
            onClick={() => cursor.pickClue(index)}
            style={{
              display: 'flex',
              gap: 6,
              textAlign: 'left',
              padding: '3px 6px',
              borderRadius: theme.radii.sm,
              border: 'none',
              background: index === cursor.clue ? alpha(accent, 0.2) : 'transparent',
              color: clue.cells.every((cell) => state.entries[cell]) ? c.textMuted : c.text,
              cursor: 'pointer',
              ...typeStyle(theme, theme.typography.caption),
            }}
          >
            <span style={{ minWidth: 16, ...font(theme, 'bold') }}>{clue.number}</span>
            <span>{clue.clue}</span>
          </button>
        ) : null
      )}
    </div>
  );
  const clues = <div style={row(theme.spacing.sm, { width: '100%', alignItems: 'flex-start' })}>{clueList('across')}{clueList('down')}</div>;

  const help = (
    <div style={stack(theme.spacing.xs, { width: '100%' })}>
      {helpRow('CHECK', text.check)}
      {helpRow('REVEAL', text.reveal)}
    </div>
  );

  if (room.wide) {
    return (
      <div ref={room.area} style={row(theme.spacing.lg, { alignItems: 'flex-start', justifyContent: 'center', width: '100%' })}>
        <div style={stack(theme.spacing.sm, { alignItems: 'center', flex: 'none' })}>
          {clueBar}
          {grid}
          {statusEl}
        </div>
        <div style={stack(theme.spacing.md, { width: SIDE, flex: 'none' })}>
          {stats}
          {help}
          <LetterKeys onLetter={cursor.type} onBack={cursor.back} disabled={!active} width={SIDE} theme={theme} labels={labels} />
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>{clues}</div>
        </div>
      </div>
    );
  }
  return (
    <div ref={room.area} style={stack(theme.spacing.sm, { alignItems: 'center', width: '100%' })}>
      {stats}
      {clueBar}
      {grid}
      {statusEl}
      <LetterKeys onLetter={cursor.type} onBack={cursor.back} disabled={!active} width={Math.min(room.width || 360, BOARD_MAX)} theme={theme} labels={labels} />
      <div style={{ width: '100%', maxWidth: BOARD_MAX }}>{help}</div>
      <div style={{ width: '100%', maxWidth: BOARD_MAX }}>{clues}</div>
    </div>
  );
}
