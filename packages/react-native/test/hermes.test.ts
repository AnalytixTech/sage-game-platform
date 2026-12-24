import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { HERMES_LACKS } from '../../../tools/playground/hermes.mjs';

/**
 * Phones run Hermes, which lacks features every browser and Node have, so nothing else in this
 * suite would notice one being used. This reads the source of every package a React Native app
 * installs and names each use of a feature on the list.
 */
const root = path.resolve(__dirname, '../../..');
/** Uses with a way round when the feature isn't there: file, then the feature. */
const HANDLED = new Set(['packages/react-headless/src/plural.ts Intl.PluralRules']);

/** Looking up a type is slow, so only words that could be a listed feature are looked up. */
const WORDS = new Set(HERMES_LACKS.map((name) => name.split('.').pop()!));
const ITERATOR_HELPERS = new Set(['map', 'filter', 'take', 'drop', 'flatMap', 'reduce', 'toArray', 'forEach', 'some', 'every', 'find']);

function worthChecking(node: ts.Identifier): boolean {
  if (WORDS.has(node.text)) return true;
  // map.values().filter(...): the helper is on the iterator, which phones don't have.
  if (!ITERATOR_HELPERS.has(node.text) || !ts.isPropertyAccessExpression(node.parent) || node.parent.name !== node) return false;
  const from = node.parent.expression;
  if (!ts.isCallExpression(from) || !ts.isPropertyAccessExpression(from.expression)) return false;
  return ['values', 'keys', 'entries', 'matchAll'].includes(from.expression.name.text) && from.expression.expression.getText() !== 'Object';
}

const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

/** How the list names a feature, from TypeScript's own declaration of it. */
function nameOf(symbol: ts.Symbol): string | null {
  const declared = symbol.declarations?.find((d) => /[\\/]lib\.[\w.]+\.d\.ts$/.test(d.getSourceFile().fileName));
  if (!declared) return null;
  const parts = [symbol.name];
  for (let p = declared.parent; p && !ts.isSourceFile(p); p = p.parent) {
    if (ts.isInterfaceDeclaration(p)) {
      const owner = p.name.text;
      if (owner.endsWith('Constructor')) parts.unshift(owner.replace(/Constructor$/, ''));
      else if (owner === 'Math' || owner === 'JSON') parts.unshift(owner);
      else parts.unshift(owner.replace(/^Readonly(?=Array|Map|Set)/, ''), 'prototype');
    } else if (ts.isModuleDeclaration(p) && p.name.text !== 'global') parts.unshift(p.name.text);
  }
  return parts.join('.');
}

function featuresUsed(files: string[]): Map<string, string> {
  const program = ts.createProgram(files, { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, lib: ['lib.esnext.full.d.ts'], noEmit: true, skipLibCheck: true, types: [] });
  const checker = program.getTypeChecker();
  const used = new Map<string, string>();
  for (const file of files) {
    const source = program.getSourceFile(file)!;
    const visit = (node: ts.Node): void => {
      if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
      if (ts.isIdentifier(node) && worthChecking(node)) {
        const symbol = checker.getSymbolAtLocation(node);
        const name = symbol && nameOf(symbol);
        if (name) used.set(`${path.relative(root, file).replace(/\\/g, '/')} ${name}`, name);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return used;
}

const lacking = (used: Map<string, string>) => [...used].filter(([, name]) => [...HERMES_LACKS, 'IteratorObject.prototype'].some((l) => name === l || name.startsWith(`${l}.`))).map(([use]) => use);

describe('what phones lack', () => {
  it('is not used by any package a React Native app installs', () => {
    const packages = ['types', 'engine', 'core', 'react-headless', 'art', 'react-native'].map((p) => path.join(root, 'packages', p, 'src'));
    const games = fs.readdirSync(path.join(root, 'games')).map((g) => path.join(root, 'games', g, 'src'));
    const files = [...packages, ...games].filter((d) => fs.existsSync(d)).flatMap(sources);
    expect(files.length).toBeGreaterThan(300);
    const used = featuresUsed(files);
    // The one we know of is found, so the search itself works.
    expect([...used.values()]).toContain('Intl.PluralRules');
    const found = lacking(used).filter((use) => ![...HANDLED].some((h) => use === h || use.startsWith(`${h}.`)));
    expect(found).toEqual([]);
    // Reads every package: slow on a busy computer.
  }, 240_000);

  it('would be noticed', () => {
    const dir = fs.mkdtempSync(path.join(root, 'node_modules', '.hermes-test-'));
    const file = path.join(dir, 'sample.ts');
    try {
      fs.writeFileSync(file, `export const a = [3, 1].toSorted();\nexport const b = new Intl.PluralRules('en').select(1);\nexport const c = structuredClone({});\nexport const d = Object.groupBy([1], String);\nexport const e = new Set([1]).union(new Set([2]));\nexport const f = new Map([[1, 2]]).values().filter(Boolean);\n`);
      const names = lacking(featuresUsed([file])).map((use) => use.split(' ')[1]);
      expect(names).toEqual(expect.arrayContaining(['Array.prototype.toSorted', 'Intl.PluralRules', 'structuredClone', 'Object.groupBy', 'Set.prototype.union', 'IteratorObject.prototype.filter']));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
