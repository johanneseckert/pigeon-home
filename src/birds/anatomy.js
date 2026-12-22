import * as THREE from 'three';
import { frameAt, pointAt, norm, cross, spineAt } from './form.js';
import { BONE, stationBone, rng } from './plumage.js';

const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const keys = (t, k) => {
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    let u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
    u = u * u * (3 - 2 * u);
    return lerp(k[i - 1][1], k[i][1], u);
  }
  return k[k.length - 1][1];
};

export const KIND = { skin: 0, beak: 1, cere: 2, scale: 3, claw: 4, ring: 5 };

/** Eye placement solved on the head surface so the globe sits in the skull. */
export const EYE = (() => {
  const want = [0.2093, 0.1362];
  let best = 1e9, sb = 0, tb = 0;
  for (let s = 41; s < 46.5; s += 0.05) for (let d = 50; d < 120; d += 1) {
    const p = pointAt(s, (d * Math.PI) / 180);
    const e = (p[1] - want[0]) ** 2 + (p[2] - want[1]) ** 2;
    if (e < best) { best = e; sb = s; tb = d; }
  }
  const f = frameAt(sb, (tb * Math.PI) / 180);
  const n = norm([f.n[0], f.n[1] * 0.35 + 0.05, f.n[2] * 0.5 + 0.16]);
  return { p: f.p, n, radius: 0.0056, centre: add(f.p, n, -0.0043) };
})();

export const LEG = {
  knee: [0.02, 0.064, 0.05], ankle: [0.0195, 0.0335, 0.0285], foot: [0.0205, 0.0052, 0.0405],
};

