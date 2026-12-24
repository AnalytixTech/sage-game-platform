import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phones: Hermes, React Native's engine, has Intl but no Intl.PluralRules. fmt() once threw there
 * and took the games down with it, so these run the labels with the engine's rules taken away.
 * The rules are kept at module level, so each case loads the modules afresh.
 */
const realIntl = globalThis.Intl;
const LANGUAGES = ['en', 'fr', 'pt', 'pt-PT', 'ar', 'sw', 'ha', 'yo', 'ig', 'pcm', 'am', 'so', 'om', 'zu', 'xh', 'sn', 'ak', 'wo', 'ln'];

const setIntl = (value: unknown) => Object.defineProperty(globalThis, 'Intl', { value, configurable: true, writable: true });
/** Intl as Hermes has it: everything these labels use except PluralRules. */
const hermesIntl = () => ({ Collator: realIntl.Collator, DateTimeFormat: realIntl.DateTimeFormat, NumberFormat: realIntl.NumberFormat, getCanonicalLocales: realIntl.getCanonicalLocales });

async function load() {
  vi.resetModules();
  return { ...(await import('../src/labels')), ...(await import('../src/plural')), ...(await import('../src/locales')) };
}

/** Counts games show and the awkward ones: 0 to 1,200, around the hundreds and millions, decimals, negatives. */
function counts(): number[] {
  const out: number[] = [];
  for (let n = 0; n <= 1200; n++) out.push(n);
  for (const base of [10_000, 99_900, 1_000_000, 2_000_000, 1_000_000_000]) for (let d = -3; d <= 115; d++) out.push(base + d);
  for (const whole of [0, 1, 2, 3, 10, 11, 100, 1_000_000]) for (const part of [0.001, 0.0004, 0.1, 0.25, 0.5, 0.9, 0.999, 0.9996]) out.push(whole + part);
  return [...out, ...out.map((n) => -n), NaN, Infinity, -Infinity];
}

afterEach(() => {
  setIntl(realIntl);
  vi.resetModules();
});

for (const [engine, intl] of [
  ['without Intl.PluralRules (Hermes)', hermesIntl],
  ['without Intl', () => undefined],
  ['whose Intl.PluralRules throws', () => ({ ...hermesIntl(), PluralRules: class { constructor() { throw new RangeError('no data'); } } })],
  ['whose Intl.PluralRules has no select', () => ({ ...hermesIntl(), PluralRules: class {} })],
] as const) {
  describe(`labels on an engine ${engine}`, () => {
    beforeEach(() => setIntl(intl()));

    it('fills every counted label', async () => {
      const { defaultLabels, fmt } = await load();
      const counted = Object.entries(defaultLabels).filter(([, v]) => typeof v === 'string' && v.includes('plural,')) as [string, string][];
      expect(counted.length).toBeGreaterThanOrEqual(10);
      for (const [key, text] of counted) for (const n of [0, 1, 2, 5, 21]) expect(fmt(defaultLabels, text, { n, pit: 1, row: 'inner' }), key).not.toMatch(/plural|[{}]/);
      expect(fmt(defaultLabels, defaultLabels.streakDays, { n: 1 })).toBe('1 day in a row');
      expect(fmt(defaultLabels, defaultLabels.streakDays, { n: 3 })).toBe('3 days in a row');
      expect(fmt(defaultLabels, defaultLabels.a11yYourPit, { pit: 2, n: 1 })).toBe('Your pit 2, 1 seed');
      expect(fmt(defaultLabels, defaultLabels.a11yYourPit, { pit: 2, n: 4 })).toBe('Your pit 2, 4 seeds');
    });

    it('lets an exact form win, and knows Arabic and French', async () => {
      const { fmt } = await load();
      expect(fmt('en', '{n, plural, =0 {no cards} one {# card} other {# cards}}', { n: 0 })).toBe('no cards');
      const t = '{n, plural, zero {none} one {one} two {two} few {few} many {many} other {other}}';
      expect([0, 1, 2, 3, 11, 100].map((n) => fmt({ locale: 'ar' }, t, { n }))).toEqual(['none', 'one', 'two', 'few', 'many', 'other']);
      expect(fmt('fr', '{n, plural, one {# graine} other {# graines}}', { n: 0 })).toBe('0 graine');
    });

    it('uses the other form for a language it has no rules for, or a bad tag', async () => {
      const { fmt } = await load();
      for (const locale of ['pl', 'de', 'not a language', '-', 'constructor']) expect(fmt(locale, '{n, plural, one {one} other {other}}', { n: 1 }), locale).toBe('other');
    });
  });
}

describe('built-in plural rules', () => {
  it.each(LANGUAGES)('gives the same answers as Intl.PluralRules: %s', async (locale) => {
    const { builtInPluralForm } = await load();
    const real = new realIntl.PluralRules(locale);
    // Without the language's data Intl quietly answers for the computer's own language.
    expect(real.resolvedOptions().locale.split('-')[0]).toBe(locale.split('-')[0]);
    const wrong = counts().filter((n) => builtInPluralForm(locale, n) !== real.select(n));
    expect(wrong).toEqual([]);
  });

  it('covers every language pack', async () => {
    const { languagePacks, builtInPluralForm } = await load();
    // Intl has no Kinyarwanda rules to compare with; its counted labels are still in English.
    expect(languagePacks.map((p) => p.locale).filter((l) => l !== 'rw' && !LANGUAGES.includes(l))).toEqual([]);
    expect([0, 1, 2].map((n) => builtInPluralForm('rw', n))).toEqual(['other', 'one', 'other']);
  });

  it('reads region tags', async () => {
    const { builtInPluralForm } = await load();
    expect(builtInPluralForm('fr-SN', 0)).toBe('one');
    expect(builtInPluralForm('en_NG', 1)).toBe('one');
    expect(builtInPluralForm('PT-pt', 0)).toBe('other');
    expect(builtInPluralForm('constructor', 1)).toBe('other');
  });
});

describe('where the engine has Intl.PluralRules', () => {
  it('uses it, for every language it knows', async () => {
    const { fmt } = await load();
    expect(fmt('pl', '{n, plural, one {one} few {few} many {many} other {other}}', { n: 3 })).toBe('few');
    // A bad tag falls back to English, as it always has.
    expect(fmt('not a language', '{n, plural, one {one} other {other}}', { n: 1 })).toBe('one');
  });

  it('picks up a polyfill the app adds after the SDK has already drawn labels', async () => {
    setIntl(hermesIntl());
    const { fmt } = await load();
    const t = '{n, plural, one {one} few {few} other {other}}';
    expect(fmt('pl', t, { n: 3 })).toBe('other');
    (globalThis.Intl as { PluralRules?: unknown }).PluralRules = realIntl.PluralRules;
    expect(fmt('pl', t, { n: 3 })).toBe('few');
  });
});
