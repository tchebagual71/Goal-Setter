/**
 * Runs after `vite build`: every inline <style> and <script> the build emitted must be allowed by its hash in
 * vercel.json, and nothing may load from another origin. Fails the build otherwise, so a page the policy would
 * break is never deployed.  node scripts/check-headers.mjs [dist]
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const html = readFileSync(join(resolve(process.argv[2] ?? join(root, 'dist')), 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const csp = config.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value;
const directive = (name) => csp.split(';').map((d) => d.trim().split(/\s+/)).find(([n]) => n === name) ?? [];

const problems = [];
for (const tag of ['style', 'script']) {
  const allowed = directive(`${tag}-src`);
  const wanted = [];
  for (const [, attrs, body] of html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))) {
    if (/\ssrc=/.test(attrs)) continue;
    wanted.push(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  for (const h of wanted) if (!allowed.includes(h)) problems.push(`vercel.json: ${tag}-src needs ${h} for the inline <${tag}> in index.html`);
  for (const h of allowed) if (h.startsWith("'sha256-") && !wanted.includes(h)) problems.push(`vercel.json: ${tag}-src lists ${h}, which nothing uses any more`);
}
if (/<[^>]+\sstyle=/.test(html)) problems.push('index.html: a style="" attribute is blocked by the policy; use the <style> block');
for (const [, url] of html.matchAll(/\s(?:src|href)="((?:https?:)?\/\/[^"]+)"/g)) problems.push(`index.html loads from another origin: ${url}`);

if (problems.length > 0) {
  console.error(`Content-Security-Policy check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('Content-Security-Policy matches the build.');
