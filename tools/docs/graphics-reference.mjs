/**
 * Writes docs/GRAPHICS_REFERENCE.md: every colour and part of the designs that games draw from
 * parts. Run it after changing a design, once the packages are built:
 *
 *   pnpm build:packages && node tools/docs/graphics-reference.mjs
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES, WORDS } from './graphics-words.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { richArt } = require(path.join(root, 'packages/art/dist/index.js'));
const { resolveLook } = require(path.join(root, 'packages/react-headless/dist/index.js'));

const missing = [];
const say = (key, kind, name) => {
  const text = GAMES[key]?.[kind]?.[name] ?? WORDS[kind][name];
  if (!text) missing.push(`${key} ${kind}.${name}`);
  return text;
};

const designs = Object.values(richArt.games).filter((g) => g.Part).sort((a, b) => (GAMES[a.key]?.title ?? a.key).localeCompare(GAMES[b.key]?.title ?? b.key));
let out = `# Rich graphics: colours and parts

The names each game takes in \`graphics.games\`. The [design guide](DESIGN_GUIDE.md#11-rich-graphics) explains the setting, and has the names for Ayo, Draughts and Naija Whot.

\`\`\`tsx
graphics={{ level: 'rich', art: richArt, games: { chess: { colors: { darkSquare: '#2f5d50' }, show: { frame: false } } } }}
\`\`\`

A colour marked *accent* takes the \`accent\` setting, and one marked *board* takes \`boards\`. The third column is the designed colour. Each also has a \`light\` and a \`dark\` shade you can set.

This page is written by \`tools/docs/graphics-reference.mjs\`.
`;
for (const g of designs) {
  if (!GAMES[g.key]?.title) missing.push(`${g.key} title`);
  const look = resolveLook(g, {}, richArt.materials);
  out += `\n## ${GAMES[g.key]?.title}\n\n**\`${g.key}\`**: ${GAMES[g.key]?.about}\n\n| \`colors\` | | Designed |\n| --- | --- | --- |\n`;
  for (const name of Object.keys(g.colors)) out += `| \`${name}\` | ${say(g.key, 'colors', name)}${g.accents.includes(name) ? ' *accent*' : ''}${g.boards.includes(name) ? ' *board*' : ''} | \`${look.colors[name].base}\` |\n`;
  out += `\n| \`show\` | |\n| --- | --- |\n`;
  for (const name of Object.keys(g.show)) out += `| \`${name}\` | ${say(g.key, 'show', name)} |\n`;
}
if (missing.length) {
  console.error(`No words for: ${missing.join(', ')}`);
  process.exit(1);
}
fs.writeFileSync(path.join(root, 'docs/GRAPHICS_REFERENCE.md'), out);
console.log(`docs/GRAPHICS_REFERENCE.md: ${designs.length} games`);
