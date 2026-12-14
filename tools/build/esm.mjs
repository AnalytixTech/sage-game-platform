#!/usr/bin/env node
/**
 * ES module builds of the published packages, next to the CommonJS ones: dist/esm/**.js.
 * Bundlers (Vite, webpack, Metro with package exports) pick them through the "module" and
 * "exports" fields, so an app only ships the games and screens it imports. Type checking and the
 * .d.ts files come from the main `tsc --build`; this step only transpiles.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const dirs = ['packages', 'games'].flatMap((d) => fs.readdirSync(path.join(root, d)).map((n) => path.join(root, d, n)));
let files = 0;
for (const dir of dirs) {
  const pkgFile = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgFile)) continue;
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  if (pkg.private || !pkg.module) continue;
  const src = path.join(dir, 'src');
  const out = path.join(dir, 'dist', 'esm');
  fs.rmSync(out, { recursive: true, force: true });
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const file of walk(src)) {
    if (!/\.tsx?$/.test(file) || file.endsWith('.d.ts') || /\.test\.tsx?$/.test(file)) continue;
    const code = fs.readFileSync(file, 'utf8');
    const { outputText } = ts.transpileModule(code, {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.ES2020,
        target: ts.ScriptTarget.ES2019,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        sourceMap: false,
        importHelpers: false,
      },
    });
    const target = path.join(out, path.relative(src, file)).replace(/\.tsx?$/, '.js');
    // Node's ES module loader needs full paths: './x' becomes './x.js' or './x/index.js'.
    const withExtensions = outputText.replace(/((?:from|import)\s*\(?\s*['"])(\.{1,2}\/[^'"]*)(['"])/g, (m, a, spec, b) => {
      const base = path.resolve(path.dirname(file), spec);
      if (/\.(js|json)$/.test(spec)) return m;
      if (fs.existsSync(base + '.ts') || fs.existsSync(base + '.tsx')) return a + spec + '.js' + b;
      if (fs.existsSync(path.join(base, 'index.ts')) || fs.existsSync(path.join(base, 'index.tsx'))) return a + spec + '/index.js' + b;
      return m;
    });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, withExtensions);
    files++;
  }
  // The folder is ES modules whatever the package's own "type" says.
  fs.writeFileSync(path.join(out, 'package.json'), '{ "type": "module" }\n');
}
console.log(`ESM build: ${files} files`);
