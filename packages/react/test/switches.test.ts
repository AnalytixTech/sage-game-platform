import { describe, expect, it } from 'vitest';
import { allGames, changedRules, chosenOptions, defaultLabels, guideFor, introChoices, isSwitchOption, optionName } from '@sagegames/react';
import { isRuleSwitch, readBool, ruleSwitch } from '@sagegames/engine';

const plugin = (id: string) => allGames.find((p) => p.rules.gameId === id)!;

/** The 21 switches of the original games: game, key, and where it sits before the game. */
const SWITCHES: Array<[string, string, boolean]> = [
  ['game_whot_001', 'holdOn', true],
  ['game_whot_001', 'pickTwo', true],
  ['game_whot_001', 'pickThree', true],
  ['game_whot_001', 'suspension', true],
  ['game_whot_001', 'generalMarket', true],
  ['game_whot_001', 'stackPicks', true],
  ['game_draughts_001', 'mustCapture', true],
  ['game_draughts_001', 'flyingKings', true],
  ['game_ayo_001', 'mustFeed', true],
  ['game_ayo_001', 'skipStart', true],
  ['game_ayo_001', 'chainCapture', true],
  ['game_morabaraba_001', 'flying', true],
  ['game_morabaraba_001', 'millsSafe', true],
  ['game_fanorona_001', 'mustCapture', true],
  ['game_fanorona_001', 'captureRuns', true],
  ['game_fanorona_001', 'firstTurnSingle', true],
  ['game_dara_001', 'placeRows', false],
  ['game_dara_001', 'rowsOfFour', true],
  ['game_tsoro_001', 'relay', true],
  ['game_tsoro_001', 'singlesLast', true],
  ['game_tsoro_yematatu_001', 'jumping', true],
];

describe('rule switches', () => {
  it('reads a switch from config and rejects anything but true or false', () => {
    expect(readBool({}, 'x', true)).toBe(true);
    expect(readBool({ x: false }, 'x', true)).toBe(false);
    expect(() => readBool({ x: 'false' }, 'x', true)).toThrow();
    const on = ruleSwitch('a', 'A');
    expect(on).toMatchObject({ key: 'a', kind: 'switch' });
    expect(on.choices.map((c) => c.value)).toEqual([true, false]);
    expect(ruleSwitch('b', 'B', false).choices.map((c) => c.value)).toEqual([false, true]);
    expect(isRuleSwitch(on)).toBe(true);
  });

  it('every game offers its switches, each starting the way the game is played today', () => {
    const original = new Set(SWITCHES.map(([id]) => id));
    const offered = allGames.flatMap((p) => (p.rules.options ?? []).filter((o) => isSwitchOption(o)).map((o) => [p.rules.gameId, o.key, o.choices[0].value]));
    expect(offered.filter(([id]) => original.has(id as string)).sort()).toEqual([...SWITCHES].sort());
    for (const [id, key, on] of SWITCHES) expect(plugin(id).rules.parseConfig({})[key]).toBe(on);
    // The newer games: each switch starts where the game's own default config has it.
    for (const [id, key, on] of offered.filter(([id]) => !original.has(id as string))) {
      expect(plugin(id as string).rules.parseConfig({})[key as string], `${id} ${key}`).toBe(on);
    }
  });

  it('shows the level and the switches on the intro card by default', () => {
    const ayo = plugin('game_ayo_001');
    expect(introChoices(ayo, undefined, true)!.map((o) => o.key)).toEqual(['level', 'mustFeed', 'skipStart', 'chainCapture']);
    expect(introChoices(ayo, true, true)!.map((o) => o.key)).toContain('variant');
    expect(introChoices(ayo, false, true)).toBeUndefined();
    expect(introChoices(ayo, undefined, false)).toBeUndefined();
  });

  it('lists the switches a game was set up with away from their usual position', () => {
    const whot = plugin('game_whot_001');
    expect(changedRules(whot, whot.rules.parseConfig({}))).toEqual([]);
    const changed = changedRules(whot, whot.rules.parseConfig({ pickThree: false, suspension: false }));
    expect(changed.map((c) => [c.option.key, c.on])).toEqual([
      ['pickThree', false],
      ['suspension', false],
    ]);
    expect(optionName(defaultLabels, changed[0].option)).toBe('Pick Three (5)');
    const dara = plugin('game_dara_001');
    expect(changedRules(dara, { placeRows: true }).map((c) => c.on)).toEqual([true]);
    expect(chosenOptions(dara.rules.options!, {})).toMatchObject({ placeRows: false, rowsOfFour: true });
  });

  it('every switch has a how-to-play note for its other position, shown before the last step', () => {
    for (const [id, key, on] of SWITCHES) {
      const base = guideFor(defaultLabels, id, {})!;
      const flipped = guideFor(defaultLabels, id, { [key]: !on })!;
      expect(flipped.steps.length, `${id} ${key}`).toBe(base.steps.length + 1);
      expect(flipped.steps.at(-1)!.title).toBe(base.steps.at(-1)!.title);
    }
  });
});
