import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { allGames, availableLanguages, CORE_LABEL_KEYS, defaultLabels, fmt, GamePreview, labelsFor, languagePacks, missingLabels, SageGameProvider } from '@sagegames/react';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

describe('language packs', () => {
  it('has the 18 African languages, all hidden until a native speaker checks them', () => {
    expect(languagePacks.map((p) => p.locale).sort()).toEqual(
      ['ak', 'am', 'ar', 'fr', 'ha', 'ig', 'ln', 'om', 'pcm', 'pt', 'rw', 'sn', 'so', 'sw', 'wo', 'xh', 'yo', 'zu'].sort()
    );
    expect(languagePacks.every((p) => !p.reviewed)).toBe(true);
    expect(availableLanguages()).toEqual([expect.objectContaining({ locale: 'en' })]);
    expect(availableLanguages({ preview: true })).toHaveLength(19);
    expect(labelsFor('yo')).toEqual({});
    expect(labelsFor('yo', { preview: true }).play).toBe('Ṣeré');
    expect(labelsFor('YO-ng', { preview: true }).locale).toBe('yo');
    expect(labelsFor('xx', { preview: true })).toEqual({});
  });

  it('translates every core label, keeping the same {values}', () => {
    for (const pack of languagePacks) {
      expect(pack.labels.locale).toBe(pack.locale);
      expect(pack.labels.direction).toBe(pack.direction);
      for (const key of CORE_LABEL_KEYS) {
        const text = pack.labels[key];
        expect(typeof text, `${pack.locale}.${key}`).toBe('string');
        expect((text as string).trim().length, `${pack.locale}.${key}`).toBeGreaterThan(0);
        expect(placeholders(text as string), `${pack.locale}.${key}`).toEqual(placeholders(defaultLabels[key] as string));
        // Formats without throwing in the pack's own plural rules.
        fmt(pack.locale, text as string, { n: 3, name: 'Ada', score: 120, game: 'Ayo' });
      }
      expect(missingLabels(pack.locale, defaultLabels)).not.toContain('play');
    }
  });

  it('writes Arabic right to left but keeps the board left to right', () => {
    expect(languagePacks.find((p) => p.locale === 'ar')!.direction).toBe('rtl');
    const plugin = allGames.find((p) => p.rules.gameId === 'game_ayo_001')!;
    const html = renderToStaticMarkup(h(SageGameProvider, { games: allGames, labels: labelsFor('ar', { preview: true }) } as never, h(GamePreview, { plugin })));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="ltr"');
    const english = renderToStaticMarkup(h(SageGameProvider, { games: allGames } as never, h(GamePreview, { plugin })));
    expect(english).not.toContain('dir="rtl"');
  });
});
