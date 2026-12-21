// Generates the PWA icons procedurally (no external assets).
// Draws a pastel island with a checkmark star using signed-distance shapes,
// then encodes PNG with node's zlib.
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
  sky: hex('#8fd3c7'), sea: hex('#6cc3d5'), foam: hex('#e9fbff'), sand: hex('#f7e2b0'),
  grass: hex('#9bd77a'), grassDark: hex('#7cc265'), trunk: hex('#b98a5e'), leaf: hex('#5fb86a'),
  star: hex('#ffd166'), check: hex('#ffffff')
};

function sdCircle(px, py, cx, cy, r) { return Math.hypot(px - cx, py - cy) - r; }
function sdEllipse(px, py, cx, cy, rx, ry) { const k = Math.hypot((px - cx) / rx, (py - cy) / ry); return (k - 1) * Math.min(rx, ry); }
function sdSegment(px, py, ax, ay, bx, by, r) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}
function sdStar(px, py, cx, cy, r) {
  // Exact signed distance to a 5-pointed star polygon.
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  let d = Infinity;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    d = Math.min(d, sdSegment(px, py, xi, yi, xj, yj, 0));
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside ? -d : d;
}

function render(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0.12 : 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // normalized coords 0..1 with safe-area padding for maskable
      const u = ((x + 0.5) / size - pad) / (1 - 2 * pad);
      const v = ((y + 0.5) / size - pad) / (1 - 2 * pad);
      const aa = 1.5 / size;
      let col = C.sky;
      let alpha = 1;
      // rounded square background (non maskable gets rounded corners)
      if (!maskable) {
        const qx = Math.abs(u - 0.5) - 0.5 + 0.2, qy = Math.abs(v - 0.5) - 0.5 + 0.2;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.2;
        alpha = Math.max(0, Math.min(1, 0.5 - d / aa));
      }
      const layers = [
        [sdEllipse(u, v, 0.5, 0.72, 0.46, 0.2), C.sea],
        [sdEllipse(u, v, 0.5, 0.68, 0.36, 0.13), C.foam],
        [sdEllipse(u, v, 0.5, 0.66, 0.33, 0.115), C.sand],
        [sdEllipse(u, v, 0.5, 0.62, 0.27, 0.1), C.grass],
        [sdEllipse(u, v, 0.43, 0.64, 0.08, 0.035), C.grassDark],
        [sdSegment(u, v, 0.6, 0.6, 0.64, 0.38, 0.022), C.trunk],
        [sdEllipse(u, v, 0.58, 0.36, 0.1, 0.045), C.leaf],
        [sdEllipse(u, v, 0.69, 0.37, 0.08, 0.04), C.leaf],
        [sdStar(u, v, 0.36, 0.33, 0.17), C.star],
        [Math.min(sdSegment(u, v, 0.29, 0.335, 0.345, 0.385, 0.022), sdSegment(u, v, 0.345, 0.385, 0.43, 0.285, 0.022)), C.check]
      ];
      for (const [d, c] of layers) {
        const k = Math.max(0, Math.min(1, 0.5 - d / aa));
        if (k > 0) col = col.map((ch, i) => ch * (1 - k) + c[i] * k);
      }
      const o = (y * size + x) * 4;
      buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2]; buf[o + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, buf);
}

writeFileSync(join(outDir, 'icon-192.png'), render(192, false));
writeFileSync(join(outDir, 'icon-512.png'), render(512, true));
writeFileSync(join(outDir, 'apple-touch-icon.png'), render(180, true));
writeFileSync(
  join(outDir, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#8fd3c7"/><ellipse cx="50" cy="72" rx="46" ry="20" fill="#6cc3d5"/><ellipse cx="50" cy="66" rx="33" ry="11.5" fill="#f7e2b0"/><ellipse cx="50" cy="62" rx="27" ry="10" fill="#9bd77a"/><path d="M60 60 L64 38" stroke="#b98a5e" stroke-width="4.4" stroke-linecap="round"/><ellipse cx="58" cy="36" rx="10" ry="4.5" fill="#5fb86a"/><ellipse cx="69" cy="37" rx="8" ry="4" fill="#5fb86a"/><path d="M36 17 l4.7 9.6 10.6 1.5 -7.7 7.5 1.8 10.5 -9.4 -5 -9.4 5 1.8 -10.5 -7.7 -7.5 10.6 -1.5z" fill="#ffd166"/><path d="M29 33.5 l5.5 5 8.5 -10" stroke="#fff" stroke-width="4.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`
);
console.log('icons written to', outDir);
