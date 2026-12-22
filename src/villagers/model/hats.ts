/** Villager hats, sculpted to sit on each species' head. OWNER: villagers. Head-local coordinates. */
import type { AvatarStyle } from '../../core/types';
import { primitives as G } from '../../avatar';
import type { Ctx } from './blueprint';
import type { VPart } from './rig';
import { ball, cached, keyOf, leaf, loft, mixHex, orb, shadeHex, type Ring, type V3 } from './shapes';
import type { SpeciesKit } from './species';

type HeadPart = Omit<VPart, 'skin' | 'at'>;

interface Fit {
  /** Rim height and the head's half-widths there. */
  y: number;
  rx: number;
  rz: number;
  /** Top of the skull. */
  top: number;
  k: number;
}

function fit(c: Ctx, kit: SpeciesKit): Fit {
  const [hx, hy, hz] = c.headR;
  const q = Math.sqrt(Math.max(0.05, 1 - kit.hat.y * kit.hat.y));
  return { y: hy * kit.hat.y, rx: hx * q * (kit.hat.r / 0.8), rz: hz * q * (kit.hat.r / 0.8), top: hy, k: (hx / 0.29) * (kit.hat.r / 0.8) };
}

/** A cap of cloth following the skull from the rim up, `out` metres off it, rising `lift` above the crown. */
function dome(f: Fit, out: number, lift = 0, rows = 6, from = 0): Ring[] {
  const rings: Ring[] = [];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    const a = u * Math.PI * 0.5;
    rings.push({ y: f.y + from + (f.top + lift + out - f.y - from) * Math.sin(a), rx: (f.rx + out) * Math.cos(a) + 0.001, rz: (f.rz + out) * Math.cos(a) + 0.001 });
  }
  return rings;
}

const flower = (r: number) => cached(keyOf('flower', r), () => orb(r, r * 0.6, r, { w: 10, h: 6, shape: (x, _y, z) => 1 + 0.28 * Math.cos(Math.atan2(z, x) * 5) }));

