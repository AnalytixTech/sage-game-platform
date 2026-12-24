/**
 * Makes the playground's browser as bare as a phone. React Native runs on Hermes, which lacks
 * things every browser and Node have, so a game can work here and crash there (2.7.0 did, on
 * Intl.PluralRules). The React Native runs take these away before any of the SDK's code loads.
 *
 * From Hermes' own source (lib/VM/JSLib and PredefinedStrings.def) at the tags React Native 0.72,
 * 0.81, 0.86 and 0.89 ship: whatever at least one of them lacks. hermes.test.ts in
 * packages/react-native checks that no package a phone app installs uses anything listed here.
 */
export const HERMES_LACKS = [
  // Hermes' Intl is Collator, DateTimeFormat, NumberFormat and getCanonicalLocales.
  'Intl.PluralRules', 'Intl.RelativeTimeFormat', 'Intl.ListFormat', 'Intl.Locale', 'Intl.DisplayNames', 'Intl.Segmenter', 'Intl.DurationFormat', 'Intl.supportedValuesOf',
  'Intl.DateTimeFormat.prototype.formatRange', 'Intl.DateTimeFormat.prototype.formatRangeToParts', 'Intl.NumberFormat.prototype.formatRange', 'Intl.NumberFormat.prototype.formatRangeToParts',
  'Object.groupBy', 'Map.groupBy', 'Array.fromAsync', 'Array.prototype.toSorted', 'Array.prototype.toReversed', 'Array.prototype.toSpliced', 'Array.prototype.with',
  'String.prototype.isWellFormed', 'String.prototype.toWellFormed',
  'Set.prototype.union', 'Set.prototype.intersection', 'Set.prototype.difference', 'Set.prototype.symmetricDifference', 'Set.prototype.isSubsetOf', 'Set.prototype.isSupersetOf', 'Set.prototype.isDisjointFrom',
  'Map.prototype.getOrInsert', 'Map.prototype.getOrInsertComputed', 'WeakMap.prototype.getOrInsert', 'WeakMap.prototype.getOrInsertComputed',
  'Promise.withResolvers', 'Promise.try', 'Math.f16round', 'Math.sumPrecise', 'Error.isError', 'RegExp.escape', 'JSON.rawJSON', 'JSON.isRawJSON',
  'ArrayBuffer.prototype.resize', 'ArrayBuffer.prototype.transfer', 'ArrayBuffer.prototype.transferToFixedLength',
  'Uint8Array.fromBase64', 'Uint8Array.fromHex', 'Uint8Array.prototype.toBase64', 'Uint8Array.prototype.toHex',
  'Iterator', 'FinalizationRegistry', 'AggregateError', 'SharedArrayBuffer', 'Atomics', 'Float16Array', 'DisposableStack', 'SuppressedError',
  // Not part of the language: browsers and Node add these, React Native doesn't (or not in every version).
  'structuredClone', 'crypto', 'TextEncoder', 'TextDecoder', 'atob', 'btoa',
];

/** Runs inside the page, before its scripts. */
function strip(names) {
  // The iterator helpers live on the prototype every iterator shares.
  const iterators = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  for (const k of Object.getOwnPropertyNames(iterators)) if (k !== 'constructor') delete iterators[k];
  const typed = Object.getPrototypeOf(Uint8Array.prototype);
  for (const k of ['toSorted', 'toReversed', 'with']) delete typed[k];
  for (const name of names) {
    const keys = name.split('.');
    const last = keys.pop();
    const owner = keys.reduce((o, k) => o?.[k], globalThis);
    if (owner) delete owner[last];
  }
}

/** Pages opened from this browser have what a phone has. */
export function likeAPhone(browser) {
  const open = browser.newPage.bind(browser);
  browser.newPage = async (options) => {
    const page = await open(options);
    await page.addInitScript(strip, HERMES_LACKS);
    return page;
  };
  return browser;
}

/** What the page still has that a phone doesn't: should be nothing. */
export const leftOver = (page) =>
  page.evaluate((names) => names.filter((n) => n.split('.').reduce((o, k) => o?.[k], globalThis) !== undefined), HERMES_LACKS);
