/**
 * What the build weighs, and what a first visit has to download before the game can start.
 *
 *   node scripts/bundle-report.mjs [dist] [--out dir]
 *
 * Reads the built index.html, follows the static imports of its scripts (dynamic `import()` is what makes a chunk
 * load later, so those are not followed) and writes bundle-report.json and bundle-report.md. CI keeps both as an
 * artifact, so a pull request that grows the first load shows it. The limit itself is enforced by the performance
 * spec (e2e/perf/budgets.ts), which measures what the browser really fetched.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = resolve(outAt >= 0 ? args[outAt + 1] : '.');
const dist = resolve(args.find((a, i) => !a.startsWith('--') && i !== outAt + 1) ?? 'dist');

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const assets = readdirSync(join(dist, 'assets'));
const size = (file) => {
  const buf = readFileSync(join(dist, file));
  return { raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
};

// Everything index.html asks for, then every chunk those import statically.
const first = new Set();
const queue = [...html.matchAll(/(?:src|href)="(?:\.?\/)?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
while (queue.length) {
  const file = queue.pop();
  if (first.has(file)) continue;
  first.add(file);
  if (!file.endsWith('.js')) continue;
  const code = readFileSync(join(dist, file), 'utf8');
  for (const m of code.matchAll(/\b(?:import|export)\s*(?:[\w*${},\s]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g)) queue.push(`assets/${m[1]}`);
}

const rows = assets
  .filter((f) => /\.(js|css)$/.test(f))
  .map((f) => ({ file: `assets/${f}`, ...size(`assets/${f}`), firstLoad: first.has(`assets/${f}`) }))
  .sort((a, b) => b.gzip - a.gzip);
const sum = (list, key) => list.reduce((n, r) => n + r[key], 0);
const firstRows = rows.filter((r) => r.firstLoad);
const precache = (() => {
  try {
    return statSync(join(dist, 'sw.js')).size > 0 ? [...readFileSync(join(dist, 'sw.js'), 'utf8').matchAll(/url:"([^"]+)"/g)].length : 0;
  } catch {
    return 0;
  }
})();

const report = {
  firstLoad: { files: firstRows.length, raw: sum(firstRows, 'raw'), gzip: sum(firstRows, 'gzip') },
  total: { files: rows.length, raw: sum(rows, 'raw'), gzip: sum(rows, 'gzip') },
  precacheEntries: precache,
  chunks: rows
};
const kB = (n) => (n / 1000).toFixed(1).padStart(8);
const md = [
  '# Bundle report',
  '',
  `First load: **${(report.firstLoad.gzip / 1000).toFixed(1)} kB gzip** in ${report.firstLoad.files} files (${(report.firstLoad.raw / 1000).toFixed(0)} kB raw).`,
  `Whole build: ${(report.total.gzip / 1000).toFixed(1)} kB gzip in ${report.total.files} files. Service worker precache: ${precache} entries.`,
  '',
  '| chunk | raw kB | gzip kB | first load |',
  '| --- | ---: | ---: | :---: |',
  ...rows.map((r) => `| ${r.file.replace(/-[\w-]{8}\.(js|css)$/, '.$1')} | ${kB(r.raw)} | ${kB(r.gzip)} | ${r.firstLoad ? 'yes' : ''} |`),
  ''
].join('\n');

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'bundle-report.json'), JSON.stringify(report, null, 2));
writeFileSync(join(out, 'bundle-report.md'), md);
console.log(md);