export function hatParts(style: AvatarStyle<'hat'> | null, c: Ctx, kit: SpeciesKit): HeadPart[] {
  const f = fit(c, kit);
  const col = c.pal.hat;
  const dark = shadeHex(col, 0.16);
  const light = mixHex(col, '#ffffff', 0.4);
  const k = f.k;
  switch (style) {
    case 'beanie':
      return [
        { geo: loft(dome(f, 0.014, 0.03, 7), { seg: 16, capBottom: false, tone: (az) => 1 - 0.06 * (0.5 + 0.5 * Math.sin(az * 12)) }), color: col },
        { geo: G.torus(1, 0.11), color: light, pos: [0, f.y + 0.012, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx + 0.016, f.rz + 0.016, 0.24] },
        { geo: cached('pom', () => orb(0.055, 0.052, 0.055, { w: 10, h: 8, shape: (x, y, z) => 1 + 0.07 * Math.sin(x * 11) * Math.sin(y * 9 + z * 8) })), color: c.pal.white, pos: [0, f.top + 0.075, 0], scl: k }
      ];
    case 'cap':
      return [
        { geo: loft(dome(f, 0.012, 0.012, 6, 0.01), { seg: 16, capBottom: false }), color: col, paint: (x, _y, z) => (Math.abs(Math.atan2(x, z) % (Math.PI / 3)) < 0.03 ? dark : undefined) },
        { geo: cached('visor', () => orb(0.15, 0.012, 0.13, { w: 14, h: 5, shape: (_x, _y, z) => (z < 0 ? 0.25 : 1) })), color: dark, pos: [0, f.y + 0.022, f.rz * 0.9], rot: [0.16, 0, 0], scl: [k * 1.04, 1, k] },
        { geo: ball(0.02, 0.012, 0.02, 8, 5), color: c.pal.white, pos: [0, f.top + 0.026, 0] }
      ];
    case 'strawHat': {
      const straw = '#f1d58c';
      const brim: Ring[] = [];
      for (let i = 0; i <= 5; i++) {
        const u = i / 5;
        brim.push({ y: f.y + 0.03 - 0.022 * u * u, rx: f.rx + 0.01 + 0.125 * k * u, rz: f.rz + 0.01 + 0.125 * k * u });
      }
      return [
        { geo: loft(brim, { seg: 20, capTop: false, capBottom: false, bump: (az, t) => 0.008 * Math.sin(az * 5) * t, tone: (az, t) => 1 - 0.07 * (0.5 + 0.5 * Math.sin(t * 40)) - 0.04 * Math.sin(az * 20) }), color: straw },
        { geo: loft(dome(f, 0.014, 0.03, 6, 0.02), { seg: 16, capBottom: false, tone: (_az, t) => 1 - 0.06 * (0.5 + 0.5 * Math.sin(t * 30)) }), color: straw },
        { geo: G.torus(1, 0.07), color: col, pos: [0, f.y + 0.048, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx + 0.012, f.rz + 0.012, 0.3] }
      ];
    }
    case 'bucketHat': {
      const brim: Ring[] = [];
      for (let i = 0; i <= 4; i++) {
        const u = i / 4;
        brim.push({ y: f.y + 0.03 - 0.04 * k * u, rx: f.rx + 0.008 + 0.075 * k * u, rz: f.rz + 0.008 + 0.075 * k * u });
      }
      return [
        { geo: loft(brim, { seg: 18, capTop: false, capBottom: false }), color: col },
        { geo: loft([{ y: f.y + 0.025, rx: f.rx + 0.01, rz: f.rz + 0.01 }, { y: f.top + 0.03, rx: f.rx * 0.8, rz: f.rz * 0.8 }, { y: f.top + 0.045, rx: f.rx * 0.62, rz: f.rz * 0.62 }], { seg: 18, capBottom: false }), color: col },
        { geo: G.torus(1, 0.05), color: light, pos: [0, f.y + 0.04, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx + 0.012, f.rz + 0.012, 0.3] }
      ];
    }
    case 'beret':
      return [
        { geo: cached('beret', () => orb(0.27, 0.075, 0.26, { w: 16, h: 8, shape: (_x, y) => (y < -0.2 ? 0.74 : 1) })), color: col, pos: [0.05 * k, f.top + 0.012, -0.01], rot: [0.08, 0, -0.26], scl: k },
        { geo: G.cyl(0.008, 0.01, 0.045, 6), color: dark, pos: [0.07 * k, f.top + 0.085 * k, -0.01], rot: [0, 0, -0.3] }
      ];
    case 'flowerCrown': {
      const out: HeadPart[] = [{ geo: G.torus(1, 0.075), color: '#7cbf72', pos: [0, f.y + 0.02, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx + 0.006, f.rz + 0.006, 0.3] }];
      const cols = [col, c.pal.white, mixHex(col, '#ffd166', 0.6), col, c.pal.pink, c.pal.white, mixHex(col, '#b9a7d6', 0.6)];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const p: V3 = [Math.sin(a) * (f.rx + 0.022), f.y + 0.03, Math.cos(a) * (f.rz + 0.022)];
        out.push({ geo: flower(0.042), color: cols[i], pos: p, rot: [Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9], scl: i % 2 ? 0.85 : 1.05 });
        out.push({ geo: ball(0.016, 0.014, 0.016, 7, 5), color: '#ffd166', pos: [p[0] * 1.07, p[1] + 0.012, p[2] * 1.07] });
      }
      return out;
    }
    case 'bow': {
      const wing = cached('bowwing', () => orb(0.085, 0.06, 0.035, { w: 10, h: 8, shape: (x) => 0.45 + 0.6 * Math.abs(x) }));
      const at: V3 = [0.13 * k, f.top - 0.005, 0.07];
      return [
        { geo: wing, color: col, pos: [at[0] - 0.062, at[1], at[2]], rot: [0, 0, 0.35], paint: (_x, _y, _z, lx) => (Math.abs(lx) < 0.03 ? dark : undefined) },
        { geo: wing, color: col, pos: [at[0] + 0.062, at[1] - 0.018, at[2]], rot: [0, 0, -0.5], paint: (_x, _y, _z, lx) => (Math.abs(lx) < 0.03 ? dark : undefined) },
        { geo: ball(0.03, 0.032, 0.03, 8, 6), color: light, pos: [at[0], at[1] - 0.008, at[2] + 0.006] }
      ];
    }
    case 'headband':
      return [{ geo: G.torus(1, 0.055), color: col, pos: [0, f.y * 0.55, 0.012], rot: [Math.PI / 2 - 0.22, 0, 0], scl: [c.headR[0] * 0.985, c.headR[2] * 0.985, 0.42], paint: (x) => (Math.abs(x) < 0.02 ? light : undefined) }];
    case 'wizard': {
      const cone: Ring[] = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        cone.push({ y: f.y + 0.03 + 0.4 * k * u, rx: (f.rx + 0.012) * (1 - u) * (1 - 0.25 * u) + 0.004, rz: (f.rz + 0.012) * (1 - u) * (1 - 0.25 * u) + 0.004, cx: 0.09 * k * u * u, cz: -0.1 * k * u * u });
      }
      const brim: Ring[] = [];
      for (let i = 0; i <= 4; i++) {
        const u = i / 4;
        brim.push({ y: f.y + 0.03 - 0.02 * u, rx: f.rx + 0.01 + 0.16 * k * u, rz: f.rz + 0.01 + 0.16 * k * u });
      }
      return [
        { geo: loft(cone, { seg: 16, capBottom: false, tone: (az, t) => 1 - 0.08 * (0.5 + 0.5 * Math.sin(t * 22 + az)) }), color: col },
        { geo: loft(brim, { seg: 18, capTop: false, capBottom: false, bump: (az, t) => 0.01 * Math.sin(az * 4) * t }), color: col },
        { geo: G.torus(1, 0.06), color: '#f5c542', pos: [0, f.y + 0.05, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx + 0.006, f.rz + 0.006, 0.3] },
        { geo: cached('hatstar', () => orb(0.03, 0.03, 0.012, { w: 10, h: 5, shape: (x, y) => 0.55 + 0.6 * Math.pow(Math.abs(Math.cos(Math.atan2(y, x) * 2.5)), 2) })), color: '#f5c542', pos: [0.02, f.y + 0.17 * k, f.rz * 0.62] }
      ];
    }
    case 'crown': {
      const out: HeadPart[] = [{ geo: loft([{ y: f.top - 0.035, rx: 0.1 * k, rz: 0.1 * k }, { y: f.top + 0.05, rx: 0.115 * k, rz: 0.115 * k }], { seg: 14, capTop: false }), color: col }];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        out.push({ geo: G.cone(0.03 * k, 0.06 * k, 6), color: col, pos: [Math.sin(a) * 0.108 * k, f.top + 0.075, Math.cos(a) * 0.108 * k] });
        out.push({ geo: ball(0.013), color: i % 2 ? '#e8456f' : '#6fd3e8', pos: [Math.sin(a) * 0.118 * k, f.top + 0.012, Math.cos(a) * 0.118 * k] });
      }
      return out;
    }
    case 'chefHat': {
      const out: HeadPart[] = [{ geo: loft([{ y: f.y + 0.01, rx: f.rx + 0.006, rz: f.rz + 0.006 }, { y: f.top + 0.07, rx: f.rx * 0.9, rz: f.rz * 0.9 }], { seg: 16, capBottom: false, tone: (az) => 1 - 0.05 * (0.5 + 0.5 * Math.sin(az * 14)) }), color: c.pal.white }];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        out.push({ geo: ball(0.105, 0.095, 0.105, 10, 8), color: c.pal.white, pos: [Math.sin(a) * 0.1 * k, f.top + 0.12, Math.cos(a) * 0.1 * k], scl: k });
      }
      out.push({ geo: ball(0.12, 0.1, 0.12, 10, 8), color: c.pal.white, pos: [0, f.top + 0.16, 0], scl: k });
      return out;
    }
    case 'topHat':
      return [
        { geo: loft([{ y: f.y + 0.035, rx: f.rx * 0.82, rz: f.rz * 0.82 }, { y: f.top + 0.2 * k, rx: f.rx * 0.9, rz: f.rz * 0.9 }], { seg: 18, capBottom: false }), color: col },
        { geo: loft([{ y: f.y + 0.03, rx: f.rx * 0.8, rz: f.rz * 0.8 }, { y: f.y + 0.022, rx: f.rx + 0.07 * k, rz: f.rz + 0.07 * k }, { y: f.y + 0.036, rx: f.rx + 0.085 * k, rz: f.rz + 0.085 * k }], { seg: 18, capTop: false, capBottom: false }), color: col },
        { geo: G.torus(1, 0.05), color: c.pal.pink, pos: [0, f.y + 0.07, 0], rot: [Math.PI / 2, 0, 0], scl: [f.rx * 0.84, f.rz * 0.84, 0.5] }
      ];
    case 'hood': {
      // A hood that frames the face: open at the front, pooling at the neck.
      const [hx, hy, hz] = c.headR;
      const rings: Ring[] = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const y = -hy * 0.95 + (hy * 2.03 - 0.0) * u;
        const q = Math.sqrt(Math.max(0.02, 1 - Math.pow((y - 0.02) / (hy + 0.03), 2)));
        rings.push({ y, rx: (hx + 0.024) * q, rz: (hz + 0.03) * q, cz: -0.012 });
      }
      return [
        { geo: loft(rings, { seg: 20, gap: 2.0, capTop: false, capBottom: false, tone: (az) => 1 - 0.1 * Math.pow(Math.abs(Math.cos(az / 2)), 6) }), color: col },
        { geo: cached('hoodtip', () => leaf({ h: 0.09, width: (t) => 0.05 * (1 - t), thick: (t) => 0.045 * (1 - t), rows: 4, seg: 8 })), color: col, pos: [0, hy * 0.86, -hz * 0.5], rot: [-0.9, 0, 0] }
      ];
    }
    case 'bunnyEars':
    case 'catEars': {
      const band: HeadPart = { geo: G.torus(1, 0.045), color: col, pos: [0, f.y * 0.5, 0.01], rot: [Math.PI / 2 - 0.2, 0, 0], scl: [c.headR[0] * 0.985, c.headR[2] * 0.985, 0.42] };
      const e = style === 'bunnyEars' ? leaf({ h: 0.2, width: (t) => 0.018 + 0.03 * Math.sin(Math.PI * t), thick: () => 0.014 }) : leaf({ h: 0.1, width: (t) => 0.06 * (1 - t), thick: (t) => 0.02 * (1 - t) + 0.004 });
      return [band, { geo: e, color: col, pos: [0.1, f.top - 0.02, 0], rot: [0, 0, -0.2], sym: true }];
    }
    default:
      return [];
  }
}

/** Birthday: a striped party hat replaces the usual one for the day. */
export function partyHat(c: Ctx, kit: SpeciesKit): HeadPart[] {
  const f = fit(c, kit);
  const k = f.k;
  const rings: Ring[] = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    rings.push({ y: f.top - 0.04 + 0.32 * k * u, rx: 0.12 * k * (1 - u) + 0.003, rz: 0.12 * k * (1 - u) + 0.003 });
  }
  return [
    { geo: loft(rings, { seg: 14, capBottom: false }), color: '#f28bb0', pos: [0.02, 0, 0], rot: [0, 0, -0.1], paint: (x, y, z) => (Math.sin(Math.atan2(x, z) * 3 + y * 40) > 0.2 ? '#fff4c2' : undefined) },
    { geo: G.torus(1, 0.12), color: c.pal.white, pos: [0.02, f.top - 0.03, 0], rot: [Math.PI / 2, 0, 0], scl: [0.118 * k, 0.118 * k, 0.12] },
    { geo: ball(0.036), color: '#f5c542', pos: [0.05, f.top + 0.285 * k, 0] }
  ];
}
