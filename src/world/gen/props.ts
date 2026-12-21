/** Biome prop scattering (trees, rocks, flowers…). Deterministic given the rng. */
import type { Rng } from '../../core/rng';
import type { Vec2 } from '../../core/types';
import { PROP_RADIUS, type PropRule } from './biomes';
import type { IslandData, PropInstance } from './island';
import { innerAt, radiusAt, rectDist, segDist, type Circle } from './shape';

interface Placed {
  x: number;
  z: number;
  r: number;
}

export function placeProps(data: IslandData, reserved: readonly Circle[], rng: Rng): { props: PropInstance[]; patches: Vec2[] } {
  const props: PropInstance[] = [];
  const blockers: Placed[] = [];
  const pier = data.pier;
  const pierEnd = { x: pier.x + pier.dirX * pier.length, z: pier.z + pier.dirZ * pier.length };
  const pierSeg = { ax: pier.x, az: pier.z, bx: pierEnd.x, bz: pierEnd.z };
  const structures = data.structures.filter((s) => s.kind !== 'lanternString');

  const zoneOk = (rule: PropRule, x: number, z: number): boolean => {
    const d = Math.hypot(x, z);
    const th = Math.atan2(z, x);
    const r = radiusAt(data, th);
    const inner = innerAt(data, th);
    switch (rule.zone) {
      case 'inner':
        return d < inner - 1;
      case 'rim':
        return d > inner - 1.5 && d < r - 0.7;
      case 'any':
        return d < r - 1.2;
      case 'pond': {
        if (!data.pond) return false;
        const pd = Math.hypot(x - data.pond.x, z - data.pond.z);
        return pd > data.pond.r + 0.2 && pd < data.pond.r + 1.2;
      }
    }
  };

  const clearOf = (x: number, z: number, rad: number, decorative: boolean): boolean => {
    const pad = decorative ? 0.2 : 0.35;
    for (const q of reserved) {
      if (Math.hypot(x - q.x, z - q.z) < q.r + rad + (decorative ? -0.6 : pad)) return false;
    }
    for (const s of structures) {
      const sr = s.kind === 'house' ? 2.4 : s.kind === 'hut' ? 1.7 : s.kind === 'pier' || s.kind === 'boat' ? 0 : 1.2;
      if (sr > 0 && Math.hypot(x - s.x, z - s.z) < sr + rad + pad) return false;
    }
    if (rectDist(data.decorRect, x, z) < rad + (decorative ? 0.4 : 1.2)) return false;
    if (segDist(pierSeg, x, z) < rad + (decorative ? 1.0 : 1.8)) return false;
    for (const p of data.paths) if (segDist(p, x, z) < rad + (decorative ? 0.65 : 0.95)) return false;
    if (data.pond) {
      const pd = Math.hypot(x - data.pond.x, z - data.pond.z);
      if (pd < data.pond.r + rad + (decorative ? 0.15 : 0.9)) return false;
    }
    return true;
  };

  // Flower/tuft clump centers.
  const patches: Vec2[] = [];
  for (let i = 0; i < 400 && patches.length < 18; i++) {
    const th = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * (innerAt(data, th) - 2);
    const c = { x: Math.cos(th) * rr, z: Math.sin(th) * rr };
    if (!clearOf(c.x, c.z, 0.5, true)) continue;
    if (patches.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 4)) continue;
    patches.push(c);
  }

  for (const rule of data.rules.props) {
    const baseR = PROP_RADIUS[rule.type];
    const decorative = baseR === 0;
    let placed = 0;
    const attempts = rule.count * (decorative ? 6 : 30);
    for (let i = 0; i < attempts && placed < rule.count; i++) {
      let x: number;
      let z: number;
      if (rule.zone === 'pond' && data.pond) {
        const a = rng() * Math.PI * 2;
        const rr = data.pond.r + 0.35 + rng() * 0.8;
        x = data.pond.x + Math.cos(a) * rr;
        z = data.pond.z + Math.sin(a) * rr;
      } else if (rule.clustered && patches.length > 0 && rng() < 0.8) {
        const p = patches[Math.floor(rng() * patches.length)];
        const a = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * 3.2;
        x = p.x + Math.cos(a) * rr;
        z = p.z + Math.sin(a) * rr;
      } else {
        const th = rng() * Math.PI * 2;
        const rr = Math.sqrt(rng()) * radiusAt(data, th);
        x = Math.cos(th) * rr;
        z = Math.sin(th) * rr;
      }
      const scale = rule.scale[0] + rng() * (rule.scale[1] - rule.scale[0]);
      const rad = baseR * scale;
      if (!zoneOk(rule, x, z)) continue;
      if (!clearOf(x, z, rad, decorative)) continue;
      if (decorative) {
        let hit = false;
        for (const b of blockers) {
          if (Math.hypot(b.x - x, b.z - z) < b.r * 0.8) {
            hit = true;
            break;
          }
        }
        if (hit) continue;
      } else {
        let hit = false;
        const spacing = rule.type === 'lantern' ? 3 : 0.85;
        for (const b of blockers) {
          if (Math.hypot(b.x - x, b.z - z) < b.r + rad + spacing) {
            hit = true;
            break;
          }
        }
        if (hit) continue;
        blockers.push({ x, z, r: rad });
      }
      props.push({ type: rule.type, x, z, rot: rng() * Math.PI * 2, scale, tint: rng() });
      placed++;
    }
  }
  return { props, patches };
}
