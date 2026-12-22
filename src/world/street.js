import * as THREE from 'three';
import { COMMON, NOISE, LIGHT, OUT } from '../shaders/chunks.js';
import { rng } from '../birds/plumage.js';
import { shared } from '../core/shared.js';

const PI = Math.PI;
const PART = { a: 0, glass: 1, dark: 2, head: 3, tail: 4, red: 5, blue: 6, chrome: 7, b: 8, skin: 9, hair: 10, inside: 11, sign: 12, white: 13, leaf: 14, bark: 15 };

/** Alternating beacon, side 0 = red, 1 = blue. Two and a half soft pulses a second in total: stay below three, faster is unsafe for photosensitive people. */
export const beacon = (t, off, side) => { if (shared.uCalm.value) return 0.34; const f = (t * 1.25 + off + side * 0.5) % 1; return Math.exp(-((f - 0.25) ** 2) * 55); };

// ---------------------------------------------------------------- modelling

class Body {
  constructor() { this.p = []; this.n = []; this.a = []; this.i = []; this.limb = [0, 0, 0]; }

  loft(rings, part, { caps = true, smooth = true } = {}) {
    const m = rings[0].length, base = this.p.length / 3, all = rings.flat(), N = all.map(() => new THREE.Vector3()), v = (q) => new THREE.Vector3(...q), tri = [];
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < m; k++) { const a = j * m + k, b = j * m + ((k + 1) % m), c = a + m, d = b + m; tri.push([a, b, d], [a, d, c]); }
    let vol = 0; const cen = all.reduce((s, q) => s.add(v(q)), new THREE.Vector3()).divideScalar(all.length);
    for (const t of tri) { const [a, b, c] = t.map((q) => v(all[q])), n = b.clone().sub(a).cross(c.clone().sub(a)); vol += n.dot(a.clone().sub(cen)); for (const q of t) N[q].add(n); }
    const s = vol < 0 ? -1 : 1; void smooth; all.forEach((q, k) => { const n = N[k].normalize().multiplyScalar(s); this.p.push(...q); this.n.push(n.x, n.y, n.z); this.a.push(part, ...this.limb); });
    for (const t of tri) this.i.push(base + t[0], base + t[s > 0 ? 1 : 2], base + t[s > 0 ? 2 : 1]);
    if (caps) for (const r of [rings[0], rings[rings.length - 1]]) this.fan(r, part, cen);
    return this;
  }

  fan(P, part, away) {
    const v = (q) => new THREE.Vector3(...q), n = v(P[1]).sub(v(P[0])).cross(v(P[2]).sub(v(P[0]))).normalize(), c = P.reduce((s, q) => s.add(v(q)), new THREE.Vector3()).divideScalar(P.length), f = away && n.dot(c.sub(away)) < 0; if (f) n.negate();
    const base = this.p.length / 3; for (const q of P) { this.p.push(...q); this.n.push(n.x, n.y, n.z); this.a.push(part, ...this.limb); } for (let k = 1; k < P.length - 1; k++) this.i.push(base, base + (f ? k + 1 : k), base + (f ? k : k + 1));
    return this;
  }

  /** Rounded cross-sections along z: [z, halfWidth, bottom, top]. */
  hull(st, part, e = 4, m = 16) { return this.loft(st.map(([z, w, y0, y1]) => Array.from({ length: m }, (_, k) => { const t = ((k + 0.5) / m) * 2 * PI, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** (2 / e) * w, (y0 + y1) / 2 + Math.sign(s) * Math.abs(s) ** (2 / e) * (y1 - y0) / 2, z]; })), part); }
  crate(z0, z1, w, y0, y1, part, r = 0.1) { return this.hull([[z0, w - r, y0 + r, y1 - r], [z0 + r * 0.35, w - r * 0.25, y0 + r * 0.25, y1 - r * 0.25], [z0 + r, w, y0, y1], [z1 - r, w, y0, y1], [z1 - r * 0.35, w - r * 0.25, y0 + r * 0.25, y1 - r * 0.25], [z1, w - r, y0 + r, y1 - r]], part, 14, 20); }
  box(x0, y0, z0, x1, y1, z1, part) { const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), F = (P) => this.fan(P, part, c); F(q.map(([x, y]) => [x, y, z1])); F(q.map(([x, y]) => [x, y, z0])); F([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]); F([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]); F([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]); F([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]); return this; }
  sides(w, y0, y1, z0, z1, part) { this.box(w - 0.01, y0, z0, w + 0.012, y1, z1, part); return this.box(-w - 0.012, y0, z0, -w + 0.01, y1, z1, part); }
  wheels(zs, w, r = 0.33) { for (const z of zs) for (const s of [-1, 1]) { const R = (x, q) => Array.from({ length: 14 }, (_, k) => { const t = (k / 14) * 2 * PI; return [s * x, r + Math.sin(t) * q, z + Math.cos(t) * q]; }); this.loft([R(w - 0.24, r), R(w, r), R(w + 0.005, r * 0.62)], PART.dark); this.fan(R(w + 0.008, r * 0.6), PART.chrome, new THREE.Vector3(0, r, z)); } return this; }
  /** Limb or trunk through [x, y, z, rx, rz] stations. */
  limbs(st, part, m = 10) { return this.loft(st.map(([x, y, z, rx, rz = rx]) => Array.from({ length: m }, (_, k) => { const t = (k / m) * 2 * PI; return [x + Math.cos(t) * rx, y, z + Math.sin(t) * rz]; })), part); }
  ball(x, y, z, rx, ry, rz, part, lo = -1, m = 10, j = 6) { return this.loft(Array.from({ length: j + 1 }, (_, i) => { const s = lo + (1 - lo) * (i / j), a = Math.asin(Math.max(-0.995, Math.min(0.995, s))), c = Math.cos(a); return Array.from({ length: m }, (_, k) => { const t = (k / m) * 2 * PI; return [x + Math.cos(t) * c * rx, y + Math.sin(a) * ry, z + Math.sin(t) * c * rz]; }); }), part); }

  geometry() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aPart', f(this.a, 4)); g.setIndex(this.i); return g; }
}

