/**
 * Vite aliases that point every @sagegames/* package at its source, from the root tsconfig paths.
 * The packages' "exports" point at their builds (dist/esm), and Vite would otherwise prefer those
 * over the tsconfig paths, so tests and previews would run stale code until the next build.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function sourceAliases() {
  const { compilerOptions } = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
  const aliases = [];
  for (const [name, [target]] of Object.entries(compilerOptions.paths ?? {})) {
    const src = path.resolve(root, target);
    // '@sagegames/react/plugins/x' → packages/react/src/plugins/x
    aliases.push({ find: new RegExp(`^${name.replace(/[/\\-]/g, '\\$&')}/plugins/(.*)$`), replacement: path.join(path.dirname(src), 'plugins/$1') });
    aliases.push({ find: new RegExp(`^${name.replace(/[/\\-]/g, '\\$&')}$`), replacement: src });
  }
  return aliases;
}
