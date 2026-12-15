import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, arcadeTheme, defaultLabels, lightTheme, SageGameProvider } from '@sagegames/react';
import { fleetHuntRules as rules, FleetHuntState } from '@sagegames/game-fleet-hunt';
import { FleetHuntView } from '../src/games/fleetHunt';

const render = (state: FleetHuntState, reduceMotion: boolean) =>
  renderToStaticMarkup(
    h(
      SageGameProvider,
      { games: allGames, reduceMotion } as never,
      h(FleetHuntView, { state, dispatch: () => undefined, elapsedMs: 0, paused: false, ended: false, theme: reduceMotion ? lightTheme : arcadeTheme, labels: defaultLabels } as never)
    )
  );

describe('Fleet Hunt view', () => {
  it('draws the setup sea and the ship picker, with motion on and off', () => {
    const s = rules.reduce(rules.init('view', rules.parseConfig({})), { type: 'PLACE', payload: { ship: 0, cell: 0, down: false } }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="fleet-own-sea"');
      expect(html).toContain('aria-label="A1, your Galleon"');
      expect(html).toContain('Start battle');
      expect((html.match(/data-testid="fleet-cell-/g) ?? []).length).toBe(100);
    }
  });

  it('draws both seas in battle without showing the enemy fleet', () => {
    let s = rules.init('battle', rules.parseConfig({ salvo: true }));
    s = rules.reduce(s, { type: 'AUTO', payload: {} }, 0);
    s = rules.reduce(s, { type: 'START', payload: {} }, 0);
    for (const reduce of [false, true]) {
      const html = render(s, reduce);
      expect(html).toContain('data-testid="fleet-enemy-sea"');
      expect(html).toContain('data-testid="fleet-own-sea"');
      expect(html).toContain('Enemy ships');
      expect((html.match(/data-testid="fleet-cell-/g) ?? []).length).toBe(200);
      const enemy = html.slice(html.indexOf('fleet-enemy-sea'), html.indexOf('fleet-own-sea'));
      expect(enemy).not.toContain('your ');
    }
  });
});