const car = (extra) => {
  const b = new Body(); b.hull([[-2.28, 0.66, 0.44, 0.84], [-2.21, 0.83, 0.32, 0.97], [-1.6, 0.9, 0.25, 1.03], [-0.4, 0.915, 0.22, 1.0], [0.9, 0.91, 0.22, 0.98], [1.65, 0.89, 0.24, 0.89], [2.14, 0.82, 0.31, 0.77], [2.27, 0.64, 0.42, 0.66]], PART.a, 5, 20);
  b.hull([[-1.75, 0.62, 0.93, 0.99], [-1.18, 0.7, 0.93, 1.36], [-0.5, 0.72, 0.93, 1.44], [0.2, 0.715, 0.93, 1.42], [0.62, 0.695, 0.93, 1.21], [1.08, 0.64, 0.9, 0.96]], PART.glass, 4.5, 18); b.hull([[-1.16, 0.55, 1.345, 1.38], [-0.95, 0.605, 1.36, 1.425], [-0.45, 0.635, 1.39, 1.468], [0.1, 0.62, 1.38, 1.45], [0.27, 0.57, 1.36, 1.4]], PART.a, 6, 14);
  for (const s of [-1, 1]) { b.box(s * 0.708 - 0.02, 0.96, -0.42, s * 0.708 + 0.02, 1.4, -0.34, PART.a); b.box(s * 0.62 - 0.17, 0.6, 2.13, s * 0.62 + 0.13, 0.73, 2.235, PART.head); b.box(s * 0.66 - 0.17, 0.72, -2.262, s * 0.66 + 0.12, 0.87, -2.18, PART.tail); b.box(s * 0.98 - 0.07, 0.94, 0.62, s * 0.98 + 0.07, 1.06, 0.72, PART.a); }
  b.box(-0.42, 0.42, 2.18, 0.42, 0.6, 2.262, PART.dark).wheels([-1.36, 1.4], 0.9); extra?.(b); return b.geometry();
};
const bar = (b, w, y, z) => { b.box(-w, y, z - 0.13, -0.05, y + 0.11, z + 0.13, PART.red); b.box(0.05, y, z - 0.13, w, y + 0.11, z + 0.13, PART.blue); b.box(-0.05, y, z - 0.11, 0.05, y + 0.09, z + 0.11, PART.white); };
const lamps = (b, w, z0, z1, y = 0.75) => { for (const s of [-1, 1]) { b.box(s * w - 0.14, y, z1 - 0.02, s * w + 0.14, y + 0.18, z1 + 0.03, PART.head); b.box(s * w - 0.1, y + 0.1, z0 - 0.03, s * w + 0.1, y + 0.42, z0 + 0.02, PART.tail); } };

const MODELS = {
  car: () => car(),
  taxi: () => car((b) => { b.box(-0.3, 1.46, -0.55, 0.3, 1.62, -0.3, PART.sign); b.sides(0.914, 0.6, 0.7, -1.5, 1.3, PART.dark); }),
  police: () => car((b) => { bar(b, 0.52, 1.46, -0.4); b.sides(0.914, 0.56, 0.74, -1.9, 1.7, PART.b); }),
  van() { const b = new Body(); b.hull([[-2.92, 0.9, 0.45, 2.45], [-2.84, 1.0, 0.36, 2.58], [0.9, 1.0, 0.34, 2.6], [1.7, 0.98, 0.34, 2.28], [2.25, 0.95, 0.36, 1.42], [2.78, 0.88, 0.4, 1.15], [2.9, 0.72, 0.46, 0.98]], PART.a, 8, 20); b.hull([[1.5, 0.93, 1.35, 2.3], [1.78, 0.93, 1.35, 2.25], [2.3, 0.9, 1.32, 1.47]], PART.glass, 8, 16); b.sides(1.0, 1.4, 2.05, 0.75, 1.45, PART.glass); lamps(b, 0.74, -2.92, 2.86, 0.72); b.wheels([-1.75, 1.85], 0.98, 0.36); return b.geometry(); },
  ambulance() { const b = new Body(); b.crate(-3.3, 1.0, 1.13, 0.5, 2.85, PART.white, 0.08); b.hull([[0.95, 1.0, 0.42, 2.25], [1.55, 0.99, 0.4, 2.2], [2.1, 0.96, 0.4, 1.38], [2.85, 0.9, 0.42, 1.12], [3.0, 0.74, 0.48, 0.95]], PART.white, 8, 18); b.hull([[1.45, 0.95, 1.3, 2.2], [1.66, 0.95, 1.3, 2.17], [2.15, 0.92, 1.28, 1.43]], PART.glass, 8, 16); b.sides(1.135, 0.98, 1.3, -3.25, 0.95, PART.a); b.sides(1.0, 0.8, 1.02, 1.05, 2.7, PART.a); bar(b, 0.82, 2.24, 1.28); for (const s of [-1, 1]) for (const z of [-3.1, 0.75]) b.box(s * 1.14 - 0.03, 2.5, z - 0.16, s * 1.14 + 0.03, 2.66, z + 0.16, s > 0 ? PART.blue : PART.red); b.box(-0.9, 2.55, -3.33, -0.4, 2.7, -3.28, PART.red); b.box(0.4, 2.55, -3.33, 0.9, 2.7, -3.28, PART.blue); lamps(b, 0.76, -3.3, 2.96, 0.72); b.wheels([-1.9, 1.95], 1.08, 0.38); return b.geometry(); },
  fire() { const b = new Body(); b.crate(1.7, 4.9, 1.22, 0.55, 2.95, PART.a, 0.12); b.crate(-4.9, 1.65, 1.22, 0.55, 2.5, PART.a, 0.08); b.box(-1.05, 2.3, 4.86, 1.05, 2.2, 4.93, PART.glass); b.box(-1.08, 1.65, 4.87, 1.08, 2.6, 4.92, PART.glass); b.sides(1.22, 1.7, 2.55, 2.3, 3.2, PART.glass).sides(1.22, 1.7, 2.55, 3.5, 4.5, PART.glass).sides(1.225, 1.0, 1.16, -4.8, 4.8, PART.white); for (let k = 0; k < 5; k++) b.sides(1.222, 1.25, 2.3, -4.6 + k * 1.24, -3.55 + k * 1.24, PART.chrome); for (const s of [-1, 1]) b.box(s * 0.42 - 0.05, 2.75, -4.7, s * 0.42 + 0.05, 2.9, 3.6, PART.chrome); for (let z = -4.6; z < 3.5; z += 0.42) b.box(-0.42, 2.79, z, 0.42, 2.85, z + 0.06, PART.chrome); bar(b, 1.05, 2.95, 4.3); bar(b, 0.9, 2.5, -4.6); lamps(b, 0.9, -4.9, 4.9, 0.8); b.wheels([-3.1, 3.3], 1.2, 0.5); return b.geometry(); },
  bus() { const b = new Body(); b.crate(-5.75, 5.75, 1.27, 0.38, 4.1, PART.a, 0.16); b.sides(1.27, 1.25, 2.12, -5.2, 5.2, PART.inside).sides(1.27, 2.78, 3.6, -5.4, 5.45, PART.inside); for (let z = -5.2; z < 5.3; z += 1.3) b.sides(1.276, 1.25, 3.6, z, z + 0.07, PART.dark); b.box(-1.12, 1.2, 5.72, 1.12, 2.2, 5.775, PART.glass).box(-1.12, 2.7, 5.72, 1.12, 3.62, 5.775, PART.glass).box(-0.9, 2.3, 5.73, 0.9, 2.58, 5.785, PART.sign).box(-1.05, 2.8, -5.775, 1.05, 3.6, -5.72, PART.glass); lamps(b, 0.95, -5.75, 5.75, 0.62); b.wheels([-3.4, 3.2], 1.24, 0.48); return b.geometry(); },
  tram() { const b = new Body(); const n = 5, L = 30.4 / n; for (let k = 0; k < n; k++) { const z0 = -15.2 + k * L + (k ? 0.22 : 0), z1 = -15.2 + (k + 1) * L - (k < n - 1 ? 0.22 : 0); b.crate(z0, z1, 1.2, 0.3, 3.35, PART.a, k === 0 || k === n - 1 ? 0.3 : 0.1); b.sides(1.2, 1.2, 2.5, z0 + 0.35, z1 - 0.35, PART.inside).sides(1.206, 0.45, 2.55, (z0 + z1) / 2 - 0.65, (z0 + z1) / 2 + 0.65, PART.glass); b.box(-0.8, 3.33, z0 + 0.7, 0.8, 3.62, z1 - 0.7, PART.dark); if (k < n - 1) b.box(-1.1, 0.4, z1 - 0.05, 1.1, 3.25, z1 + 0.49, PART.dark); } b.box(-1.0, 1.3, 15.17, 1.0, 2.75, 15.25, PART.glass).box(-0.8, 2.82, 15.16, 0.8, 3.1, 15.25, PART.sign).box(-1.0, 1.3, -15.25, 1.0, 2.75, -15.17, PART.glass); for (const s of [-1, 1]) { b.box(s * 0.6 - 0.02, 3.6, -0.7, s * 0.6 + 0.02, 5.1, 0.6, PART.dark); } b.box(-0.75, 5.08, 0.45, 0.75, 5.14, 0.6, PART.dark); lamps(b, 0.85, -15.2, 15.2, 0.7); return b.geometry(); },
};

