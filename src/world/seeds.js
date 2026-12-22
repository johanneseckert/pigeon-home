import * as THREE from 'three';
import { rng } from '../birds/plumage.js';
import { FLAG } from './material.js';

/** Pecks in a full dish, and in a handful strewn loose. */
export const BITES = 6, HANDFUL = 4;
const GRAINS = 460, LOOSE = 150, SPILL = 18, HEAP = 0.138, REACH = 21;

// maize is a flat tooth, wheat a long drop, peas are round. Everything is 1.5 times life size, like the birds.
const KINDS = [
  { name: 'maize', share: 0.62, max: 2300, m: 'enamel', s: [0.0066, 0.0042, 0.0074], taper: 0.42, tint: [[1, 0.54, 0.07], [0.95, 0.44, 0.05], [1, 0.66, 0.2]] },
  { name: 'wheat', share: 0.26, max: 1000, m: 'plankpale', s: [0.0034, 0.0032, 0.0078], taper: 0.2, tint: [[1.1, 0.72, 0.36], [0.9, 0.55, 0.26]] },
  { name: 'pea', share: 0.12, max: 600, m: 'enamel', s: [0.0052, 0.0051, 0.0052], taper: 0, tint: [[0.42, 0.44, 0.13], [0.5, 0.46, 0.2], [0.09, 0.07, 0.06]] },
];

const PLATE = {
  // white enamel with a blue rim
  berlin: (k, x, y, z) => { k.lathe([[0.112, 0], [0.163, 0.03], [0.178, 0.034], [0.179, 0.037], [0.16, 0.035], [0.11, 0.009], [0.001, 0.008]], x, y, z, 30, { m: 'enamel', tint: [0.95, 0.96, 0.94], flag: FLAG.flat, dirt: 0.25 }); k.lathe([[0.1755, 0.0335], [0.1815, 0.0355], [0.1815, 0.0385], [0.1755, 0.0395]], x, y, z, 30, { m: 'enamel', tint: [0.03, 0.06, 0.24], flag: FLAG.flat }); },
  // terracotta saucer from under a flower pot
  venice: (k, x, y, z) => k.lathe([[0.125, 0], [0.163, 0.036], [0.17, 0.038], [0.171, 0.046], [0.158, 0.047], [0.146, 0.03], [0.118, 0.011], [0.001, 0.01]], x, y, z, 26, { m: 'clay', tint: [0.95, 0.8, 0.7], flag: FLAG.flat, dirt: 0.45 }),
  // aluminium pie tin
  newyork: (k, x, y, z) => k.lathe([[0.118, 0], [0.152, 0.038], [0.178, 0.041], [0.18, 0.045], [0.174, 0.046], [0.15, 0.042], [0.116, 0.005], [0.001, 0.004]], x, y, z, 30, { m: 'zinc', tint: [1.25, 1.28, 1.34], flag: FLAG.flat | FLAG.metal }),
};
export const plate = (city, k, f) => PLATE[city]?.(k, f.x, f.y, f.z);

function grain({ s, taper }) {
  const at = new THREE.IcosahedronGeometry(1, 1).getAttribute('position'), v = new THREE.Vector3(), n = new THREE.Vector3(), P = [], N = [], U = [], B = [];
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i); const w = 1 - taper * Math.max(0, v.z), dent = taper && v.z < -0.7 ? 0.1 : 0; n.set(v.x / s[0], v.y / s[1], v.z / s[2]).normalize();
    P.push(v.x * s[0] * w, v.y * s[1], v.z * s[2] * (1 - dent)); N.push(n.x, n.y, n.z); U.push(v.x * s[0], v.z * s[2]); B.push(0, 0.62 + 0.38 * Math.max(0, v.y) + 0.1 * Math.abs(v.z), 0, 0);
  }
  return { position: [P, 3], normal: [N, 3], uv: [U, 2], aB: [B, 4] };
}

