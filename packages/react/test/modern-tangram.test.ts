import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { tangramRules as rules } from '@sagegames/game-tangram';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { TangramView } from '../src/games/tangram';
import { tangram } from '../src/plugins/tangram';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}, over = false) {
  let state = rules.init('render', rules.parseConfig(config));
  if (over) state = rules.reduce(state, rules.parseAction('GIVE_UP', {})!, 1000);
  const view = h(TangramView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('tangram web view', () => {
  it('renders the outline, the tray and seven pieces, with motion on and with reduced motion', () => {
    for (const reduce of [false, true])
      for (const level of ['easy', 'hard']) {
        const html = render(reduce, { level });
        expect(html).toContain('data-testid="tangram-outline"');
        for (let i = 0; i < 7; i++) expect(html).toContain(`data-testid="tangram-piece-${i}"`);
        expect(html).toContain('data-placed="no"');
        expect(html).toContain('Turn left');
        expect(html).toContain('Flip');
        expect(html).toContain('Hint');
        expect(html).not.toContain('data-testid="tangram-hints"');
      }
  });

  it('draws piece hints when the switch is on, and after giving up', () => {
    expect(render(false, { pieceHints: true })).toContain('data-testid="tangram-hints"');
    expect(render(false, {}, true)).toContain('data-testid="tangram-hints"');
  });

  it('has a drag plugin with a title and instructions', () => {
    expect(tangram.title).toBe('Tangram');
    expect(tangram.input).toBe('drag');
    expect(tangram.instructions.length).toBeGreaterThan(20);
  });
});
