/** Accessories and hand props that make each villager their own person. OWNER: villagers. */
import { primitives as G } from '../../avatar';
import type { Ctx } from './blueprint';
import { ball, box, cached, leaf, loft, mixHex, orb, shadeHex, tube, type Ring, type V3 } from './shapes';
import type { SpeciesKit } from './species';

export type Extra =
  | { kind: 'glasses'; color?: string; round?: boolean }
  | { kind: 'scarf'; color?: string; stripe?: string }
  | { kind: 'satchel'; color?: string }
  | { kind: 'flower'; color?: string }
  | { kind: 'bandana'; color?: string }
  | { kind: 'pack'; color: string }
  | { kind: 'ring'; color?: string; stripe?: string }
  | { kind: 'bowtie'; color?: string }
  | { kind: 'necklace'; color?: string }
  | { kind: 'cape'; color?: string; lining?: string }
  | { kind: 'belt'; color?: string }
  | { kind: 'earmuffs'; color?: string }
  | { kind: 'whistle' }
  | { kind: 'pencil' };

export type PropKind = 'can' | 'rod' | 'book' | 'clipboard' | 'whisk' | 'brush';

export function extraParts(e: Extra, c: Ctx, _kit: SpeciesKit): void {
  const { f, pal } = c;
  // Chins sit low on these bodies: things worn at the neck ride on the shoulders, wide enough to show.
  const neckY = f.shoulderY + 0.004;
  const nr = c.rx(neckY) + c.cloth(neckY - 0.03) + 0.012;
  switch (e.kind) {
    case 'glasses': {
      const col = e.color ?? '#4a3a33';
      const s = c.b.head;
      const ex = c.eyeAt.x;
      const ey = c.eyeAt.y;
      const z = c.headZ(ex, ey) + 0.012;
      const r = (e.round ? 0.058 : 0.052) * s;
      c.head({ geo: G.torus(1, 0.1), color: col, pos: [ex, ey + 0.002, z], rot: [0, 0.22, 0], scl: [r, r * (e.round ? 1 : 0.86), r * 0.6], sym: true });
      c.head({ geo: G.cyl(0.006, 0.006, ex * 2 - r * 1.7, 6), color: col, pos: [0, ey + 0.01, z + 0.006], rot: [0, 0, Math.PI / 2] });
      // Arms run back along the temples.
      c.head({ geo: G.cyl(0.005, 0.005, 0.16 * s, 5), color: col, pos: [ex + r + 0.03 * s, ey + 0.004, z - 0.085 * s], rot: [Math.PI / 2, 0, -0.42], sym: true });
      break;
    }
    case 'scarf': {
      const col = e.color ?? pal.top;
      const st = e.stripe ?? mixHex(col, '#ffffff', 0.5);
      c.add({ geo: G.torus(1, 0.26), color: col, pos: [0, neckY, c.cz(neckY)], rot: [Math.PI / 2, 0, 0], scl: [nr + 0.02, nr * 0.9 + 0.02, 0.2], paint: (x, _y, z) => (Math.sin(Math.atan2(x, z) * 9) > 0.55 ? st : undefined), skin: 'spine' });
      c.add({
        geo: cached('scarftail', () => leaf({ h: 0.17, width: () => 0.038, thick: () => 0.012, rows: 5, seg: 8 })),
        color: col,
        pos: [nr * 0.55, neckY - 0.01, nr * 0.75 + c.cz(neckY)],
        rot: [0.12, 0, Math.PI + 0.12],
        paint: (_x, y) => (Math.floor((neckY - y) / 0.03) % 2 === 1 ? st : undefined),
        skin: 'spine'
      });
      break;
    }
    case 'bandana': {
      const col = e.color ?? pal.top;
      c.add({ geo: G.torus(1, 0.2), color: col, pos: [0, neckY - 0.005, c.cz(neckY)], rot: [Math.PI / 2, 0, 0], scl: [nr + 0.012, nr * 0.9 + 0.012, 0.14], skin: 'spine' });
      c.add({ geo: cached('bandana', () => leaf({ h: 0.1, width: (t) => 0.085 * (1 - t), thick: () => 0.01, rows: 4, seg: 8 })), color: col, pos: [0, neckY - 0.005, nr * 0.86 + c.cz(neckY) + 0.012], rot: [0.2, 0, Math.PI], paint: (_x, _y, _z, lx, ly) => (Math.hypot(lx % 0.04, (ly % 0.04) - 0.02) < 0.008 ? '#ffffff' : undefined), skin: 'spine' });
      break;
    }
    case 'bowtie': {
      const col = e.color ?? pal.trim;
      const z = c.rz(neckY - 0.02) + c.cz(neckY) + 0.02;
      const wing = cached('tiewing', () => orb(0.042, 0.03, 0.016, { w: 8, h: 6, shape: (x) => 0.5 + 0.55 * Math.abs(x) }));
      c.add({ geo: wing, color: col, pos: [0.036, neckY - 0.022, z], skin: 'spine', sym: true });
      c.add({ geo: ball(0.016), color: shadeHex(col, 0.15), pos: [0, neckY - 0.022, z + 0.004], skin: 'spine' });
      break;
    }
    case 'necklace': {
      const col = e.color ?? '#f5c542';
      c.add({ geo: G.torus(1, 0.05), color: col, pos: [0, neckY - 0.022, c.cz(neckY) + 0.004], rot: [Math.PI / 2 + 0.28, 0, 0], scl: [nr + 0.01, nr * 0.9 + 0.012, 0.2], skin: 'spine' });
      c.add({ geo: ball(0.02, 0.024, 0.014, 7, 6), color: '#6fd3e8', pos: [0, neckY - 0.058, c.rz(neckY - 0.05) + c.cz(neckY) + 0.02], skin: 'spine' });
      break;
    }
    case 'satchel': {
      const col = e.color ?? '#a9794f';
      const y = f.hipY + 0.07;
      const x = -(c.rx(y) + c.cloth(y) + 0.03);
      // The strap crosses from the left shoulder to the bag on the right hip.
      const top: V3 = [c.rx(f.shoulderY) * 0.55, f.shoulderY + 0.045, 0];
      const pts: V3[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const u = 0.5 + 0.5 * Math.cos(a);
        const yy = y + (top[1] - y) * u;
        const w = c.rx(yy) + c.cloth(yy) + 0.008;
        const xx = x * 0.9 + (top[0] - x * 0.9) * u;
        pts.push([xx, yy, Math.sin(a) * Math.sqrt(Math.max(0.0004, w * w * 0.81 - Math.min(w * w * 0.8, xx * xx * 0.6))) + c.cz(yy)]);
      }
      c.add({ geo: tube(pts.slice(0, 8), () => 0.009, { seg: 5, steps: 20 }), color: shadeHex(col, 0.18), skin: c.skin.body });
      c.add({ geo: G.rbox(0.07, 0.1, 0.12), color: col, pos: [x, y, 0.01], rot: [0, 0, 0.12], skin: c.skin.body });
      c.add({ geo: G.rbox(0.076, 0.05, 0.126), color: shadeHex(col, 0.14), pos: [x - 0.002, y + 0.03, 0.01], rot: [0, 0, 0.12], skin: c.skin.body });
      c.add({ geo: ball(0.012), color: '#f5c542', pos: [x - 0.04, y + 0.006, 0.01], skin: c.skin.body });
      break;
    }
    case 'pack': {
      // A traveller's pack with a bedroll that shows from the front.
      const y = f.hipY + c.b.torsoH * 0.55;
      const z = -(c.rz(y) + c.cloth(y) + 0.075);
      c.add({ geo: G.rbox(0.3, 0.3, 0.17), color: e.color, pos: [0, y, z], skin: 'spine' });
      c.add({ geo: G.rbox(0.2, 0.12, 0.06), color: shadeHex(e.color, 0.16), pos: [0, y - 0.04, z - 0.09], skin: 'spine' });
      c.add({ geo: G.capsule(0.07, 0.42), color: '#fdf6e9', pos: [0, y + 0.2, z + 0.01], rot: [0, 0, Math.PI / 2], paint: (x) => (Math.abs(Math.abs(x) - 0.15) < 0.022 ? '#8a6247' : undefined), skin: 'spine' });
      for (const s of [-1, 1]) c.add({ geo: G.torus(1, 0.09), color: shadeHex(e.color, 0.2), pos: [s * c.rx(y) * 0.62, y + 0.03, 0], rot: [0, Math.PI / 2, 0], scl: [c.rz(y) + c.cloth(y) + 0.03, c.b.torsoH * 0.42, 0.1], skin: 'spine' });
      break;
    }
    case 'ring': {
      // A swim ring worn round the middle.
      const col = e.color ?? '#ff8f6b';
      const st = e.stripe ?? '#ffffff';
      const y = f.hipY + c.b.torsoH * 0.3;
      const r = c.rx(y) + 0.045;
      c.add({ geo: cached('swimring', () => G.torus(1, 0.34).clone()), color: col, pos: [0, y, c.cz(y)], rot: [Math.PI / 2, 0, 0], scl: [r, r * 0.92, 0.19], paint: (x, _y, z) => (Math.sin(Math.atan2(x, z) * 4) > 0.3 ? st : undefined), skin: c.skin.body });
      break;
    }
    case 'cape': {
      const col = e.color ?? pal.top;
      const lining = e.lining ?? shadeHex(col, 0.2);
      const rings: Ring[] = [];
      const y1 = f.shoulderY + 0.05;
      const y0 = f.hipY - 0.02;
      for (let i = 0; i <= 6; i++) {
        const u = i / 6;
        const y = y1 + (y0 - y1) * u;
        const r = c.rx(Math.max(y, f.hipY + 0.05)) + c.cloth(y) + 0.02 + 0.05 * u;
        rings.push({ y, rx: r, rz: r * 0.95, cz: -0.02 * u });
      }
      c.add({ geo: loft(rings, { seg: 16, gap: Math.PI * 1.02, capTop: false, capBottom: false, bump: (az, t) => 0.01 * Math.sin(az * 7) * t, tone: (az, t) => 1 - 0.1 * t * (0.5 + 0.5 * Math.sin(az * 7 + 1)) }), color: col, paint: (_x, y) => (y < y0 + 0.03 ? lining : undefined), skin: c.skin.body });
      c.add({ geo: ball(0.02), color: '#f5c542', pos: [0, y1 - 0.02, c.rz(y1 - 0.03) + c.cz(y1) + 0.022], skin: 'spine' });
      break;
    }
    case 'belt': {
      const col = e.color ?? '#8a6247';
      const y = f.hipY + 0.085;
      const r = c.rx(y) + c.cloth(y) + 0.006;
      c.add({ geo: G.torus(1, 0.09), color: col, pos: [0, y, c.cz(y)], rot: [Math.PI / 2, 0, 0], scl: [r, r * 0.9, 0.2], skin: c.skin.body });
      c.add({ geo: G.rbox(0.07, 0.07, 0.04), color: shadeHex(col, -0.15), pos: [r * 0.75, y - 0.03, r * 0.55], rot: [0, 0.9, 0], skin: c.skin.body });
      c.add({ geo: G.rbox(0.035, 0.04, 0.02), color: '#f5c542', pos: [0, y, r * 0.9 + c.cz(y) + 0.008], skin: c.skin.body });
      break;
    }
    case 'flower': {
      const col = e.color ?? '#f7a8c4';
      const s = c.b.head;
      const at: V3 = [0.2 * s, 0.14 * s, 0.14 * s];
      c.head({ geo: cached('earflower', () => orb(0.05, 0.022, 0.05, { w: 10, h: 5, shape: (x, _y, z) => 1 + 0.3 * Math.cos(Math.atan2(z, x) * 5) })), color: col, pos: at, rot: [1.1, 0, -0.6] });
      c.head({ geo: ball(0.018), color: '#ffd166', pos: [at[0] + 0.012, at[1] + 0.006, at[2] + 0.018] });
      break;
    }
    case 'earmuffs': {
      const col = e.color ?? pal.trim;
      const [hx, hy] = c.headR;
      c.head({ geo: ball(0.07, 0.075, 0.05, 10, 8), color: col, pos: [hx * 0.98, -0.01, 0], rot: [0, Math.PI / 2, 0], sym: true });
      c.head({ geo: G.torus(1, 0.03, Math.PI), color: shadeHex(col, 0.25), pos: [0, 0, 0], scl: [hx * 1.0, hy * 1.04, 0.3] });
      break;
    }
    case 'whistle': {
      const z = c.rz(neckY - 0.06) + c.cz(neckY) + c.cloth(neckY - 0.06) + 0.014;
      c.add({ geo: G.torus(1, 0.03), color: '#4a3a33', pos: [0, neckY - 0.03, c.cz(neckY) + 0.004], rot: [Math.PI / 2 + 0.3, 0, 0], scl: [nr + 0.008, nr * 0.9 + 0.012, 0.2], skin: 'spine' });
      c.add({ geo: G.rbox(0.045, 0.024, 0.02), color: '#f5c542', pos: [0, neckY - 0.085, z], skin: 'spine' });
      break;
    }
    case 'pencil': {
      const s = c.b.head;
      c.head({ geo: G.cyl(0.009, 0.009, 0.14, 6), color: '#f5c542', pos: [0.27 * s, 0.1 * s, 0.02], rot: [1.25, 0, -0.2] });
      c.head({ geo: G.cone(0.009, 0.024, 6), color: '#e9c9a0', pos: [0.262 * s, 0.123 * s, 0.096], rot: [1.25, 0, -0.2] });
      break;
    }
    default:
  }
}