/** Food along the way: every grain is its own instance, so a heap really gets smaller while you eat. */
export class Seeds {
  constructor(W) {
    this.sig = ''; this.hop = []; this.heaps = new Map(); const e = new THREE.Euler(), q = new THREE.Quaternion(), R = rng(7);
    this.turn = Array.from({ length: 256 }, () => { q.setFromEuler(e.set((R() - 0.5) * 1.1, R() * 6.283, (R() - 0.5) * 1.1)); return [q.x, q.y, q.z, q.w]; });
    this.kinds = KINDS.map((K) => {
      const g = new THREE.InstancedBufferGeometry(), at = [['iPos'], ['iQuat'], ['iTint']].map(([k]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(K.max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
      for (const [k, [a, n]] of Object.entries(grain(K))) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.instanceCount = 0; const m = W.lib.instanced(K.m, FLAG.flat);
      for (const [s, c] of [[W.scene, m.color], [W.near, m.depth]]) { const o = new THREE.Mesh(g, c); o.frustumCulled = false; o.matrixAutoUpdate = false; s.add(o); }
      return { ...K, g, at, n: 0 };
    });
  }

  /** Where each grain of a dish lies. Fixed for its lifetime; only the height of the heap changes. */
  heap(f) {
    let H = this.heaps.get(f); if (H) return H; const R = rng(Math.floor(Math.abs(f.x * 977)) + 11), n = f.loose ? LOOSE : GRAINS; H = [];
    for (let i = 0; i < n + (f.loose ? 0 : SPILL); i++) {
      const spill = i >= n, a = R() * 6.283, u = Math.sqrt(R()), r = spill ? 0.19 + R() * R() * 0.2 : HEAP * u, t = R(), k = t < KINDS[0].share ? 0 : t < KINDS[0].share + KINDS[1].share ? 1 : 2, T = KINDS[k].tint, j = 0.8 + R() * 0.35, c = T[Math.floor(R() * T.length)];
      let x = f.loose ? (R() + R() + R() - 1.5) * 0.36 : Math.cos(a) * r, z = f.loose ? (R() + R() - 1) * (f.thin ? 0.075 : 0.19) : Math.sin(a) * r;
      if (f.on) { const [x0, x1, z0, z1] = f.on; x = x0 + 0.03 + (x1 - x0 - 0.06) * ((R() + R()) / 2) - f.x; z = z0 + 0.03 + (z1 - z0 - 0.06) * R() - f.z; } // on a board: stay on it
      H.push({ x, z, r, spill, k, i: R(), y: R() * 0.004, up: f.loose ? (f.lie?.(f.x + x) ?? f.y) - f.y - (f.thin ? z * z * 4.6 : 0) : 0, q: Math.floor(R() * 256), l: 0.88 + R() * 0.26, c: [c[0] * j, c[1] * j, c[2] * j], s: R() });
    }
    this.heaps.set(f, H); return H;
  }

  /** A few grains jump out from under the beak. */
  toss(f, x, z = f.z, n = 4) {
    for (let i = 0; i < n && this.hop.length < 110; i++) { const k = Math.random() < 0.75 ? 0 : 1, T = KINDS[k].tint; this.hop.push({ f, k, x: f.x + (x - f.x) * 0.25, y: f.y + 0.05, z: f.z + (z - f.z) * 0.25 + (Math.random() - 0.5) * 0.08, vx: (Math.random() - 0.5) * 1.5, vy: 0.9 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 1.1, q: Math.floor(Math.random() * 256), c: T[Math.floor(Math.random() * T.length)], s: Math.random() }); }
  }

  put(K, x, y, z, l, q, c, s) { if (K.n >= K.max) return; const [P, Q, T] = K.at, i = K.n++, t = this.turn[q]; P.setXYZW(i, x, y, z, l); Q.setXYZW(i, t[0], t[1], t[2], t[3]); T.setXYZW(i, c[0], c[1], c[2], s); }

  update(list, x, dt = 0.016) {
    const near = list.filter((f) => Math.abs(f.x - x) < REACH); let live = false; for (const h of this.hop) if (!h.down) { live = true; h.vy -= 13 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt; const g = h.f.y + 0.004; if (h.y < g) { h.y = g; h.down = true; } }
    const sig = near.map((f) => `${f.x.toFixed(1)}:${f.left}`).join(); if (sig === this.sig && !live) return; this.sig = sig;
    for (const f of this.heaps.keys()) if (!list.includes(f)) this.heaps.delete(f); this.hop = this.hop.filter((h) => near.includes(h.f)); for (const K of this.kinds) K.n = 0;
    for (const f of near) {
      const a = f.left / f.full, R = HEAP * (0.5 + 0.5 * Math.sqrt(a)), H = f.loose ? 0 : 0.062 * a ** 0.8;
      for (const g of this.heap(f)) { if (!g.spill && g.i > (f.loose ? 0.06 + 0.94 * a : 0.05 + 0.95 * Math.sqrt(a))) continue; const y = f.y + g.up + (g.spill ? 0.0042 : f.loose ? 0.005 : 0.0145 + H * Math.max(0, 1 - (g.r / R) ** 2)) + g.y; this.put(this.kinds[g.k], f.x + g.x, y, f.z + g.z, g.l, g.q, g.c, g.s); }
    }
    for (const h of this.hop) this.put(this.kinds[h.k], h.x, h.y, h.z, 1, h.q, h.c, h.s); for (const K of this.kinds) { K.g.instanceCount = K.n; for (const q of K.at) q.needsUpdate = true; }
  }
}
