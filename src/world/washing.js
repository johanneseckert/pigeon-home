import { V } from './kit.js';
import { FLAG } from './material.js';
import { Cloth } from './mover.js';

export const LINEN = [[0.8, 0.78, 0.74], [0.78, 0.74, 0.66], [0.62, 0.7, 0.78], [0.8, 0.62, 0.55], [0.66, 0.2, 0.14], [0.2, 0.34, 0.5], [0.82, 0.7, 0.36]];

/** Registers a hanging sheet as a soft wall: it bulges where the bird hits it, holds, then swings back. */
export function drape(L, cloth, { x, y0, y1, u }) {
  const c = L.tag(L.cloths, { x, y0, y1, u, press: 0, v: 0.5, a: 0, va: 0, held: false, side: 0 });
  L.add({ update(dt) { if (c.press) { c.a += (c.press - c.a) * Math.min(1, dt * 22); c.va = c.press * 3; } else { c.va += (-c.a * 46 - c.va * 2.6) * dt; c.a += c.va * dt; } c.press = 0; cloth.hit.set(c.u, c.v, c.a, 0.4); } });
  return c;
}

/**
 * A washing line strung front to back across the flight path. The only way past is over it.
 * x is where it crosses the flight plane, y the surface it stands on, h the height of the line.
 * Negative slant swings the far end back towards the bird, so the sheet faces the lens as you approach.
 */
export function washline(k, L, W, { x, y, h, slant = -0.42, front = 1.45, back = 1.75, foot = 0, hem = 0.14, wide = k.R() < 0.55 }) {
  const D = V(slant, 0, -1).normalize(), s = -D.z, t0 = -front / s, t1 = back / s, top = y + h, at = (t, dy = 0) => V(x + D.x * t, top + dy, D.z * t), wood = { tint: [0.54, 0.48, 0.42] };
  for (const t of [t0, t1]) { const p = at(t); k.beam(V(p.x, y - foot, p.z), V(p.x, top + 0.1, p.z), 0.075, 0.075, wood); k.beam(at(t, 0.02).addScaledVector(V(1, 0, 0), -0.24), at(t, 0.02).addScaledVector(V(1, 0, 0), 0.24), 0.045, 0.055, wood); }
  k.cable(at(t0), at(t1), 0.02, 0.006, { m: 'plankpale', tint: [0.75, 0.7, 0.62] });
  const peg = (t) => { const p = at(t); k.box(p.x - 0.008, top - 0.05, p.z - 0.012, p.x + 0.008, top + 0.035, p.z + 0.012, { m: 'plankpale', tint: k.shade([0.62, 0.54, 0.42], 0.2), flag: FLAG.flat }); };
  const put = (a, w, o) => { const p = at(a, -0.004), len = o.h ?? h - hem; for (let q = 0; q <= Math.max(1, Math.round(w / 0.8)); q++) peg(a + 0.03 + ((w - 0.06) * q) / Math.max(1, Math.round(w / 0.8))); return new Cloth(W, { x: p.x, y: p.y, z: p.z, dir: [D.x, 0, D.z], w, h: len, thick: 0.1, seed: k.rand(1, 40), c1: k.pick(LINEN), c2: k.pick(LINEN), pat: [k.R() < 0.45 ? 1 + Math.floor(k.R() * 3) : 0, k.rand(3.5, 9)], ...o }); };
  const w = wide ? t1 - t0 - 0.3 : 1.9, a = wide ? t0 + 0.15 : -0.95, main = put(a, w, {});
  if (!wide) { const sh = k.R() < 0.6; put(-1.42, 0.42, { h: k.rand(0.5, 0.75), nu: 16, nv: 14 }); put(1.0, sh ? 0.74 : 0.62, { h: k.rand(0.7, 0.95), shape: sh ? 1 : 0, nu: 20, nv: 16 }); }
  drape(L, main, { x, y0: y + hem, y1: top, u: -a / w }); L.perch(x - 0.22, x + 0.22, top + 0.012);
  return { top, spots: [0, 1, 2, 3, 4, 5].map((i) => { const p = at(0.75 - i * 0.36); return { x: p.x, y: top + 0.012, z: p.z }; }) };
}