/** People, 1.7 m or so, facing +z. Limb ids: 1/2 thighs, 3/4 shins, 5/6 arms. */
const smooth = 16;
function person({ coat = false, hat = false, long = false, pack = false, photo = false, shorts = false, sit = false } = {}) {
  const b = new Body();
  for (const s of [1, -1]) { const L = s > 0 ? 1 : 2, x = s * 0.092; b.limb = [L, 0.92, sit ? 0 : 0.5]; const up = sit ? [[x, 0.52, 0.0, 0.085, 0.085], [x * 1.3, 0.5, 0.42, 0.07, 0.07]] : [[x, 0.95, 0, 0.098, 0.105], [x, 0.7, 0.004, 0.082, 0.09], [x, 0.5, 0.012, 0.062, 0.068]]; if (!sit) b.limbs(up, PART.b); else b.box(x - 0.08, 0.44, -0.05, x + 0.08, 0.6, 0.42, PART.b); b.limb = [L + 2, 0.92, sit ? 0 : 0.5]; const z = sit ? 0.4 : 0; b.limbs([[x, 0.51, 0.01 + z, 0.062, 0.066], [x, 0.36, -0.012 + z, 0.056, 0.064], [x, 0.1, -0.005 + z, 0.04, 0.045]], shorts ? PART.skin : PART.b); b.box(x - 0.045, 0, -0.08 + z, x + 0.045, 0.085, 0.17 + z, PART.dark); }
  b.limb = [0, 0, 0]; const y = sit ? -0.42 : 0; if (coat) b.limbs([[0, 0.52 + y, 0, 0.2, 0.165], [0, 0.72 + y, 0, 0.185, 0.145], [0, 0.98 + y, 0, 0.165, 0.118], [0, 1.2 + y, 0, 0.19, 0.125], [0, 1.36 + y, 0, 0.196, 0.118], [0, 1.43 + y, 0, 0.165, 0.105], [0, 1.475 + y, 0, 0.1, 0.082], [0, 1.52 + y, 0, 0.06, 0.06]], PART.a, smooth); else b.limbs([[0, 0.86 + y, 0, 0.165, 0.118], [0, 1.02 + y, 0, 0.158, 0.11], [0, 1.2 + y, 0, 0.186, 0.122], [0, 1.36 + y, 0, 0.194, 0.116], [0, 1.43 + y, 0, 0.163, 0.103], [0, 1.475 + y, 0, 0.1, 0.082], [0, 1.51 + y, 0, 0.058, 0.06]], PART.a, smooth);
  b.limbs([[0, 1.48 + y, 0.004, 0.052], [0, 1.58 + y, 0.012, 0.05]], PART.skin); b.ball(0, 1.64 + y, 0.018, 0.074, 0.112, 0.092, PART.skin, -1, 14, 8); b.ball(0, 1.674 + y, -0.017, 0.086, 0.103, 0.096, PART.hair, -0.8, 14, 8); if (long) b.limbs([[0, 1.38 + y, -0.082, 0.045, 0.018], [0, 1.47 + y, -0.084, 0.066, 0.032], [0, 1.58 + y, -0.066, 0.072, 0.044], [0, 1.68 + y, -0.04, 0.074, 0.05]], PART.hair, 12); if (hat) { b.limbs([[0, 1.7 + y, 0, 0.21, 0.21], [0, 1.712 + y, 0, 0.215, 0.215], [0, 1.722 + y, 0, 0.1, 0.11], [0, 1.8 + y, 0, 0.082, 0.092]], PART.white, 14); }
  for (const s of [1, -1]) { b.limb = [photo ? 0 : s > 0 ? 5 : 6, 1.41 + y, sit ? 0 : 0.42]; const x = s * 0.222; if (photo) { b.limbs([[s * 0.2, 1.42 + y, 0, 0.056], [s * 0.21, 1.2 + y, 0.12, 0.045]], PART.a); b.box(s * 0.09 - 0.035, 1.42 + y, 0.28, s * 0.09 + 0.035, 1.53 + y, 0.36, PART.skin); b.limb = [0, 0, 0]; b.box(Math.min(s * 0.2, s * 0.1), 1.2 + y, 0.1, Math.max(s * 0.2, s * 0.1) + 0.04, 1.3 + y, 0.32, PART.a); } else { b.limbs([[s * 0.15, 1.475 + y, 0, 0.018], [s * 0.178, 1.455 + y, 0, 0.046], [s * 0.2, 1.4 + y, 0, 0.058], [s * 0.214, 1.28 + y, -0.006, 0.052], [x, 1.18 + y, -0.012, 0.046], [x, 0.96 + y, 0.035, 0.036]], shorts ? PART.skin : PART.a, 10); if (shorts) b.limbs([[s * 0.15, 1.478 + y, 0, 0.02], [s * 0.178, 1.46 + y, 0, 0.05], [s * 0.2, 1.4 + y, 0, 0.064], [s * 0.214, 1.24 + y, -0.006, 0.064]], PART.a, 10); b.limbs([[x, 0.965 + y, 0.035, 0.034], [x, 0.86 + y, 0.055, 0.026]], PART.skin); } }
  b.limb = [0, 0, 0]; if (photo) b.box(-0.075, 1.5 + y, 0.33, 0.075, 1.59 + y, 0.345, PART.dark); if (pack) b.box(-0.13, 1.02 + y, -0.25, 0.13, 1.42 + y, -0.1, PART.dark); return b.geometry();
}
Object.assign(MODELS, { walker: () => person({ pack: true }), coat: () => person({ coat: true, long: true }), suit: () => person({ coat: true }), casual: () => person({ long: true }), tourist: () => person({ hat: true, shorts: true, pack: true }), photo: () => person({ photo: true, hat: true }), sitting: () => person({ sit: true, long: true }) });
MODELS.bike = () => {
  const b = new Body(), D = PART.dark; const ring = (z, r, w) => b.loft([[r, -w], [r, w], [r - 0.045, w], [r - 0.045, -w], [r, -w]].map(([q, x]) => Array.from({ length: 20 }, (_, k) => { const t = (k / 20) * 2 * PI; return [x, 0.34 + Math.sin(t) * q, z + Math.cos(t) * q]; })), D, { caps: false }); ring(-0.52, 0.34, 0.018); ring(0.54, 0.34, 0.018);
  const T = (p, q, r, part) => { const n = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), u = new THREE.Vector3(1, 0, 0), v = n.clone().cross(u).normalize(); u.crossVectors(v, n); const R = (c) => Array.from({ length: 7 }, (_, k) => { const t = (k / 7) * 2 * PI; return [c[0] + (u.x * Math.cos(t) + v.x * Math.sin(t)) * r, c[1] + (u.y * Math.cos(t) + v.y * Math.sin(t)) * r, c[2] + (u.z * Math.cos(t) + v.z * Math.sin(t)) * r]; }); b.loft([R(p), R(q)], part); };
  T([0, 0.34, -0.52], [0, 0.32, -0.06], 0.016, PART.b); T([0, 0.32, -0.06], [0, 0.86, -0.22], 0.018, PART.b); T([0, 0.32, -0.06], [0, 0.82, 0.38], 0.02, PART.b); T([0, 0.76, -0.19], [0, 0.84, 0.36], 0.016, PART.b); T([0, 0.34, 0.54], [0, 0.98, 0.34], 0.017, PART.b); T([-0.27, 1, 0.3], [0.27, 1, 0.3], 0.014, D); b.box(-0.08, 0.88, -0.36, 0.08, 0.94, -0.1, D); b.box(-0.03, 0.92, 0.38, 0.03, 0.98, 0.42, PART.head); b.box(-0.03, 0.74, -0.42, 0.03, 0.8, -0.38, PART.tail);
  for (const s of [1, -1]) { const x = s * 0.1, k = s > 0 ? [0.46, 0.2, 0.2] : [0.74, 0.3, 0.24]; T([x, 0.96, -0.2], [x * 1.15, k[0] + 0.22, k[2]], 0.082, PART.b); T([x * 1.15, k[0] + 0.22, k[2]], [x, k[1] + 0.02, 0.0], 0.055, PART.b); b.box(x - 0.045, k[1] - 0.05, -0.06, x + 0.045, k[1] + 0.03, 0.18, D); T([s * 0.18, 1.42, 0.04], [s * 0.24, 1.17, 0.18], 0.05, PART.a); T([s * 0.24, 1.17, 0.18], [s * 0.24, 1.03, 0.32], 0.04, PART.a); }
  b.limbs([[0, 0.92, -0.22, 0.165, 0.13], [0, 1.08, -0.18, 0.16, 0.12], [0, 1.28, -0.08, 0.185, 0.125], [0, 1.46, 0.02, 0.19, 0.11], [0, 1.53, 0.06, 0.09, 0.08]], PART.a, 12); b.limbs([[0, 1.5, 0.07, 0.052], [0, 1.62, 0.1, 0.05]], PART.skin); b.ball(0, 1.68, 0.11, 0.076, 0.11, 0.094, PART.skin); b.ball(0, 1.71, 0.085, 0.1, 0.105, 0.122, PART.white, -0.05); return b.geometry();
};
MODELS.boatman = () => person({ hat: true });
MODELS.dove = () => { const b = new Body(); b.ball(0, 0.12, 0, 0.062, 0.062, 0.13, PART.a, -1, 8, 5); b.ball(0, 0.215, 0.115, 0.03, 0.034, 0.038, PART.b, -1, 7, 4); b.limbs([[0, 0.13, 0.08, 0.045], [0, 0.21, 0.11, 0.026]], PART.b, 7); b.box(-0.035, 0.1, -0.26, 0.035, 0.12, -0.1, PART.b); return b.geometry(); };
/** Lime tree in leaf: limbs, then clumps of leaf cards shaded with the clump's own round normals. */
MODELS.tree = () => {
  const b = new Body(), R = rng(7), r = (a, c) => a + (c - a) * R(), T = (p, q, r0, r1) => { const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), u = new THREE.Vector3(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0).cross(d).normalize(), v = d.clone().cross(u), C = (c, k) => Array.from({ length: 7 }, (_, i) => { const t = (i / 7) * 2 * PI; return [c[0] + (u.x * Math.cos(t) + v.x * Math.sin(t)) * k, c[1] + (u.y * Math.cos(t) + v.y * Math.sin(t)) * k, c[2] + (u.z * Math.cos(t) + v.z * Math.sin(t)) * k]; }); b.loft([C(p, r0), C(q, r1)], PART.bark, { caps: false }); }; T([0, 0, 0], [0.05, 3.1, 0.03], 0.17, 0.125);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, h = r(0, 1), y = 3.6 + h * 4.6, w = 2.5 * Math.sqrt(Math.max(0.05, 1 - ((h - 0.38) / 0.66) ** 2)) * r(0.45, 1), c = [Math.cos(a) * w, y, Math.sin(a) * w], q = r(0.75, 1.15); if (i % 3 === 0) T([0.05, 3 + h, 0.03], [c[0] * 0.8, c[1] - 0.2, c[2] * 0.8], 0.06, 0.02);
    for (let j = 0; j < 62; j++) { const n = new THREE.Vector3(r(-1, 1), r(-0.75, 1), r(-1, 1)).normalize(), p = n.clone().multiplyScalar(q * r(0.72, 1.05)), f = n.clone().add(new THREE.Vector3(r(-0.7, 0.7), r(-0.5, 0.7), r(-0.7, 0.7))).normalize(), u = new THREE.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).cross(f).normalize(), v = f.clone().cross(u), s = r(0.24, 0.4), base = b.p.length / 3, sd = Math.floor(r(0, 60)); for (const g of [1, -1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.p.push(c[0] + p.x + (u.x * x + v.x * z) * s, c[1] + p.y + (u.y * x + v.y * z) * s, c[2] + p.z + (u.z * x + v.z * z) * s); b.n.push(n.x, n.y, n.z); b.a.push(PART.leaf, x * 0.5 + 0.5, z * 0.5 + 0.5 + sd, g); } b.i.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 4, base + 6, base + 5, base + 4, base + 7, base + 6); }
  }
  return b.geometry();
};
const LONG = { car: 4.6, taxi: 4.6, police: 4.6, van: 5.8, ambulance: 6.6, fire: 9.8, bus: 11.6, tram: 30.6, bike: 1.8 };
const BOX = { car: [0.9, 2.2, 1.3], taxi: [0.9, 2.2, 1.35], police: [0.9, 2.2, 1.35], van: [0.98, 2.85, 2.4], ambulance: [1.1, 3.2, 2.6], fire: [1.2, 4.85, 2.9], bus: [1.25, 5.7, 4], tram: [1.18, 15.1, 3.3], bike: [0.16, 0.8, 1.6], dove: [0.05, 0.11, 0.15], tree: [1.9, 1.9, 7] };
const PAINT = [[0.018, 0.018, 0.02], [0.018, 0.018, 0.02], [0.06, 0.063, 0.068], [0.24, 0.25, 0.27], [0.5, 0.51, 0.52], [0.62, 0.62, 0.6], [0.015, 0.03, 0.085], [0.2, 0.014, 0.014], [0.035, 0.055, 0.045], [0.33, 0.3, 0.25]];
export const WEAR = [[0.018, 0.018, 0.022], [0.03, 0.036, 0.065], [0.085, 0.082, 0.08], [0.21, 0.15, 0.095], [0.36, 0.31, 0.24], [0.045, 0.06, 0.05], [0.17, 0.028, 0.03], [0.3, 0.3, 0.32], [0.02, 0.05, 0.12]], SUMMER = [[0.62, 0.6, 0.55], [0.55, 0.42, 0.3], [0.3, 0.42, 0.55], [0.6, 0.24, 0.18], [0.66, 0.56, 0.3], [0.16, 0.2, 0.3], [0.5, 0.5, 0.52], [0.28, 0.36, 0.26]];
const LEGS = [[0.014, 0.014, 0.018], [0.03, 0.045, 0.085], [0.05, 0.05, 0.052], [0.16, 0.13, 0.095], [0.24, 0.23, 0.21]];

