/**
 * Which plural form a count takes: zero, one, two, few, many or other.
 *
 * Browsers and Node answer with Intl.PluralRules. Hermes, the engine React Native uses on phones,
 * doesn't have it, so the rules for English and the SDK's language packs are here too (from CLDR,
 * the data Intl itself uses). Any other language gets `other` there, unless the app adds its own
 * Intl.PluralRules.
 */
export type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

/** n is the count without its sign, to three decimals as Intl.PluralRules reads it. */
type Rule = (n: number) => PluralForm;

const exactlyOne: Rule = (n) => (n === 1 ? 'one' : 'other');
const zeroOrOne: Rule = (n) => (n === 0 || n === 1 ? 'one' : 'other');
const upToOne: Rule = (n) => (n <= 1 ? 'one' : 'other');
const alwaysOther: Rule = () => 'other';
const millions = (n: number) => n !== 0 && n % 1_000_000 === 0;
const belowTwo: Rule = (n) => (n < 2 ? 'one' : millions(n) ? 'many' : 'other');
const arabic: Rule = (n) => {
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  const end = n % 100;
  if (!Number.isInteger(n)) return 'other';
  return end >= 3 && end <= 10 ? 'few' : end >= 11 ? 'many' : 'other';
};

const RULES = new Map<string, Rule>(Object.entries({
  en: exactlyOne,
  fr: belowTwo,
  pt: belowTwo,
  'pt-pt': (n: number) => (n === 1 ? 'one' : millions(n) ? 'many' : 'other'),
  ar: arabic,
  sw: exactlyOne,
  ha: exactlyOne,
  yo: alwaysOther,
  ig: alwaysOther,
  pcm: upToOne,
  am: upToOne,
  so: exactlyOne,
  om: exactlyOne,
  // CLDR has no rules for Kinyarwanda; its pack leaves the counted labels in English.
  rw: exactlyOne,
  zu: upToOne,
  xh: exactlyOne,
  sn: exactlyOne,
  ak: zeroOrOne,
  wo: alwaysOther,
  ln: zeroOrOne,
}));

/** The SDK's own rules, used where the engine has none. */
export function builtInPluralForm(locale: string, count: number): PluralForm {
  if (!Number.isFinite(count)) return 'other';
  const tag = String(locale).toLowerCase().replace(/_/g, '-');
  const rule = RULES.get(tag) ?? RULES.get(tag.split('-')[0]) ?? alwaysOther;
  return rule(Math.round(Math.abs(count) * 1000) / 1000);
}

const engineRules = new Map<string, Intl.PluralRules>();

function rulesFromEngine(locale: string): Intl.PluralRules {
  let rules = engineRules.get(locale);
  if (!rules) {
    try {
      rules = new Intl.PluralRules(locale);
    } catch {
      // Not a language tag the engine accepts: English, as before.
      rules = new Intl.PluralRules('en');
    }
    engineRules.set(locale, rules);
  }
  return rules;
}

/** The form for `count` in `locale`. Never throws, whatever the engine lacks. */
export function pluralForm(locale: string, count: number): PluralForm {
  // Looked up every time, so a polyfill the app loads after the SDK is used too.
  if (typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function') {
    try {
      return rulesFromEngine(locale).select(count);
    } catch {
      // An engine with a broken or empty Intl.PluralRules.
    }
  }
  return builtInPluralForm(locale, count);
}