class Solid {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.kind = []; this.bone = []; this.grip = []; this.jaw = []; this.reg = []; this.lean = []; this.idx = [];
    this.count = 0;
  }

  /** fn(u, v) returns { p, bone, kind, grip?, jaw?, reg? }; normals come from the finished surface. */
  grid(nu, nv, fn, flip = false) {
    const base = this.count, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const o = fn(i / nu, j / nv);
      P.push(o.p);
      this.pos.push(...o.p); this.uv.push(i / nu, j / nv); this.kind.push(o.kind); this.bone.push(...o.bone);
      this.grip.push(...(o.grip ?? [0, 0, 0])); this.jaw.push(o.jaw ?? 0); this.reg.push(...(o.reg ?? [0, 0])); this.lean.push(...(o.lean ?? [0, 0, 0]));
      this.count++;
    }
    const w = nu + 1, N = P.map(() => [0, 0, 0]);
    if (flip === 'auto') { // closed shapes: wind outward by signed volume
      let vol = 0; const c = P.reduce((q, p) => add(q, p, 1 / P.length), [0, 0, 0]);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = add(P[j * w + i], c, -1), b = add(P[(j + 1) * w + i], c, -1), d = add(P[j * w + i + 1], c, -1), x = cross(b, d); vol += a[0] * x[0] + a[1] * x[1] + a[2] * x[2]; }
      flip = vol < 0;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      for (const t of flip ? [[a, b, c], [b, d, c]] : [[a, c, b], [b, c, d]]) {
        this.idx.push(base + t[0], base + t[1], base + t[2]);
        const n = cross(add(P[t[1]], P[t[0]], -1), add(P[t[2]], P[t[0]], -1));
        for (const k of t) N[k] = add(N[k], n);
      }
    }
    for (let j = 0; j <= nv; j++) { // weld the u seam
      const a = j * w, b = a + nu;
      if (Math.hypot(...add(P[a], P[b], -1)) < 1e-7) N[a] = N[b] = add(N[a], N[b]);
    }
    for (const n of N) this.nor.push(...norm(n));
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    const f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('aKind', f(this.kind, 1)); g.setAttribute('aBone', f(this.bone, 3)); g.setAttribute('aGrip', f(this.grip, 3));
    g.setAttribute('aJaw', f(this.jaw, 1)); g.setAttribute('aReg', f(this.reg, 2)); g.setAttribute('aLean', f(this.lean, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** Beak axis: slightly downcurved, starting inside the face feathers. */
export const JAW = [0, 0.2008, 0.1515];
const beakPt = (t, len) => [0, 0.2022 - 0.0042 * t - 0.0017 * Math.pow(t, 3.4), 0.1512 + len * t];

export function buildSolid(air) {
  const m = new Solid();
  const head = [BONE.head, BONE.head, 0];

  m.grid(44, 96, (u, v) => {
    const s = lerp(8.4, 47, v), th = (u - 0.5) * 2 * Math.PI;
    const f = frameAt(s, th, 1), end = v < 0.004 ? 0.2 : v > 0.996 ? 0.35 : 1;
    const c = spineAt(s), k = s > 41 ? -0.0005 : -0.0013, q = add(f.p, f.n, k), g = air.frame(s, th), w = add(add(g.p, g.n, k), q, -1);
    return { lean: w.map((x) => x * end), p: [q[0] * end, lerp(c.y, q[1], end), lerp(c.z, q[2], end)], kind: KIND.skin, bone: stationBone(s), reg: [s, Math.abs(u - 0.5) * 360] };
  }, 'auto');

  const W = [[0, 4.1], [0.25, 3.35], [0.52, 2.45], [0.76, 2.25], [0.92, 1.55], [1, 0.35]];
  const H = [[0, 3.7], [0.25, 3.05], [0.52, 2.35], [0.76, 2.2], [0.92, 1.55], [1, 0.3]];
  m.grid(24, 26, (u, v) => {
    const a = (u - 0.5) * 2 * Math.PI, c = beakPt(v, 0.0188), w = keys(v, W) * 1e-3, h = keys(v, H) * 1e-3;
    const y = Math.cos(a);
    return { p: [Math.sin(a) * w * (y < 0 ? 0.96 : 1), c[1] + (y > 0 ? y * h : y * (0.35 + 0.5 * (1 - v)) * 1e-3), c[2]], kind: KIND.beak, bone: head, reg: [v, 0] };
  }, 'auto');
  m.grid(20, 20, (u, v) => {
    const a = (u - 0.5) * 2 * Math.PI, c = beakPt(v * 0.95, 0.0184), w = keys(v, W) * 0.88e-3, h = keys(v, H) * 0.74e-3;
    const y = Math.cos(a);
    return { p: [Math.sin(a) * w, c[1] - 0.0006 + (y > 0 ? y * 0.0003 : y * h), c[2]], kind: KIND.beak, bone: head, jaw: 1, reg: [v, 1] };
  }, 'auto');

  // cere: a pair of chalky, heart-shaped lobes that emerge from the forehead feathers and taper onto the beak
  m.grid(36, 24, (u, v) => {
    const a = (u - 0.5) * 2 * Math.PI, x0 = Math.sin(a), up = Math.cos(a), t = v;
    const prof = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.7), cleft = Math.exp(-((x0 / 0.26) ** 2)) * Math.max(0, up);
    const w = 4.4 * prof * (1.02 - 0.36 * t), h = 3.1 * prof * (1.05 - 0.3 * t) * (1 - 0.3 * cleft);
    const z = lerp(0.1505, 0.1642, t), c = beakPt(Math.max(0, (z - 0.1512) / 0.0188), 0.0188);
    const bump = 1 + 0.05 * Math.sin(a * 5 + t * 9) * prof;
    return { p: [x0 * w * bump * 1e-3, c[1] + 0.0021 * (1 - 0.35 * t) + (up > 0 ? up * h * bump : up * 0.9) * 1e-3, z], kind: KIND.cere, bone: head, reg: [t, 0] };
  }, 'auto');

  for (const sd of [1, -1]) {
    const n = [EYE.n[0] * sd, EYE.n[1], EYE.n[2]], c = [EYE.centre[0] * sd, EYE.centre[1], EYE.centre[2]];
    const a1 = norm(cross([0, 1, 0], n)), b1 = cross(n, a1);
    m.grid(32, 8, (u, v) => {
      const a = u * 2 * Math.PI, r = lerp(0.0041, 0.0061, v), up = 0.0042 + 0.0006 * Math.sin(Math.PI * Math.min(1, v * 1.15)) - v * v * 0.0022;
      const e = 1 + 0.05 * Math.cos(2 * a);
      let q = add(c, n, up);
      q = add(q, a1, Math.cos(a) * r * e);
      return { p: add(q, b1, Math.sin(a) * r * 0.95), kind: KIND.ring, bone: head, reg: [v, 0] };
    });
  }

  for (const sd of [1, -1]) buildLeg(m, sd);
  return m.geometry();
}

function buildLeg(m, sd) {
  const b0 = sd > 0 ? BONE.legL : BONE.legR;
  const K = LEG.knee, A = LEG.ankle, F = LEG.foot;
  const X = (p) => [p[0] * sd, p[1], p[2]];

  m.grid(18, 12, (u, v) => { // feathered tibia
    const a = u * 2 * Math.PI, c = [0, 1, 2].map((i) => lerp(K[i], A[i], v));
    const r = lerp(0.0125, 0.0028, Math.pow(v, 0.72));
    return { p: X([c[0] + Math.cos(a) * r * 0.9, c[1] + Math.sin(a) * r * 0.55, c[2] + Math.sin(a) * r * 0.85]), kind: KIND.skin, bone: [b0, b0, 0], reg: [18, 150] };
  }, 'auto');

  const d = norm(add(F, A, -1)), sx = [1, 0, 0], sf = norm(cross(d, sx));
  m.grid(14, 22, (u, v) => { // scaled tarsus
    const a = u * 2 * Math.PI, t = lerp(-0.1, 1.02, v), c = [0, 1, 2].map((i) => lerp(A[i], F[i], t));
    const r = (1.75 + 1.15 * Math.exp(-((t / 0.13) ** 2)) + 0.75 * Math.exp(-(((t - 1) / 0.13) ** 2))) * 1e-3;
    const p = add(add(c, sx, Math.cos(a) * r * 0.86), sf, Math.sin(a) * r * 1.12);
    return { p: X(p), kind: KIND.scale, bone: t < 0.06 ? [b0, b0 + 1, 0.5 + t * 8 < 1 ? Math.max(0, 0.5 + t * 8) : 1] : [b0 + 1, b0 + 2, Math.max(0, (t - 0.9) * 8) > 1 ? 1 : Math.max(0, (t - 0.9) * 8)], reg: [t * 28, 0] };
  }, 'auto');

  const toes = [[-26, 0.0185, 0], [3, 0.0265, 0], [33, 0.0205, 0], [176, 0.0105, 1]];
  for (const [deg, len, hind] of toes) {
    const a0 = (deg * Math.PI) / 180, dx = Math.sin(a0), dz = Math.cos(a0), claw = hind ? 0.0052 : 0.0064, tot = len + claw;
    const Rp = 0.0135, sg = Math.sign(dz);
    const flat = (l) => {
      const y = 0.0021 + 0.0007 * Math.abs(Math.sin((l / len) * Math.PI * (hind ? 1.5 : 2.6))) * (l < len ? 1 : 0) - (l > len ? 0.0016 * ((l - len) / claw) ** 1.6 : 0);
      return [F[0] + dx * l, l < 0.004 ? lerp(F[1], y, l / 0.004) : y, F[2] + dz * l];
    };
    const grip = (l) => { // wraps a round perch below the foot
      const an = l / (Rp + 0.002), r = Rp + 0.0022;
      return [F[0] + dx * l * 0.8, F[1] - 0.0052 - Rp + r * Math.cos(an), F[2] + sg * r * Math.sin(an)];
    };
    const tube = (from, to, nv, rad, kind) => m.grid(10, nv, (u, v) => {
      const l = lerp(from, to, v), a = u * 2 * Math.PI, e = 0.0006, r = rad(v, l);
      const ring = (fn) => {
        const p = fn(l), t = norm(add(fn(l + e), fn(l - e), -1)), s = norm(cross([0, 1, 0], t)), n = cross(t, s);
        return add(add(p, s, Math.cos(a) * r), n, Math.sin(a) * r * 0.88);
      };
      const p = X(ring(flat)), g = X(ring(grip));
      return { p, grip: add(g, p, -1), kind, bone: [b0 + 2, b0 + 2, 0], reg: [l * 1000, 0] };
    }, 'auto');
    tube(-0.001, len, 22, (v, l) => (lerp(2.15, 1.45, v) + 0.28 * Math.abs(Math.sin((l / len) * Math.PI * (hind ? 1.5 : 2.6)))) * 1e-3 * (v > 0.97 ? 0.8 : 1), KIND.scale);
    tube(len - 0.0008, tot, 10, (v) => lerp(1.05, 0.12, Math.pow(v, 0.85)) * 1e-3, KIND.claw);
  }
}

/** Short soft feathers over the tibia. */
export function buildThighFeathers(seed = 11) {
  const R = rng(seed), out = [];
  for (const sd of [1, -1]) for (let i = 0; i < 120; i++) {
    const v = Math.pow(R(), 0.8) * 0.93, a = R() * 6.283, r = lerp(0.0125, 0.003, Math.pow(v, 0.72));
    const K = LEG.knee, A = LEG.ankle, c = [0, 1, 2].map((k) => lerp(K[k], A[k], v));
    const n = norm([Math.cos(a) * 0.9, Math.sin(a) * 0.55, Math.sin(a) * 0.85]);
    const root = [(c[0] + Math.cos(a) * r * 0.9) * sd, c[1] + Math.sin(a) * r * 0.55, c[2] + Math.sin(a) * r * 0.85];
    const nn = [n[0] * sd, n[1], n[2]], dir = norm(add([sd * (A[0] - K[0]), A[1] - K[1], A[2] - K[2]], nn, 0.004)), len = lerp(0.014, 0.0068, v);
    const tip = add(root, dir, len), mid = add(add(root, dir, len / 2), nn, 0.0008);
    out.push({
      root: add(root, nn, -0.0006), tip, ctrl: [0, 1, 2].map((k) => 2 * mid[k] - 0.5 * (root[k] + tip[k])), n: nn, hw: len * 0.4, s: 18, d: 150, len, r: R(),
      layer: 0, bone: [sd > 0 ? BONE.legL : BONE.legR, sd > 0 ? BONE.legL : BONE.legR, 0], puff: 0.5, under: false,
    });
  }
  return out;
}
