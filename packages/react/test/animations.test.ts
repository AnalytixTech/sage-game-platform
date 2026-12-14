import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, AnimationToggle, animationsPrefKey, loadAnimationsChoice, motionReduced, SageGameProvider, saveAnimationsChoice } from '@sagegames/react';

describe('animations switch', () => {
  it('lets the host override, then the player, then the device', () => {
    expect(motionReduced({ reduceMotion: false, animations: false, osReduced: true, scale: 1 })).toBe(false);
    expect(motionReduced({ animations: true, osReduced: true, scale: 1 })).toBe(false);
    expect(motionReduced({ animations: false, osReduced: false, scale: 1 })).toBe(true);
    expect(motionReduced({ animations: null, osReduced: true, scale: 1 })).toBe(true);
    expect(motionReduced({ animations: null, osReduced: false, scale: 1 })).toBe(false);
    expect(motionReduced({ animations: true, osReduced: false, scale: 0 })).toBe(true);
  });

  it('remembers each player’s choice separately', async () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    expect(await loadAnimationsChoice(store, 'ada')).toBeNull();
    await saveAnimationsChoice(store, 'ada', false);
    await saveAnimationsChoice(store, 'bola', true);
    expect(await loadAnimationsChoice(store, 'ada')).toBe(false);
    expect(await loadAnimationsChoice(store, 'bola')).toBe(true);
    expect(await loadAnimationsChoice(store)).toBeNull();
    await saveAnimationsChoice(store, 'ada', null);
    expect(data.has(animationsPrefKey('ada'))).toBe(false);
  });

  it('shows the switch on, or off when the host turns motion off', () => {
    const render = (props: Record<string, unknown>) => renderToStaticMarkup(h(SageGameProvider, { games: allGames, ...props } as never, h(AnimationToggle)));
    expect(render({})).toContain('aria-checked="true"');
    const off = render({ reduceMotion: true });
    expect(off).toContain('aria-checked="false"');
    expect(off).toContain('>Off<');
  });
});
