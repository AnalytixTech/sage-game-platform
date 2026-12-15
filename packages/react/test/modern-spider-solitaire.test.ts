import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { spiderSolitaireRules as rules } from '@sagegames/game-spider-solitaire';
import { allGames, arcadeTheme, defaultLabels, SageGameProvider } from '@sagegames/react';
import { SpiderSolitaireView } from '../src/games/spiderSolitaire';
import { spiderSolitaire } from '../src/plugins/spiderSolitaire';

function render(reduceMotion: boolean, config: Record<string, unknown> = {}, deal = false) {
  let state = rules.init('render', rules.parseConfig({ level: 'easy', ...config }));
  if (deal) state = rules.reduce(state, rules.parseAction('DEAL', {})!, 1000);
  const view = h(SpiderSolitaireView, { state, dispatch: () => undefined, elapsedMs: 5_000, paused: false, ended: false, theme: arcadeTheme, labels: defaultLabels });
  return renderToStaticMarkup(h(SageGameProvider, { games: allGames, reduceMotion } as never, view));
}

describe('spider solitaire web view', () => {
  it('renders the table with motion on and with reduced motion, before and after a deal', () => {
    for (const reduce of [false, true]) {
      for (const deal of [false, true]) {
        const html = render(reduce, {}, deal);
        expect(html).toContain('data-testid="spider-solitaire"');
        expect(html).toContain(deal ? 'Stock, 4 deals left' : 'Stock, 5 deals left');
        expect(html).toContain('Finished run 1, not yet');
        expect(html).toContain('Deal');
        expect(html).toContain('0:05');
        expect(html).toContain('Easy · One suit');
      }
    }
  });

  it('names four suits on hard and dealing any time', () => {
    expect(render(true, { level: 'hard', noEmptyDeal: false })).toContain('Hard · Four suits · Deal any time');
  });

  it('has a drag plugin with a title and instructions', () => {
    expect(spiderSolitaire.title).toBe('Spider Solitaire');
    expect(spiderSolitaire.input).toBe('drag');
    expect(spiderSolitaire.instructions.length).toBeGreaterThan(20);
  });
});
