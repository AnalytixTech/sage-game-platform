import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { parse } from 'yaml';
import { PAGE_META } from './src/docs/pages';
import { sourceAliases } from '../../tools/build/source-aliases.mjs';

/** `import spec from '…/openapi.yaml'` gives the parsed object (the browser gets JSON, no YAML parser). */
function yamlAsJson(): Plugin {
  return {
    name: 'yaml-as-json',
    transform(code, id) {
      if (!id.endsWith('.yaml') && !id.endsWith('.yml')) return null;
      return { code: `export default ${JSON.stringify(parse(code))};`, map: null };
    },
  };
}

/**
 * Publish the docs as plain Markdown next to the app, for people and tools that don't run
 * JavaScript: /portal/docs/<slug>.md for every page, the OpenAPI spec, an index at
 * /portal/docs/llms.txt, every page in one file at /portal/docs/llms-full.txt, and
 * /portal/sitemap.xml. The API also serves the index, the full file and the sitemap at the
 * site root (/llms.txt, /llms-full.txt, /sitemap.xml). Links between pages point at the .md copies.
 */
function markdownDocs(): Plugin {
  const repo = fileURLToPath(new URL('../..', import.meta.url));
  const bySource = new Map(PAGE_META.map((p) => [p.file, p]));
  // Absolute links, so the index still works when it is read on its own (search and AI tools).
  const origin = (process.env.PUBLIC_BASE_URL || 'https://sagegames.sageanalytix.cloud').replace(/\/$/, '');
  const url = (file: string) => `${origin}/portal/docs/${file}`;
  return {
    name: 'markdown-docs',
    apply: 'build',
    generateBundle() {
      const lines = [
        '# SageGames',
        '',
        '> Casual games for your app (Quiz Master, Memory Match, Sudoku Arena, Word Search and Word Rush, eight African classics such as Ayo Olopon, Draughts and Naija Whot, and 44 board, card, word and puzzle games such as Chess, Go, Ludo, Solitaire and Word Grid), with scores the server verifies, live battles, per-chat leaderboards, webhooks and a theme that matches your app. Works in React Native / Expo and on the web.',
        '',
        'SDK packages: @sagegames/react-native (React Native / Expo), @sagegames/react (React web), @sagegames/react-headless (provider, launcher and game hooks) and @sagegames/core (API client and game runtime). Developers sign up and create API keys in the developer portal. SageGames can also be self-hosted with Docker on any SQL database.',
        '',
        `- [Developer portal](${origin}/portal/): sign up, create API keys, manage apps, quiz banks and webhooks`,
        `- [Docs](${origin}/portal/docs): the same pages below, with search`,
        `- [All docs in one file](${url('llms-full.txt')})`,
        '',
      ];
      const full: string[] = [];
      const pages: string[] = [`${origin}/portal/`, `${origin}/portal/docs`];
      for (const section of ['Get started', 'Guides', 'Reference'] as const) {
        lines.push(`## ${section}`, '');
        for (const page of PAGE_META.filter((p) => p.section === section)) {
          const isSpec = page.file.endsWith('.yaml');
          const name = isSpec ? 'openapi.yaml' : `${page.slug}.md`;
          let source = fs.readFileSync(path.join(repo, page.file), 'utf8');
          if (!isSpec) {
            // [text](OTHER.md#anchor) → [text](other-slug.md#anchor), relative to the page's folder.
            source = source.replace(/\]\((?!https?:|mailto:|#)([^)#\s]+)(#[^)\s]*)?\)/g, (all, rel: string, anchor = '') => {
              const target = path.posix.normalize(path.posix.join(path.posix.dirname(page.file), rel));
              const linked = bySource.get(target);
              if (linked) return `](${linked.file.endsWith('.yaml') ? 'openapi.yaml' : `${linked.slug}.md`}${anchor})`;
              return `](https://github.com/AnalytixTech/sage-game-platform/blob/main/${target}${anchor})`;
            });
          }
          this.emitFile({ type: 'asset', fileName: `docs/${name}`, source });
          lines.push(`- [${page.title}](${url(name)}): ${page.blurb}`);
          pages.push(`${origin}/portal/docs/${page.slug}`);
          if (!isSpec) full.push(`<!-- ${page.title}: ${url(name)} -->\n\n${source.trim()}\n`);
        }
        lines.push('');
      }
      lines.push('## About', '', 'SageGames is made by Sage Analytix (https://sageanalytix.cloud).', '');
      this.emitFile({ type: 'asset', fileName: 'docs/llms.txt', source: lines.join('\n') });
      this.emitFile({
        type: 'asset',
        fileName: 'docs/llms-full.txt',
        source: `# SageGames documentation\n\n> Every page of the SageGames docs in one file. The API reference is at ${url('openapi.yaml')}.\n\n${full.join('\n---\n\n')}`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source:
          '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          pages.map((loc) => `  <url><loc>${loc}</loc></url>`).join('\n') +
          '\n</urlset>\n',
      });
    },
  };
}

// Served by the API at /portal. In development, API calls are proxied to a local API on :4000.
// The SDK packages resolve to their sources (tsconfig paths), like the playground, so the Theme
// Studio always previews the current code. The docs pages import the Markdown in /docs at build time.
export default defineConfig({
  base: '/portal/',
  plugins: [react(), yamlAsJson(), markdownDocs()],
  resolve: { tsconfigPaths: true, alias: sourceAliases() },
  server: {
    port: 5173,
    proxy: { '/portal/api': 'http://localhost:4000', '/v2': 'http://localhost:4000' },
  },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
