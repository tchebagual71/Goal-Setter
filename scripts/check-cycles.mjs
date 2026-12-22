/**
 * Finds import cycles in src/.
 *
 * A cycle of imports that are needed while a module loads is a real bug in waiting: which file runs first then
 * depends on who imported whom, and a top-level `const { x } = other` reads `undefined` (this has happened here).
 * Type-only imports (`import type`, `export type … from`) are erased by the compiler and are not counted.
 *
 *   node scripts/check-cycles.mjs            list every cycle, exit 1 if one is not in the list of known ones
 *   node scripts/check-cycles.mjs --json     the same as JSON
 *
 * Known cycles are listed in KNOWN below with their owner, so CI can gate on new ones. Only ever remove lines.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');

/** Cycles that existed when this check was added, as the sorted list of their files joined by ' '. */
const KNOWN = new Set(JSON.parse(readFileSync(join(import.meta.dirname, 'known-cycles.json'), 'utf8')));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

function resolveImport(from, spec) {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Static, value-carrying imports of a file. `import()` is left out: it runs later, when both sides exist. */
function importsOf(file) {
  const text = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const found = new Set();
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^'"]*?)\s*(?:from\s*)?['"](\.[^'"]+)['"]/g;
  for (const m of text.matchAll(re)) {
    const [, keyword, typeOnly, clause, spec] = m;
    if (typeOnly) continue;
    if (keyword === 'export' && !/from\s*['"]/.test(m[0])) continue;
    // `import { type A, type B } from` carries no value either.
    const names = /\{([^}]*)\}/.exec(clause);
    if (names && !/^\s*\w+\s*,/.test(clause) && !/\*/.test(clause)) {
      const parts = names[1].split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0 && parts.every((p) => p.startsWith('type '))) continue;
    }
    const target = resolveImport(file, spec);
    if (target) found.add(target);
  }
  return [...found];
}

const files = walk(SRC);
const graph = new Map(files.map((f) => [f, importsOf(f)]));

// Tarjan: every strongly connected component with more than one file is a tangle of cycles.
let index = 0;
const stack = [];
const state = new Map();
const tangles = [];
function visit(v) {
  const s = { index, low: index, on: true };
  index++;
  state.set(v, s);
  stack.push(v);
  for (const w of graph.get(v) ?? []) {
    const t = state.get(w);
    if (!t) {
      visit(w);
      s.low = Math.min(s.low, state.get(w).low);
    } else if (t.on) s.low = Math.min(s.low, t.index);
  }
  if (s.low === s.index) {
    const group = [];
    let w;
    do {
      w = stack.pop();
      state.get(w).on = false;
      group.push(w);
    } while (w !== v);
    if (group.length > 1) tangles.push(group);
  }
}
for (const f of files) if (!state.has(f)) visit(f);

const rel = (f) => relative(ROOT, f).split('\\').join('/');
/** One shortest cycle through the first file of a tangle, to show how it closes. */
function example(group) {
  const inside = new Set(group);
  const start = [...group].sort()[0];
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const v = queue.shift();
    for (const w of graph.get(v) ?? []) {
      if (!inside.has(w)) continue;
      if (w === start) {
        const path = [start];
        for (let x = v; x !== null; x = prev.get(x)) path.push(x);
        return path.reverse().map(rel);
      }
      if (!prev.has(w)) {
        prev.set(w, v);
        queue.push(w);
      }
    }
  }
  return [];
}

const report = tangles
  .map((g) => {
    const members = g.map(rel).sort();
    return { key: members.join(' '), files: members, example: example(g) };
  })
  .sort((a, b) => a.key.localeCompare(b.key));
const fresh = report.filter((r) => !KNOWN.has(r.key));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ cycles: report, new: fresh.map((r) => r.key) }, null, 2));
} else {
  for (const r of report) {
    console.log(`${KNOWN.has(r.key) ? 'known' : 'NEW  '}  ${r.files.length} files: ${r.files.join(', ')}`);
    console.log(`       e.g. ${r.example.join(' → ')}`);
  }
  console.log(`${report.length} import cycle group(s), ${fresh.length} new.`);
  if (KNOWN.size > report.length) console.log('A known cycle is gone: remove it from scripts/known-cycles.json.');
}
process.exit(fresh.length > 0 ? 1 : 0);
