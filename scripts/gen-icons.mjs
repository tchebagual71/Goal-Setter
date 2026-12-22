// Generates the app icons procedurally (no external assets): signed-distance shapes, PNG encoded with node's zlib.
//
// The mark, in the app's cut-paper language (GDD "UI design system"): a lemon "done" stamp rising like a sun
// behind a little island. Both are paper stickers: a white die-cut edge and a hard shadow cut straight down.
// The ink tick is the same tick the quest log's checkbox draws.
//
//   node scripts/gen-icons.mjs                 public/icon-192.png, icon-512.png (maskable), apple-touch-icon.png, icon.svg
//   node scripts/gen-icons.mjs --store <dir>   also <dir>/icon-1024.png: full bleed, opaque, for the App Store listing
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = {
  sky: hex('#8fd3c7'), sea: hex('#74c2b6'), cut: hex('#4f9d91'), edge: hex('#ffffff'),
  sand: hex('#f9e4b7'), grass: hex('#9bd77a'), grassDark: hex('#7cc265'),
  stamp: hex('#ffd166'), stampDark: hex('#f2b93b'), ink: hex('#3f3329')
};

/** Close to a true distance near the outline, so the white edge is equally wide all the way round a flat ellipse. */
function sdEllipse(px, py, cx, cy, rx, ry) {
  const x = (px - cx) / rx, y = (py - cy) / ry;
  const k = Math.hypot(x, y);
  const g = Math.hypot(x / rx, y / ry);
  return g === 0 ? -Math.min(rx, ry) : (k * (k - 1)) / g;
}
function sdCircle(px, py, cx, cy, r) { return Math.hypot(px - cx, py - cy) - r; }
function sdSegment(px, py, ax, ay, bx, by, r) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

const EDGE = 0.026; // the white die-cut edge
const DROP = 0.034; // how far the hard shadow is cut below a sticker

const SX = 0.615, SY = 0.37, SR = 0.215; // the stamp sits off-centre, like a sun coming up behind the hill
const stamp = (u, v) => sdCircle(u, v, SX, SY, SR);
const sand = (u, v) => sdEllipse(u, v, 0.5, 0.785, 0.375, 0.08);
/** A round hill that sits on the sand: a dome above its base line, a shallow curve below it. */
const dome = (u, v, base, ry) => Math.min(Math.max(sdEllipse(u, v, 0.4, base, 0.245, ry), v - base), sdEllipse(u, v, 0.4, base, 0.245, 0.04));
const hill = (u, v) => dome(u, v, 0.782, 0.212);
const hillTop = (u, v) => dome(u, v, 0.764, 0.194);
const island = (u, v) => Math.min(sand(u, v), hill(u, v));
const tick = (u, v) => Math.min(sdSegment(u, v, SX - 0.095, SY - 0.002, SX - 0.032, SY + 0.064, 0.033), sdSegment(u, v, SX - 0.032, SY + 0.064, SX + 0.098, SY - 0.08, 0.033));

/** Back to front: [distance, colour]. */
function layers(u, v) {
  return [
    [sdEllipse(u, v, 0.5, 1.06, 0.85, 0.3), C.sea],
    // the stamp: shadow, edge, paper with a darker lower lip, ink
    [stamp(u, v - DROP) - EDGE, C.cut],
    [stamp(u, v) - EDGE, C.edge],
    [stamp(u, v), C.stampDark],
    [Math.max(stamp(u, v), sdCircle(u, v, SX, SY - 0.015, SR)), C.stamp],
    [tick(u, v), C.ink],
    // the island, in front of the stamp's lower rim
    [island(u, v - DROP) - EDGE, C.cut],
    [island(u, v) - EDGE, C.edge],
    [sand(u, v), C.sand],
    [hill(u, v), C.grassDark],
    [hillTop(u, v), C.grass]
  ];
}

/** `pad`: the share of the canvas left empty on every side (maskable icons keep the art inside the safe zone). */
function render(size, { pad = 0, rounded = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.5 / size / (1 - 2 * pad);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size - pad) / (1 - 2 * pad);
      const v = ((y + 0.5) / size - pad) / (1 - 2 * pad);
      let col = C.sky;
      let alpha = 1;
      if (rounded) {
        const qx = Math.abs(u - 0.5) - 0.5 + 0.22, qy = Math.abs(v - 0.5) - 0.5 + 0.22;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.22;
        alpha = Math.max(0, Math.min(1, 0.5 - d / aa));
      }
      for (const [d, c] of layers(u, v)) {
        const k = Math.max(0, Math.min(1, 0.5 - d / aa));
        if (k > 0) col = col.map((ch, i) => ch * (1 - k) + c[i] * k);
      }
      const o = (y * size + x) * 4;
      buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2]; buf[o + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, buf);
}

writeFileSync(join(outDir, 'icon-192.png'), render(192, { rounded: true }));
writeFileSync(join(outDir, 'icon-512.png'), render(512, { pad: 0.1 })); // maskable: art inside the 80% safe circle
writeFileSync(join(outDir, 'apple-touch-icon.png'), render(180)); // iOS rounds the corners itself; no transparency
writeFileSync(
  join(outDir, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="a"><rect width="100" height="100" rx="22"/></clipPath></defs><g clip-path="url(#a)"><rect width="100" height="100" fill="#8fd3c7"/><ellipse cx="50" cy="106" rx="85" ry="30" fill="#74c2b6"/><circle cx="61.500" cy="40.400" r="24.100" fill="#4f9d91"/><circle cx="61.500" cy="37" r="24.100" fill="#fff"/><circle cx="61.500" cy="37" r="21.500" fill="#f2b93b"/><circle cx="61.500" cy="36" r="20.900" fill="#ffd166"/><path d="M52 36.800l6.300 6.600 13-14.400" fill="none" stroke="#3f3329" stroke-width="6.600" stroke-linecap="round" stroke-linejoin="round"/><g fill="#4f9d91" stroke="#4f9d91" stroke-width="5.2" stroke-linejoin="round" transform="translate(0 3.4)"><ellipse cx="50" cy="78.5" rx="37.5" ry="8"/><path d="M15.5 78.2a24.5 21.2 0 0 1 49 0a24.5 4 0 0 1-49 0z"/></g><g fill="#fff" stroke="#fff" stroke-width="5.2" stroke-linejoin="round"><ellipse cx="50" cy="78.5" rx="37.5" ry="8"/><path d="M15.5 78.2a24.5 21.2 0 0 1 49 0a24.5 4 0 0 1-49 0z"/></g><ellipse cx="50" cy="78.5" rx="37.5" ry="8" fill="#f9e4b7"/><path d="M15.5 78.2a24.5 21.2 0 0 1 49 0a24.5 4 0 0 1-49 0z" fill="#7cc265"/><path d="M15.5 76.4a24.5 19.4 0 0 1 49 0a24.5 4 0 0 1-49 0z" fill="#9bd77a"/></g></svg>\n`.replace(/(\.\d)00/g, '$1')
);
const storeAt = process.argv.indexOf('--store');
if (storeAt > 0 && process.argv[storeAt + 1]) {
  mkdirSync(process.argv[storeAt + 1], { recursive: true });
  writeFileSync(join(process.argv[storeAt + 1], 'icon-1024.png'), render(1024));
}
console.log('icons written to', outDir);
