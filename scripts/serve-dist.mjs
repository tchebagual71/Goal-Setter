/**
 * Serves a build the way production does: static files plus the headers of vercel.json. The Playwright suite runs
 * against it, so a policy that breaks the game fails the tests.
 *   node scripts/serve-dist.mjs [--dir dist] [--port 4173]
 */
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({ options: { dir: { type: 'string', default: 'dist' }, port: { type: 'string', default: '4173' } } });
const dir = resolve(root, values.dir);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};
// The sources in vercel.json are plain regular expressions; `:param` patterns are not supported here.
const rules = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers.map((r) => ({ test: new RegExp(`^${r.source}$`), headers: r.headers }));

function fileFor(pathname) {
  const file = join(dir, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
  if (!file.startsWith(dir + sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  for (const r of rules) if (r.test.test(pathname)) for (const h of r.headers) res.setHeader(h.key, h.value);
  const file = fileFor(pathname);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}).listen(Number(values.port), 'localhost', () => console.log(`Serving ${dir} at http://localhost:${values.port}`));