// ---------------------------------------------------------------- material

const VERT = /* glsl */ `
in vec4 aPart, iPos, iA, iB; uniform float uTime; out vec3 vP, vN, vL, vT; flat out vec4 vA, vB; flat out float vI;
void rx(inout vec3 p, inout vec3 n, float y, float a) { float c = cos(a), s = sin(a); p.y -= y; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); p.y += y; n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
void main() {
  vec3 p = position, n = normal; float limb = aPart.y, sp = iB.a; vT = aPart.yzw; if (aPart.x > 13.5) { p *= iB.r; float g = .012 * p.y * smoothstep(.6, 3., p.y); p.x += (sin(uTime * 1.1 + iA.a * 9. + p.z) + .5 * sin(uTime * 3.7 + p.y * 2. + p.x * 3.)) * g * .5; p.z += sin(uTime * .9 + iA.a * 5. + p.x) * g * .4; }
  float idle = step(50., iPos.w), yw = iPos.w - idle * 100.; if (limb > .5 && sp > 0. && idle < .5) {
    float ph = uTime * sp * 4.19 + iA.a * 6.283, sg = (limb < 1.5 || (limb > 2.5 && limb < 3.5) || limb > 5.5) ? 1. : -1., am = aPart.w * min(1., sp / 1.2), q = sin(ph) * sg;
    if (limb > 2.5 && limb < 4.5) rx(p, n, .5, max(0., cos(ph) * sg * .9 + .15) * am * 1.35); rx(p, n, aPart.z, -q * am);
  }
  if (sp > 0. && idle < .5) p.y += abs(cos(uTime * sp * 4.19 + iA.a * 6.283)) * .022 * step(.5, sp) * step(sp, 3.);
  if (sp < 0. || idle > .5) p.xz += vec2(sin(uTime * .8 + iA.a * 40.), sin(uTime * .63 + iA.a * 71.)) * .012 * p.y * p.y;
  float c = cos(yw), s = sin(yw); vL = p; p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c);
  vP = p + iPos.xyz; vN = n; vA = iA; vB = iB; vI = aPart.x; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const FRAG = /* glsl */ `precision highp float;
