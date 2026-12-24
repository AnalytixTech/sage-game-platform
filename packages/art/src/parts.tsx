/**
 * The parts of the games that keep their own layout. A design lists its parts as functions that
 * draw; this turns them into what the web and React Native put on the screen.
 */
import React, { ComponentType, memo } from 'react';
import type { GameDesign, GamePart, PartOptions, ResolvedLook } from '@sagegames/react-headless';
import { Brush } from './brush';
import type { Design } from './design';
import { drawing, Drawing, litGround, Paint } from './svg';
import type { GameLookNames } from '@sagegames/react-headless';

/** Draws one part, `w` by `h`. `pad` is how far it may reach outside that. */
export type DrawPart = (p: Brush, w: number, h: number, o: PartOptions) => string;

export interface PartsDesign<G extends keyof GameLookNames> extends Design<G> {
  parts: Record<string, DrawPart>;
  /** Drawn over the lit ground: a square 1000 by 1000 that covers it. */
  pattern?: (p: Brush) => string;
}

/** How a platform shows a drawing. `behind` lies under what its parent holds, from the parent's top left corner. */
export type ArtView = ComponentType<{ d: Drawing; fill?: boolean; cover?: boolean; behind?: boolean }>;

const PAD = 14;
const drawn = new WeakMap<ResolvedLook, { made: Map<string, Drawing>; letters: number }>();

/** Each part is drawn once for a look, however many times it is on the board. */
export function drawPart(design: PartsDesign<keyof GameLookNames>, look: ResolvedLook, paint: Paint, { name, w, h, o }: Omit<GamePart, 'behind'>): Drawing {
  let kept = drawn.get(look);
  if (!kept) drawn.set(look, (kept = { made: new Map(), letters: 0 }));
  const { made } = kept;
  const key = `${name}|${w}|${h}|${JSON.stringify(o)}`;
  let d = made.get(key);
  if (!d) {
    const brush = new Brush(look, paint);
    const body = design.parts[name]?.(brush, w, h, o) ?? '';
    // A board drawn at every size while a window is dragged, or afresh after each move, would add up.
    if (made.size > 900 || kept.letters > 3e6) {
      made.clear();
      kept.letters = 0;
    }
    kept.letters += body.length;
    made.set(key, (d = drawing(w, h, body, brush.defs, PAD)));
  }
  return d;
}

/** A design with one platform's way of showing it. */
export function partsGame<G extends keyof GameLookNames>(design: PartsDesign<G>, Art: ArtView, paint: Paint): GameDesign {
  const { parts, pattern, ...rest } = design;
  const whole = design as unknown as PartsDesign<keyof GameLookNames>;
  const Part = memo(function Part({ look, behind, ...part }: GamePart & { look: ResolvedLook }) {
    return <Art d={drawPart(whole, look, paint, part)} behind={behind} />;
  });
  const Ground = memo(function Ground({ look }: { look: ResolvedLook }) {
    const brush = pattern && look.show.pattern !== false ? new Brush(look, paint) : null;
    const body = brush && pattern ? pattern(brush) : '';
    return (
      <>
        <Art d={litGround(look.colors.ground)} fill />
        {body ? <Art d={drawing(1000, 1000, body, brush?.defs)} cover /> : null}
      </>
    );
  });
  return { ...rest, partNames: Object.keys(parts), Part, Ground };
}
