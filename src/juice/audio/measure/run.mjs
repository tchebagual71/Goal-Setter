// node run.mjs <baseUrl> <scenarios.json> [wavDir]
// Loads the built harness page once per scenario in headless Chromium and prints a table (or JSON with --json).
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const json = process.argv.includes('--json');
const [base, file, wavDir] = args;
if (!base || !file) {
  console.error('usage: node run.mjs <baseUrl> <scenarios.json> [wavDir] [--json]');
  process.exit(1);
}
const scenarios = JSON.parse(fs.readFileSync(file, 'utf8'));
const browser = await chromium.launch({
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
});
const out = {};
let first = true;
for (const [name, sc] of Object.entries(scenarios)) {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[page]', m.text());
  });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(base);
  await page.waitForFunction(() => !!window.harness);
  if (first) out.__detector = await page.evaluate(() => window.harness.detectorSelfTest());
  first = false;
  const r = await page.evaluate((s) => window.harness.run(s), { ...sc, wav: !!wavDir });
  if (r.wav && wavDir) fs.writeFileSync(`${wavDir}/${name}.wav`, Buffer.from(r.wav, 'base64'));
  delete r.wav;
  out[name] = r;
  await page.close();
}
await browser.close();

if (json) {
  console.log(JSON.stringify(out));
} else {
  const pad = (v, n) => String(v).padStart(n);
  for (const [k, v] of Object.entries(out)) {
    if (k === '__detector') {
      console.log(`click detector self-test: hard-gated tone ${v.hard} clicks (must be > 0), ramped tone ${v.soft} (must be 0)`);
      continue;
    }
    console.log(
      `${k.padEnd(26)} LUFS ${pad(v.lufs, 6)}  maxM ${pad(v.maxMomentaryLufs, 6)}@${String(v.maxMomentaryAt).padEnd(5)} RMS ${pad(v.rmsDb, 6)}  peak ${pad(v.peakDb, 6)}  TP ${pad(v.truePeakDb, 6)}  clicks ${v.spikes}  DC ${v.dc.toExponential(1)}`
    );
    console.log(
      `${''.padEnd(26)} nodes created ${v.created} disconnected ${v.disconnected} live ${v.liveAtEnd} (max ${v.maxLive})  tick avg ${v.tickMsAvg} ms max ${v.tickMsMax} ms (${v.ticks})  windows ${JSON.stringify(v.windowsLufs)}`
    );
  }
}