#define SUN_BLOCK 3
#define SUN_TAPS 5
${COMMON}${NOISE}${LIGHT}${OUT}
uniform float uTime, uNight, uCalm; in vec3 vP, vN, vL, vT; flat in vec4 vA, vB; flat in float vI;
vec2 leaves(vec2 q) { float sd = floor(q.y), fw = fwidth(q.x); q.y = fract(q.y); vec2 b = vec2(0.); for (int i = 0; i < 15; i++) { float f = float(i), h = hash1(sd * 7.1 + f * 3.3), a = h * 6.283 + f, t = f * 2.4 + h; vec2 d = q - .5 - vec2(cos(t), sin(t)) * .39 * sqrt((f + .5) / 15.), u = vec2(cos(a), sin(a)); float x = dot(d, u) / .102, y = dot(d, vec2(-u.y, u.x)) / (.058 * (1.12 - .42 * x)), m = smoothstep(1., .84, x * x + y * y); if (m > b.x) b = vec2(m, h); } b.x = mix(b.x, step(length(q - .5), .4), smoothstep(.05, .12, fw)); return b; }
float beacon(float side) { if (uCalm > .5) return .34; float f = fract(uTime * 1.25 + vA.a + side * .5); return exp(-sq(f - .25) * 55.); }
void main() {
  int k = int(vI + .5); vec3 N = normalize(vN), V = normalize(cameraPosition - vP), col = vA.rgb, em = vec3(0.); float rough = .75, F = .04, occ = mix(.45, 1., smoothstep(0., .7, vL.y)); bool cloth = vB.a != 0. && vB.a < 3.;
  if (k == 0) rough = vA.a > 1. ? .8 : .26; if (k == 8) { col = vB.rgb; rough = .8; } if (k == 1) { col = vec3(.012); rough = .06; F = .07; } if (k == 2) { col = vec3(.022); rough = .7; }
  if (k == 3) { col = vec3(.7); em = vec3(1., .93, .8) * mix(.5, 26., uNight); } if (k == 4) { col = vec3(.35, .01, .01); em = vec3(1., .035, .015) * mix(.25, 9., uNight); }
  if (k == 5) { col = vec3(.3, .01, .01); em = vec3(1., .03, .02) * beacon(0.) * 90.; } if (k == 6) { col = vec3(.01, .03, .3); em = vec3(.04, .16, 1.) * beacon(1.) * 110.; }
  if (k == 7) { col = vec3(.32); rough = .32; F = .5; } if (k == 9) { col = mix(vec3(.62, .38, .27), vec3(.16, .085, .05), fract(vA.a * 7.3) * fract(vA.a * 7.3)); rough = .6; } if (k == 10) { float h = fract(vA.a * 13.7); col = h < .55 ? vec3(.022, .014, .01) : h < .8 ? vec3(.12, .06, .025) : h < .92 ? vec3(.36, .22, .09) : vec3(.4); rough = .6; }
  if (k == 11) { col = vec3(.015); rough = .08; F = .06; em = vec3(1., .82, .58) * mix(.05, 3.2, uNight) * (.6 + .4 * step(.5, fract(vL.z * .77))); } if (k == 12) { col = vec3(.5); em = vec3(1., .62, .16) * mix(.6, 9., uNight); } if (k == 13) { col = vec3(.68, .66, .61); rough = .6; }
  if (k == 14) { vec2 lf = leaves(vT.xy); if (lf.x < .5) discard; vec3 q = (vL / vB.r - vec3(0., 5.8, 0.)) / vec3(2.9, 2.7, 2.9); float in0 = smoothstep(.25, 1.05, length(q)), h = hash1(floor(vT.y) + vA.a * 31.) * .5 + lf.y * .5; col = mix(vec3(.026, .054, .012), vec3(.088, .13, .026), h) * vA.rgb; occ = mix(.3, 1., in0) * mix(.6, 1., sat(vL.y * .16)); rough = .55; float s = dot(N, uSunDir), sh = sunVis(vP + uSunDir * .5, N, gl_FragCoord.xy, .4) * mix(.25, 1., in0); vec3 thru = col * vec3(1.9, 1.7, .5) * (sat(-s) * .55 + .22 * pow(sat(dot(-V, uSunDir)), 3.)); emitTag(uSunCol * sh * (col * sat(s * .8 + .2) + thru + PI * specLobe(N, V, uSunDir, rough, vec3(.03)) * .5), col * ambient(vP, N) * occ, 1., 0.); return; }
  if (k == 15) { col = vec3(.075, .062, .05) * (.7 + .6 * vnoise(vL * vec3(9., 2., 9.))); rough = .9; }
  if (cloth && (k == 0 || k == 8)) { col *= .85 + .3 * vnoise(vL * 9. + vA.a * 40.); rough = .85; }
  float nl = sat(dot(N, uSunDir)), sv = nl > 0. ? sunVis(vP, N, gl_FragCoord.xy, 0.) : 0.; vec3 d = uSunCol * sv * (col * nl + PI * specLobe(N, V, uSunDir, rough, vec3(F)));
  for (int i = 0; i < uLn; i++) { vec3 L, E = lampAt(i, vP, L); d += E * (col * sat(dot(N, L) * .8 + .2) + PI * specLobe(N, V, L, rough, vec3(F))); }
  d += envSpec(vP, N, V, rough, vec3(F), occ) + em; emitTag(d, col * ambient(vP, N) * occ, 1., -16.3);
}`;

/** Ground shadow of a box: looks from the ground towards the sun and measures how close the ray passes the body; multiplied onto what is there. */
const SHADE_V = /* glsl */ `in vec4 iPos; in vec3 iDim; uniform vec3 uSunDir; out vec3 vP; out vec2 vQ; flat out vec3 vD; flat out vec2 vS;
void main() {
  float yw = iPos.w - step(50., iPos.w) * 100., c = cos(yw), s = sin(yw); vec2 r = min(vec2(1.), abs(uSunDir.xz / max(uSunDir.y, .12)) * 9.) * uSunDir.xz / max(uSunDir.y, .12) * iDim.z; vS = vec2(r.x * c - r.y * s, r.x * s + r.y * c); vec2 lo = min(vec2(0.), -vS) - iDim.xy - .5, hi = max(vec2(0.), -vS) + iDim.xy + .5;
  vQ = mix(lo, hi, position.xy); vP = iPos.xyz + vec3(vQ.x * c + vQ.y * s, .012, -vQ.x * s + vQ.y * c); vD = iDim; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
const SHADE_F = /* glsl */ `precision highp float;
#define SUN_BLOCK 3
#define SUN_TAPS 5
${COMMON}${NOISE}${LIGHT}
layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oIndirect; uniform float uShare; in vec3 vP; in vec2 vQ; flat in vec3 vD; flat in vec2 vS;
float bx(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
void main() {
  float k = 0.; for (int i = 0; i < 9; i++) { float t = (float(i) + blue(gl_FragCoord.xy, 2.)) / 9., soft = .05 + .16 * t * vD.z; k = max(k, smoothstep(soft, -soft, bx(vQ + vS * t, vD.xy * mix(1., .8, t))) * (1. - .25 * t)); }
  float near = smoothstep(.42, -.3, bx(vQ, vD.xy * .92)), sun = k > .01 ? sunFar(vP + vec3(0., .1, 0.), 1.) * k * uShare : 0.; oColor = vec4(vec3((1. - sun) * (1. - near * .55)), 1.); oIndirect = vec4(vec3(1. - near * .72 - k * .12), 1.);
}`;
const POOL_V = 'in vec4 iPos; in vec3 iCol; out vec2 vUv; out vec3 vC; void main() { vUv = position.xz; vC = iCol; gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xyz + position * iPos.w, 1.); }';
const POOL_F = 'precision highp float; layout(location = 0) out vec4 o; layout(location = 1) out vec4 i; in vec2 vUv; in vec3 vC; void main() { float d = dot(vUv, vUv), k = max(0., 1. - d); o = vec4(vC * k * k / (1. + d * 6.), 0.); i = vec4(0.); }';
const DEPTH = 'precision highp float; flat in float vI; layout(location = 0) out vec4 o; void main() { o = vec4(vI * 0. + 1.); }';

let cache = {};
const model = (type) => (cache[type] ??= MODELS[type]());

/** Everything moving in one street: vehicles in lanes, people on pavements. Positions are cheap; limbs move on the GPU. */
export class Street {
  constructor(W, L, { night = 0, centre = [0, 2, -120], radius = 260 } = {}) {
    this.W = W; this.L = L; this.night = night; this.sets = {}; this.beacons = []; this.pools = []; this.halos = []; this.sphere = new THREE.Sphere(new THREE.Vector3(...centre), radius);
    const lib = W.lib; lib.street ??= { color: lib.mk({ uniforms: lib.lit({ uNight: { value: night } }), vertexShader: VERT, fragmentShader: FRAG }), shadow: lib.mk({ uniforms: lib.lit({ uShare: { value: night ? 0.12 : 0.86 } }), vertexShader: SHADE_V, fragmentShader: SHADE_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), depth: lib.mk({ uniforms: { uTime: lib.lit({}).uTime }, vertexShader: VERT, fragmentShader: DEPTH, side: THREE.DoubleSide }) }; this.mat = lib.street;
  }

  /** o: { x, y, z, dx, dz, len, v (m/s), off, a: colour, b: colour, walk } - loops along its line. v = 0 stands still. */
  add(type, o) { (this.sets[type] ??= []).push({ dx: 0, dz: 1, len: 1, v: 0, off: 0, a: [0.5, 0.5, 0.5], b: [0.1, 0.1, 0.12], seed: Math.random(), wave: 0, ...o }); return this; }

  /** Traffic light for the whole street: everything rolls `run` metres, then stands while people cross at the given z. */
  signal(T, run, at) { this.light = { T, run, at }; return this; }
  phase(t) { const { T, run } = this.light, c = t / T, k = Math.floor(c), f = c - k, u = Math.max(0, (f - 0.42) / 0.58); return { k, tau: f * T, d: run * (k + u * u * (3 - 2 * u)) }; }

  /** Moves a vehicle of length L at distance c along its lane forward until it never stands on a crossing. */
  clear(c, L, marks) { const { run } = this.light, room = L / 2 + 2.7; for (let i = 0; i < 8; i++) { const hit = marks.map((q) => (((c - q + room) % run) + run) % run).filter((m) => m < room * 2 - 1e-6); if (!hit.length) return c; c += room * 2 - Math.min(...hit); } return null; }

  /** One lane of traffic behind the lights. dir 1 drives towards the viewer. */
  lane(k, { x, y = 0.3, z0 = -300, z1 = 24, dir = -1, gap = [3, 9], mix = { car: 1 }, paint = {} }) {
    const { run, at } = this.light, len = Math.ceil((z1 - z0) / run) * run, start = dir > 0 ? z1 - len : z1, marks = at.map((z) => (dir > 0 ? z - start : start - z)), sum = Object.values(mix).reduce((a, b) => a + b, 0);
    for (let s = k.rand(0, 8); ; ) { let q = k.R() * sum, type = 'car'; for (const t in mix) { q -= mix[t]; if (q <= 0) { type = t; break; } } const L = LONG[type], c = this.clear(s + L / 2, L, marks); if (c === null || c + L / 2 > len - 3) break; this.add(type, { x: x + k.rand(-0.14, 0.14), y, z: start, dz: dir, len, sig: true, off: c, seed: k.R(), a: k.pick(PAINT), ...paint[type] }); s = c + L / 2 + k.rand(...gap); }
    return this;
  }

  /** People who wait at the kerb and walk across when the traffic stands. */
  cross(k, { n, x0, x1, z0, z1, y, types = ['walker', 'coat', 'suit', 'casual'], wear = WEAR }) { for (let i = 0; i < n; i++) this.add(k.pick(types), { y, z: k.rand(z0, z1), kerb: [x0 - k.rand(0.1, 1), x1 + k.rand(0.1, 1)], side: k.R() < 0.5 ? 0 : 1, delay: k.rand(0.8, 3), walk: k.rand(1.5, 1.85), seed: k.R(), a: k.pick(wear), b: k.pick(LEGS) }); return this; }

  /** People. Walk along x or z between two bounds and come round again; `still` of them stand about. */
  crowd(k, { n, x0, x1, z0, z1, y = 0.5, types = ['walker', 'coat', 'suit', 'casual'], v = [1.1, 1.5], along = 'z', wear = WEAR, still = 0, pairs = 0, yaw }) {
    for (let i = 0; i < n; i++) {
      const stand = k.R() < still, a = k.rand(x0, x1), b = k.rand(z0, z1), dir = k.R() < 0.5 ? 1 : -1, sp = k.rand(...v), two = k.R() < pairs ? 2 : 1, turn = yaw ? yaw(a, b) : k.rand(0, 6.28);
      for (let j = 0; j < two; j++) { const o = { y, seed: k.R(), a: k.pick(wear), b: k.pick(LEGS) }, e = j * 0.62; if (stand) this.add(k.pick(types), { ...o, x: a + e * Math.cos(turn), z: b - e * Math.sin(turn), yaw: turn + (j ? k.rand(-0.7, 0.7) : 0), walk: -1 }); else if (along === 'z') this.add(k.pick(types), { ...o, x: a + e, z: dir > 0 ? z0 : z1, dz: dir, len: z1 - z0, off: b - z0 + j * 0.2, v: sp, walk: sp }); else this.add(k.pick(types), { ...o, z: b + e, x: dir > 0 ? x0 : x1, dx: dir, dz: 0, len: x1 - x0, off: a - x0 + j * 0.2, v: sp, walk: sp }); }
    }
    return this;
  }

  /** Halo around a fixed lamp. */
  lamp(x, y, z, s, c) { this.halos.push([x, y, z, s, c]); return this; }

  /** Pool of lamplight on the ground. */
  pool(x, y, z, r, c) { this.pools.push([x, y, z, r, ...c]); return this; }

  done() {
    if (this.pools.length) { const g = new THREE.InstancedBufferGeometry(), n = this.pools.length, P = new Float32Array(n * 4), C = new Float32Array(n * 3); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.pools.forEach((q, i) => { P.set(q.slice(0, 4), i * 4); C.set(q.slice(4), i * 3); }); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n; const m = this.W.mesh(g, (this.W.lib.pool ??= this.W.lib.mk({ uniforms: {}, vertexShader: POOL_V, fragmentShader: POOL_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })), 800); m.boundingSphere = this.sphere; g.boundingSphere = this.sphere; }
    for (const type in this.sets) {
      const S = this.sets[type], src = model(type), g = new THREE.InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.userData.shared = Object.keys(src.attributes); const f = (n) => new THREE.InstancedBufferAttribute(new Float32Array(S.length * n), n), pos = f(4), A = f(4), B = f(4); pos.setUsage(THREE.DynamicDrawUsage);
      S.forEach((o, i) => { A.setXYZW(i, ...o.a, o.seed); B.setXYZW(i, ...o.b, o.walk ?? 0); if (['police', 'ambulance', 'fire'].includes(type) && !o.dark) { this.beacons.push(o); if (o.wash) o.lamps = [[2.6, 0.09, 0.05], [0.08, 0.3, 3.1]].map((c) => this.L.light(o.x, o.y + 4.4, o.z, c.map((q) => q * o.wash), o.reach ?? 24)); } }); g.setAttribute('iPos', pos); g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = S.length; S.pos = pos;
      const h = new THREE.InstancedBufferGeometry(), dim = new Float32Array(S.length * 3), D = BOX[type] ?? [0.2, 0.14, type === 'sitting' ? 1.2 : 1.7]; for (let i = 0; i < S.length; i++) dim.set(D, i * 3); h.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0], 3)); h.setIndex([0, 1, 2, 0, 2, 3]); h.setAttribute('iPos', pos); h.setAttribute('iDim', new THREE.InstancedBufferAttribute(dim, 3)); h.instanceCount = S.length; h.boundingSphere = this.sphere; h.userData.shared = ['iPos']; const sh = this.W.mesh(h, this.mat.shadow, 780); sh.boundingSphere = this.sphere;
      for (const [sc, m] of [[this.W.scene, this.mat.color], [this.W.near, this.mat.depth]]) { const q = new THREE.Mesh(g, m); q.boundingSphere = this.sphere; q.matrixAutoUpdate = false; sc.add(q); this.W.sink?.push(q); }
    }
    this.update(0, 0); return this;
  }

  update(dt, t) {
    const P = this.light ? this.phase(t) : null;
    for (const type in this.sets) { const S = this.sets[type]; S.forEach((o, i) => {
      if (o.kerb) { const d = (P.k + o.side) & 1, A = o.kerb[d], B = o.kerb[1 - d], w = Math.abs(B - A), m = Math.max(0, Math.min(w, (P.tau - o.delay) * o.walk)), go = m > 0 && m < w, f = Math.sign(B - A) * (m < w ? 1 : -1); o.px = A + Math.sign(B - A) * m; o.pz = o.z; S.pos.setXYZW(i, o.px, o.y, o.pz, (f * PI) / 2 + (go ? 0 : 100)); return; }
      const s = ((((o.off + (o.sig ? P.d : o.v * t)) % o.len) + o.len) % o.len); o.px = o.x + o.dx * s; o.pz = o.z + o.dz * s; S.pos.setXYZW(i, o.px, o.y, o.pz, o.yaw ?? Math.atan2(o.dx, o.dz)); }); S.pos.needsUpdate = true; }
    const F = this.W.fx; if (!F?.glow) return;
    for (const [x, y, z, s, c] of this.halos) F.glow(x, y, z, s, c, 0.6);
    for (const o of this.beacons) for (const s of [0, 1]) { const k = beacon(t, o.seed % 1, s); if (o.lamps) { const l = o.lamps[s]; l.k = k; l.x = o.px; l.z = o.pz + 0.6; } if (k > 0.02) F.glow(o.px + (s ? 0.35 : -0.35), o.y + (o.top ?? 1.7), o.pz + 0.2, 1.5 + k * 2.6, s ? [0.1, 0.34, 2.2] : [2.4, 0.1, 0.06], k); }
    if (this.night) for (const type of ['car', 'taxi', 'police', 'van', 'bus']) for (const o of this.sets[type] ?? []) if (o.pz > -120) { const to = Math.cos(Math.atan2(o.dx, o.dz)) > 0; F.glow(o.px, o.y + 0.75, o.pz + (to ? 2.4 : 2.3), to ? 1.7 : 0.9, to ? [0.9, 0.78, 0.6] : [0.9, 0.05, 0.03], 0.55); }
  }
}
export const dropStreetCache = () => { for (const k in cache) cache[k].dispose(); cache = {}; };
