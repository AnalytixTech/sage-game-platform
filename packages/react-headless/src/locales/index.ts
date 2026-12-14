/**
 * Language packs for the labels: 18 African languages, written in one wave. None has been checked
 * by a native speaker yet, so all are hidden: `availableLanguages()` lists only reviewed packs, and
 * `labelsFor()` returns an unreviewed pack only with `{ preview: true }` (for reviewers).
 *
 * Each pack translates the core labels (CORE_LABEL_KEYS); the rest falls back to English. When a
 * reviewer has checked a pack, set `reviewed: true` and `reviewedBy` in its file.
 */
import type { SageLabels } from '../labels';
import type { LanguagePack } from './types';
import { ak } from './ak';
import { am } from './am';
import { ar } from './ar';
import { fr } from './fr';
import { ha } from './ha';
import { ig } from './ig';
import { ln } from './ln';
import { om } from './om';
import { pcm } from './pcm';
import { pt } from './pt';
import { rw } from './rw';
import { sn } from './sn';
import { so } from './so';
import { sw } from './sw';
import { wo } from './wo';
import { xh } from './xh';
import { yo } from './yo';
import { zu } from './zu';

export type { LanguagePack } from './types';
export { CORE_LABEL_KEYS } from './types';

export const languagePacks: readonly LanguagePack[] = [fr, pt, ar, sw, ha, yo, ig, pcm, am, so, om, rw, zu, xh, sn, ak, wo, ln];

/** Fonts that cover each script, for hosts that ship their own fonts (most phones and browsers already have them). */
export const SCRIPT_FONTS = {
  /** Amharic (Ge'ez script). */
  ethiopic: ['Noto Sans Ethiopic', 'Abyssinica SIL', 'Nyala'],
  /** Arabic. */
  arabic: ['Noto Naskh Arabic', 'Noto Sans Arabic', 'Geeza Pro', 'Tahoma'],
  /** Latin with tone marks and extra letters (Yoruba ẹ̀ ọ́, Igbo ụ, Hausa ɓ ƙ, Akan ɛ ɔ, Lingala ɛ́). */
  latinExtended: ['Noto Sans', 'Segoe UI', 'Roboto'],
} as const;

/** The font stack a language needs, or null for the platform default. */
export function scriptFontsFor(locale: string): readonly string[] | null {
  const base = locale.toLowerCase().split('-')[0];
  if (base === 'am') return SCRIPT_FONTS.ethiopic;
  if (base === 'ar') return SCRIPT_FONTS.arabic;
  if (['yo', 'ig', 'ha', 'ak', 'ln', 'wo', 'pcm'].includes(base)) return SCRIPT_FONTS.latinExtended;
  return null;
}

function find(locale: string): LanguagePack | undefined {
  const wanted = locale.toLowerCase();
  return languagePacks.find((p) => p.locale === wanted) ?? languagePacks.find((p) => p.locale === wanted.split('-')[0]);
}

/** Languages players can pick: reviewed packs only (plus English), unless `preview` is set. */
export function availableLanguages(options: { preview?: boolean } = {}): { locale: string; name: string; englishName: string; direction: 'ltr' | 'rtl'; reviewed: boolean }[] {
  return [
    { locale: 'en', name: 'English', englishName: 'English', direction: 'ltr' as const, reviewed: true },
    ...languagePacks
      .filter((p) => p.reviewed || options.preview)
      .map(({ locale, name, englishName, direction, reviewed }) => ({ locale, name, englishName, direction, reviewed })),
  ];
}

/**
 * Labels for a language, to pass to the provider's `labels`. Returns `{}` (English) for an unknown
 * language, and for a pack no native speaker has checked unless `preview` is set.
 */
export function labelsFor(locale: string, options: { preview?: boolean } = {}): Partial<SageLabels> {
  const pack = find(locale);
  if (!pack || (!pack.reviewed && !options.preview)) return {};
  return pack.labels as Partial<SageLabels>;
}

/** For reviewers: the labels a pack still leaves in English. */
export function missingLabels(locale: string, all: SageLabels): string[] {
  const pack = find(locale);
  if (!pack) return Object.keys(all);
  return Object.keys(all).filter((k) => typeof (all as Record<string, unknown>)[k] === 'string' && !(k in pack.labels));
}
