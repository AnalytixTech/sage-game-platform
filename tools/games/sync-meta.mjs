#!/usr/bin/env node
/**
 * The modern set keeps each game's name, colours, glyph and tile drawing in games/<slug>/meta.json.
 * This writes them into the places that list every game: the Game Tiles drawings and tile colours
 * (engine), the SDK glyphs and accents (react-headless theme), the portal's game list and the API
 * catalog. Run after changing a meta.json: node tools/games/sync-meta.mjs (`--check` fails when
 * anything is out of date).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const check = process.argv.includes('--check');

const camel = (slug) => slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const CATEGORIES = ['quiz', 'trivia', 'word', 'puzzle', 'memory', 'multiplayer', 'arcade', 'strategy', 'card'];
const PORTAL = ['Quiz', 'Word', 'Puzzle', 'African classics', 'Board games', 'Cards'];

const games = fs
  .readdirSync(path.join(root, 'games'))
  .filter((slug) => fs.existsSync(path.join(root, 'games', slug, 'meta.json')))
  .map((slug) => {
    const meta = JSON.parse(fs.readFileSync(path.join(root, 'games', slug, 'meta.json'), 'utf8'));
    const src = fs.readFileSync(path.join(root, 'games', slug, 'src', 'rules.ts'), 'utf8');
    const id = /_GAME_ID = '([a-z0-9_]+)'/.exec(src)?.[1];
    if (!id) throw new Error(`games/${slug}: no *_GAME_ID in src/rules.ts`);
    for (const key of ['name', 'description', 'blurb', 'category', 'portalCategory', 'glyph', 'color', 'shade', 'accentDark', 'accentLight', 'art'])
      if (typeof meta[key] !== 'string' || !meta[key]) throw new Error(`games/${slug}/meta.json: ${key} missing`);
    if (!CATEGORIES.includes(meta.category)) throw new Error(`games/${slug}/meta.json: category ${meta.category}`);
    if (!PORTAL.includes(meta.portalCategory)) throw new Error(`games/${slug}/meta.json: portalCategory ${meta.portalCategory}`);
    for (const key of ['color', 'shade', 'accentDark', 'accentLight']) if (!/^#[0-9a-f]{6}$/i.test(meta[key])) throw new Error(`games/${slug}/meta.json: ${key} must be #rrggbb`);
    if (/<script|on[a-z]+=|href|url\(/i.test(meta.art)) throw new Error(`games/${slug}/meta.json: art must be plain shapes`);
    return { slug, id, ...meta, order: meta.order ?? 0 };
  })
  .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

const regions = {
  'packages/engine/src/art.ts': {
    art: games.map((g) => `  ${g.id}:\n    ${q(g.art)},`),
    colors: games.map((g) => `  ${g.id}: ${q(g.color)},`),
  },
  'packages/react-headless/src/theme.ts': {
    glyphs: games.map((g) => `  ${g.id}: ${q(g.glyph)},`),
    accents: games.map((g) => `  ${g.id}: { dark: ${q(g.accentDark)}, light: ${q(g.accentLight)} },`),
  },
  'services/portal/src/games.ts': {
    portal: games.map(
      (g) => `  ${g.id}: {\n    name: ${q(g.name)},\n    blurb: ${q(g.blurb)},\n    color: ${q(g.color)},\n    shade: ${q(g.shade)},\n    category: ${q(g.portalCategory)},\n    art: ${q(g.art)},\n  },`
    ),
  },
  'services/api/src/catalog.ts': {
    imports: games.map((g) => `import { ${camel(g.slug)}Rules } from '@sagegames/game-${g.slug}';`),
    catalog: games.map(
      (g) =>
        `  {\n    rules: ${camel(g.slug)}Rules,\n    game: {\n      slug: ${q(g.slug)},\n      name: ${q(g.name)},\n      description: ${q(g.description)},\n      version: '1.0.0',\n      category: ${q(g.category)},\n      status: 'published',\n      deliveryModel: 'sdk_rendered',\n      supportedPlatforms: platforms,\n    },\n  },`
    ),
  },
};

let stale = [];
for (const [file, parts] of Object.entries(regions)) {
  const full = path.join(root, file);
  let text = fs.readFileSync(full, 'utf8');
  for (const [key, lines] of Object.entries(parts)) {
    const re = new RegExp(`(// <modern-games:${key}>[^\\n]*\\n)[\\s\\S]*?([ \\t]*// </modern-games:${key}>)`);
    if (!re.test(text)) throw new Error(`${file}: no <modern-games:${key}> region`);
    text = text.replace(re, (_, open, close) => open + lines.map((l) => l + '\n').join('') + close);
  }
  if (text !== fs.readFileSync(full, 'utf8')) {
    stale.push(file);
    if (!check) fs.writeFileSync(full, text);
  }
}
if (check && stale.length) {
  console.error(`Out of date (run node tools/games/sync-meta.mjs): ${stale.join(', ')}`);
  process.exit(1);
}
console.log(check ? `${games.length} games: up to date` : `${games.length} games synced${stale.length ? `: ${stale.join(', ')}` : ''}`);