/** Something to hold, authored around the hand it belongs to; hidden by scaling its bone until an activity shows it. */
export function propParts(kind: PropKind, c: Ctx, bone: 'prop' | 'propB'): void {
  const right = bone === 'prop';
  const at: V3 = [right ? -c.handX : c.handX, c.f.handY, 0.014];
  const add = (geo: Parameters<Ctx['add']>[0]['geo'], color: string, pos: V3, rot?: V3, scl?: V3 | number, paint?: Parameters<Ctx['add']>[0]['paint']) => c.add({ geo, color, at, pos, rot, scl, paint, skin: bone });
  switch (kind) {
    case 'can': {
      const col = '#6fb7c9';
      add(G.cyl(0.05, 0.058, 0.09, 12), col, [0, -0.04, 0.05]);
      add(G.torus(0.045, 0.008, Math.PI), shadeHex(col, 0.2), [0, 0.012, 0.05], [0, Math.PI / 2, 0]);
      add(tube([[0, -0.06, 0.1], [0, -0.03, 0.15], [0, 0.0, 0.19]], () => 0.012, { seg: 6, steps: 4 }), col, [0, 0, 0]);
      add(G.cyl(0.026, 0.014, 0.02, 8), shadeHex(col, 0.2), [0, 0.006, 0.197], [0.9, 0, 0]);
      break;
    }
    case 'rod': {
      add(G.cyl(0.006, 0.011, 0.86, 6), '#a9794f', [0, 0.22, 0.3], [0.95, 0, 0]);
      add(G.cyl(0.014, 0.014, 0.1, 6), '#4a3a33', [0, -0.006, -0.01], [0.95, 0, 0]);
      add(G.cyl(0.0022, 0.0022, 0.5, 4), '#f6efe6', [0, 0.22, 0.652]);
      add(ball(0.022), '#e8456f', [0, -0.04, 0.652], undefined, undefined, (_x, y) => (y > c.f.handY - 0.04 ? '#fffaf2' : undefined));
      break;
    }
    case 'book': {
      const cover = mixHex(c.pal.top, '#7a4f3a', 0.4);
      const x = right ? 0.07 : -0.07;
      add(box(0.2, 0.012, 0.14), cover, [x, 0.02, 0.05], [0.9, 0, 0]);
      add(box(0.088, 0.016, 0.125), '#fffaf2', [x - 0.048, 0.03, 0.058], [0.9, 0, 0.12]);
      add(box(0.088, 0.016, 0.125), '#fffaf2', [x + 0.048, 0.03, 0.058], [0.9, 0, -0.12]);
      break;
    }
    case 'clipboard': {
      const x = right ? 0.05 : -0.05;
      add(box(0.13, 0.17, 0.012), '#b98a5e', [x, 0.05, 0.05], [-0.5, 0, 0]);
      add(box(0.108, 0.135, 0.008), '#fffaf2', [x, 0.047, 0.058], [-0.5, 0, 0], undefined, (_x, y) => (Math.floor(y / 0.022) % 2 === 0 ? '#d9e6ef' : undefined));
      add(box(0.05, 0.018, 0.02), '#9aa0a6', [x, 0.12, 0.022], [-0.5, 0, 0]);
      break;
    }
    case 'whisk': {
      add(G.cyl(0.008, 0.008, 0.12, 6), '#a9794f', [0, 0.04, 0.03], [0.5, 0, 0]);
      add(orb(0.03, 0.05, 0.03, { w: 8, h: 6 }), '#d9dde2', [0, 0.115, 0.07], [0.5, 0, 0]);
      break;
    }
    case 'brush':
    default: {
      add(G.cyl(0.007, 0.007, 0.16, 6), '#a9794f', [0, 0.05, 0.03], [0.4, 0, 0]);
      add(orb(0.014, 0.03, 0.014, { w: 7, h: 6 }), '#e8456f', [0, 0.14, 0.066], [0.4, 0, 0]);
      break;
    }
  }
}
