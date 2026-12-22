import * as THREE from 'three';
import { rng } from '../birds/plumage.js';
import { facadeMaterial } from './facade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), _u = V(), _v = V(), _n = V(), _e = V();

/** Drop the CPU copy once a buffer lives on the GPU; an endless city would otherwise pile it up. */
function release() { this.array = null; }

class Grow {
  constructor(T, n) { this.T = T; this.n = n; this.a = new T(n * 4096); this.len = 0; }
  put(...v) { if (this.len + v.length > this.a.length) { const b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } for (let i = 0; i < v.length; i++) this.a[this.len++] = v[i]; }
  attr(norm = false) { return new THREE.BufferAttribute(this.a.slice(0, this.len), this.n, norm).onUpload(release); }
}

class Bucket {
  constructor() {
    this.p = new Grow(Float32Array, 3); this.n = new Grow(Int8Array, 4); this.uv = new Grow(Float32Array, 2);
    this.a = new Grow(Uint8Array, 4); this.b = new Grow(Uint8Array, 4); this.t = new Grow(Uint8Array, 4); this.i = new Grow(Uint32Array, 1); this.count = 0;
  }
}
class Panes { constructor() { this.p = new Grow(Float32Array, 3); this.n = new Grow(Float32Array, 3); this.uv = new Grow(Float32Array, 2); this.w = new Grow(Float32Array, 4); this.s = new Grow(Float32Array, 2); this.i = new Grow(Uint32Array, 1); this.count = 0; } }

class Faces { constructor() { this.p = new Grow(Float32Array, 3); this.n = new Grow(Float32Array, 3); this.uv = new Grow(Float32Array, 2); this.f = new Grow(Float32Array, 4); this.g = new Grow(Float32Array, 4); this.t = new Grow(Uint8Array, 4); this.i = new Grow(Uint32Array, 1); this.count = 0; } }

const b255 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Builds a whole city from measured parts. Everything is in metres and lands in chunks along x for culling. */
export class Kit {
  constructor(lib, { chunk = 26, seed = 1 } = {}) {
    this.lib = lib; this.size = chunk; this.R = rng(seed);
    this.solid = new Map(); this.panes = new Map(); this.inst = new Map(); this.faces = new Map(); this.leds = new Map();
    this.defaults = { m: 'concrete', tint: [0.5, 0.5, 0.5], flag: 0, dirt: 0, occ: 1, glow: 0, seed: 0 };
    this.group = 'near';
  }

  rand(a = 0, b = 1) { return a + (b - a) * this.R(); }
  pick(a) { return a[Math.floor(this.R() * a.length)]; }
  /** Small natural variation around a tint (0.5 = as scanned). */
  shade(t = [0.5, 0.5, 0.5], k = 0.12) { const g = 1 + (this.R() - 0.5) * 2 * k, w = (this.R() - 0.5) * k * 0.6; return [t[0] * g * (1 + w), t[1] * g, t[2] * g * (1 - w)]; }

  bucket(map, x, C) { const k = `${this.group}:${Math.floor(x / this.size)}`; let b = map.get(k); if (!b) map.set(k, (b = new C())); return b; }

  vert(b, p, n, u, v, o, dirt, occ) {
    b.p.put(p.x, p.y, p.z); b.n.put(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0); b.uv.put(u, v);
    b.a.put(o.id, o.flag, b255(o.seed), b255(o.glow)); b.b.put(b255(dirt), b255(occ), b255(o.pool ?? 0), 0); b.t.put(b255(o.tint[0]), b255(o.tint[1]), b255(o.tint[2]), 255);
    return b.count++;
  }

  opts(o) { const q = { ...this.defaults, ...o }; q.id = this.lib.id(q.m); return q; }

  axes(n) { if (Math.abs(n.y) > 0.92) { _u.set(1, 0, 0); _v.set(0, 0, -Math.sign(n.y)); } else { _u.crossVectors(UP, n).normalize(); _v.crossVectors(n, _u); } }

  /** Convex polygon, counter-clockwise from outside. Per-corner dirt / occ arrays optional; `n` overrides the flat normal. */
  poly(P, o) {
    o = o.id === undefined ? this.opts(o) : o;
    _e.set(0, 0, 0); for (let i = 1; i < P.length - 1; i++) _e.add(_n.crossVectors(_u.copy(P[i]).sub(P[0]), _v.copy(P[i + 1]).sub(P[0])));
    if (_e.lengthSq() < 1e-14) return;
    _n.copy(_e).normalize(); this.axes(_n); const nn = _n.clone(); if (o.along && Math.abs(o.along.dot(nn)) < 0.8) { _u.copy(o.along).addScaledVector(nn, -o.along.dot(nn)).normalize(); _v.crossVectors(nn, _u); } const uu = _u.clone(), vv = _v.clone();
    let cx = 0; for (const p of P) cx += p.x / P.length;
    const b = this.bucket(this.solid, cx, Bucket), du = o.du ?? 0, dv = o.dv ?? 0;
    const id = P.map((p, i) => { let u = p.dot(uu) + du, v = p.dot(vv) + dv; if (o.rot) [u, v] = [v, -u]; return this.vert(b, p, o.n?.[i] ?? nn, u, v, o, Array.isArray(o.dirt) ? o.dirt[i] : o.dirt, Array.isArray(o.occ) ? o.occ[i] : o.occ); });
    for (let i = 1; i < id.length - 1; i++) b.i.put(id[0], id[i], id[i + 1]);
  }

  quad(a, b, c, d, o) { this.poly([a, b, c, d], o); }

  /** Box with optional chamfer. `skip` lists faces to omit: l r b t k f (left right bottom top back front). */
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const q = this.opts(o), e = Math.min(o.bevel ?? 0, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01), s = o.skip ?? '';
    const P = o.map ?? ((x, y, z) => V(x, y, z)), D = q.dirt, top = (d) => (Array.isArray(d) ? d : [d * 0.35, d * 0.35, d, d]), F = { ...q, dirt: top(D) };
    const X0 = x0 + e, X1 = x1 - e, Y0 = y0 + e, Y1 = y1 - e, Z0 = z0 + e, Z1 = z1 - e;
    if (!s.includes('f')) this.poly([P(X0, Y0, z1), P(X1, Y0, z1), P(X1, Y1, z1), P(X0, Y1, z1)], F);
    if (!s.includes('k')) this.poly([P(X1, Y0, z0), P(X0, Y0, z0), P(X0, Y1, z0), P(X1, Y1, z0)], F);
    if (!s.includes('r')) this.poly([P(x1, Y0, Z1), P(x1, Y0, Z0), P(x1, Y1, Z0), P(x1, Y1, Z1)], F);
    if (!s.includes('l')) this.poly([P(x0, Y0, Z0), P(x0, Y0, Z1), P(x0, Y1, Z1), P(x0, Y1, Z0)], F);
    if (!s.includes('t')) this.poly([P(X0, y1, Z1), P(X1, y1, Z1), P(X1, y1, Z0), P(X0, y1, Z0)], { ...q, dirt: typeof D === 'number' ? D * 0.5 : 0 });
    if (!s.includes('b')) this.poly([P(X0, y0, Z0), P(X1, y0, Z0), P(X1, y0, Z1), P(X0, y0, Z1)], { ...q, occ: 0.6 });
    if (e > 0) {
      const E = (a, b, c, d) => this.poly([a, b, c, d], q);
      E(P(X0, Y1, z1), P(X1, Y1, z1), P(X1, y1, Z1), P(X0, y1, Z1)); E(P(X1, Y1, z0), P(X0, Y1, z0), P(X0, y1, Z0), P(X1, y1, Z0));
      E(P(x1, Y1, Z1), P(x1, Y1, Z0), P(X1, y1, Z0), P(X1, y1, Z1)); E(P(x0, Y1, Z0), P(x0, Y1, Z1), P(X0, y1, Z1), P(X0, y1, Z0));
      E(P(X1, Y0, z1), P(x1, Y0, Z1), P(x1, Y1, Z1), P(X1, Y1, z1)); E(P(x0, Y0, Z1), P(X0, Y0, z1), P(X0, Y1, z1), P(x0, Y1, Z1));
      E(P(x1, Y0, Z0), P(X1, Y0, z0), P(X1, Y1, z0), P(x1, Y1, Z0)); E(P(X0, Y0, z0), P(x0, Y0, Z0), P(x0, Y1, Z0), P(X0, Y1, z0));
      E(P(X0, y0, Z1), P(X1, y0, Z1), P(X1, Y0, z1), P(X0, Y0, z1));
      const C = (a, b, c) => this.poly([a, b, c], q);
      C(P(X1, Y1, z1), P(x1, Y1, Z1), P(X1, y1, Z1)); C(P(x0, Y1, Z1), P(X0, Y1, z1), P(X0, y1, Z1)); C(P(x1, Y1, Z0), P(X1, Y1, z0), P(X1, y1, Z0)); C(P(X0, Y1, z0), P(x0, Y1, Z0), P(X0, y1, Z0));
    }
  }

  /** Timber or steel section between two points, grain running along it. */
  beam(a, b, w, h, o = {}) {
    const X = V().copy(b).sub(a), L = X.length(); X.normalize(); const Z = V().crossVectors(X, Math.abs(X.y) > 0.98 ? V(0, 0, 1) : UP).normalize(), Y = V().crossVectors(Z, X);
    this.box(0, -h / 2, -w / 2, L, h / 2, w / 2, { m: 'roughwood', bevel: Math.min(w, h) * 0.07, flag: 2, du: this.R() * 5, dv: this.R() * 5, along: X, ...o, map: (u, v, n) => a.clone().addScaledVector(X, u).addScaledVector(Y, v).addScaledVector(Z, n) });
  }

  /** Sweeps a 2D profile [[a, b], ...] along +dir from `from`, with a = side axis and b = up axis. Smooths shallow angles. */
  sweep(profile, from, dir, len, side, up, o = {}) {
    const q = this.opts(o), A = profile.map(([a, b]) => from.clone().addScaledVector(side, a).addScaledVector(up, b)), B = A.map((p) => p.clone().addScaledVector(dir, len)), fn = [];
    for (let i = 0; i < A.length - 1; i++) fn.push(V().crossVectors(dir, V().copy(A[i + 1]).sub(A[i])).normalize().multiplyScalar(o.flip ? -1 : 1));
    for (let i = 0; i < A.length - 1; i++) {
      const s = (j) => (j >= 0 && j < fn.length && fn[j].dot(fn[i]) > 0.72 ? fn[j].clone().add(fn[i]).normalize() : fn[i]), n0 = s(i - 1), n1 = s(i + 1);
      if (o.flip) this.poly([B[i], A[i], A[i + 1], B[i + 1]], { ...q, n: [n0, n0, n1, n1] }); else this.poly([A[i], B[i], B[i + 1], A[i + 1]], { ...q, n: [n0, n0, n1, n1] });
    }
    if (o.caps) { this.poly([...A].reverse(), q); this.poly(B, q); }
  }

  /** Surface of revolution around y. profile: [[radius, y], ...] bottom to top. */
  lathe(profile, x, y, z, seg, o = {}) {
    const q = this.opts(o), sq = o.square ? Math.PI / 4 : 0, b = this.bucket(this.solid, x, Bucket), N = profile.map((_, i) => { const a = profile[Math.max(0, i - 1)], c = profile[Math.min(profile.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; });
    let run = 0; const sx = o.sx ?? 1, sz = o.sz ?? 1, ring = []; const R0 = Math.max(...profile.map((p) => p[0]));
    profile.forEach((p, i) => {
      if (i) run += Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]);
      const row = [];
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2 + sq, c = Math.cos(a), s = Math.sin(a);
        _e.set(x + c * p[0] * sx, y + p[1], z - s * p[0] * sz); _n.set((c * N[i][0]) / sx, N[i][1], (-s * N[i][0]) / sz).normalize();
        row.push(this.vert(b, _e, _n, (k / seg) * Math.PI * 2 * R0 + (o.du ?? 0), run, q, typeof q.dirt === 'function' ? q.dirt(i / (profile.length - 1)) : q.dirt, typeof q.occ === 'function' ? q.occ(i / (profile.length - 1)) : q.occ));
      }
      ring.push(row);
    });
    for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < seg; k++) { const a = ring[i][k], c = ring[i][k + 1], d = ring[i + 1][k + 1], e = ring[i + 1][k]; b.i.put(a, c, d, a, d, e); }
  }

  /** Round bar or cable through points. */
  tube(P, r, seg = 6, o = {}) {
    const q = this.opts(o), n = P.length; let N = null, run = 0, prev = null;
    const b = this.bucket(this.solid, P[n >> 1].x, Bucket);
    for (let i = 0; i < n; i++) {
      const t = V().copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
      if (!N) N = V().crossVectors(t, Math.abs(t.y) < 0.95 ? UP : V(1, 0, 0)).normalize(); else N.addScaledVector(t, -N.dot(t)).normalize();
      const B = V().crossVectors(t, N), R = typeof r === 'function' ? r(i / (n - 1)) : r, row = [];
      if (i) run += P[i].distanceTo(P[i - 1]);
      for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2; _n.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a)); _e.copy(P[i]).addScaledVector(_n, R); row.push(this.vert(b, _e, _n, (k / seg) * Math.PI * 2 * R, run, q, q.dirt, q.occ)); }
      if (prev) for (let k = 0; k < seg; k++) b.i.put(prev[k], row[k], row[k + 1], prev[k], row[k + 1], prev[k + 1]);
      prev = row;
    }
  }
  bar(a, b, r, seg, o) { this.tube([a, b], r, seg, o); }
  cable(a, b, sag, r = 0.008, o = {}) { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); P.push(p); } this.tube(P, r, 5, { m: 'gravel', ...o }); return P; }

  /** Window pane with a room behind it. a..d counter-clockwise from bottom left. */
  pane(a, b, c, d, { lit = 0, seed = this.R() * 100 } = {}) {
    const g = this.bucket(this.panes, (a.x + c.x) / 2, Panes), n = V().crossVectors(V().copy(b).sub(a), V().copy(d).sub(a)).normalize(), w = a.distanceTo(b), h = a.distanceTo(d), k = g.count;
    for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]]) { g.p.put(p.x, p.y, p.z); g.n.put(n.x, n.y, n.z); g.uv.put(u, v); g.w.put(seed, lit, 0, 0); g.s.put(w, h); }
    g.i.put(k, k + 1, k + 2, k, k + 2, k + 3); g.count += 4;
  }

  /** LED wall, a..d counter-clockwise from bottom left. Draws only where the city loaded a screen material. */
  screen(a, b, c, d) {
    const g = this.bucket(this.leds, (a.x + c.x) / 2, Panes), n = V().crossVectors(V().copy(b).sub(a), V().copy(d).sub(a)).normalize(), w = a.distanceTo(b), h = a.distanceTo(d), k = g.count, seed = this.R(), slot = (this.slot = (this.slot ?? Math.floor(this.R() * 4)) + 1);
    for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]]) { g.p.put(p.x, p.y, p.z); g.n.put(n.x, n.y, n.z); g.uv.put(u, v); g.w.put(seed, h > w ? 1 : 0, slot, 0); g.s.put(w, h); }
    g.i.put(k, k + 1, k + 2, k, k + 2, k + 3); g.count += 4;
  }

  /** Patterned facade from (x0,z0) to (x1,z1), counter-clockwise seen from outside, between y0 and y1. style: 0 Berlin 1 Venice 2 New York 3 curtain wall */
  facade(x0, z0, x1, z1, y0, y1, { m = 'plastergrey', tint = [0.5, 0.5, 0.5], floor = 3.4, pitch = 2.3, win = [1.1, 1.9], style = 0, lit = 0.2, seed = this.R() * 50 } = {}) {
    const g = this.bucket(this.faces, (x0 + x1) / 2, Faces), w = Math.hypot(x1 - x0, z1 - z0), h = y1 - y0, n = V().crossVectors(V(x1 - x0, 0, z1 - z0), UP).normalize(), fh = h / Math.max(1, Math.round(h / floor)), pw = w / Math.max(1, Math.round(w / pitch)), k = g.count;
    for (const [x, y, z, u, v] of [[x0, y0, z0, 0, 0], [x1, y0, z1, w, 0], [x1, y1, z1, w, h], [x0, y1, z0, 0, h]]) { g.p.put(x, y, z); g.n.put(n.x, n.y, n.z); g.uv.put(u, v); g.f.put(fh, pw, Math.min(win[0], pw * 0.94), Math.min(win[1], fh * 0.94)); g.g.put(seed, lit, this.lib.id(m), style); g.t.put(b255(tint[0]), b255(tint[1]), b255(tint[2]), v ? 0 : b255(Math.min(1, h / 12))); }
    g.i.put(k, k + 1, k + 2, k, k + 2, k + 3); g.count += 4;
  }

  /** Queue one instanced unit (tile, brick, slate ...). */
  unit(type, p, quat, stretch, tint, seed = this.R()) {
    const k = `${type}:${this.group}:${Math.floor(p.x / this.size)}`; let g = this.inst.get(k); if (!g) this.inst.set(k, (g = { type, p: new Grow(Float32Array, 4), q: new Grow(Float32Array, 4), t: new Grow(Uint8Array, 4), n: 0, box: new THREE.Box3() }));
    g.p.put(p.x, p.y, p.z, stretch); g.q.put(quat.x, quat.y, quat.z, quat.w); g.t.put(b255(tint[0]), b255(tint[1]), b255(tint[2]), b255(seed)); g.n++; g.box.expandByPoint(p);
  }

  /** Uploads everything collected so far, one mesh group per step, so a new block never costs a frame. */
  *steps(W) {
    const { scene, near, far, lib: L, units } = W, sink = [];
    const add = (sc, g, m, box) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; if (box) { g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); } sc.add(o); sink.push(o); return o; };
    const geo = (b, map) => { const g = new THREE.BufferGeometry(); for (const [k, src, norm] of map) g.setAttribute(k, b[src].attr(norm)); g.setIndex(b.i.attr()); g.computeBoundingSphere(); return g; };
    const cast = (k, g) => { if (!k.startsWith('far')) add(near, g, L.depth); if (!k.startsWith('mid')) add(far, g, L.depth); else add(far, g, L.depth); };
    for (const [k, b] of this.solid) { const g = geo(b, [['position', 'p'], ['normal', 'n', true], ['uv', 'uv'], ['aA', 'a'], ['aB', 'b', true], ['aTint', 't', true]]); add(scene, g, L.solid); cast(k, g); yield; }
    for (const b of this.panes.values()) add(scene, geo(b, [['position', 'p'], ['normal', 'n'], ['uv', 'uv'], ['aWin', 'w'], ['aSize', 's']]), L.glass);
    if (L.screen) for (const b of this.leds.values()) add(scene, geo(b, [['position', 'p'], ['normal', 'n'], ['uv', 'uv'], ['aWin', 'w'], ['aSize', 's']]), L.screen);
    if (this.panes.size + this.leds.size) yield;
    for (const [k, b] of this.faces) { const g = geo(b, [['position', 'p'], ['normal', 'n'], ['uv', 'uv'], ['aF', 'f'], ['aG', 'g'], ['aTint', 't', true]]); L.facade ??= facadeMaterial(L); add(scene, g, L.facade); cast(k, g); yield; }
    for (const b of this.inst.values()) {
      const U = units[b.type], M = ((L.unit ??= {})[b.type] ??= L.instanced(U.layer, U.flag)), g = new THREE.InstancedBufferGeometry();
      for (const a in U.geometry.attributes) g.setAttribute(a, U.geometry.attributes[a]); g.setIndex(U.geometry.index); g.userData.shared = Object.keys(U.geometry.attributes);
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(b.p.a.slice(0, b.p.len), 4).onUpload(release)); g.setAttribute('iQuat', new THREE.InstancedBufferAttribute(b.q.a.slice(0, b.q.len), 4).onUpload(release)); g.setAttribute('iTint', new THREE.InstancedBufferAttribute(b.t.a.slice(0, b.t.len), 4, true).onUpload(release)); g.instanceCount = b.n;
      const box = b.box.expandByScalar(0.6); add(scene, g, M.color, box); add(near, g, M.depth, box); yield;
    }
    this.solid.clear(); this.panes.clear(); this.inst.clear(); this.faces.clear(); this.leds.clear(); W.sink?.push(...sink);
    return sink;
  }
  build(W) { const it = this.steps(W); let r; do r = it.next(); while (!r.done); return r.value; }
}

/** Frees one mesh without touching buffers that other tiles still share. */
export function freeMesh(m) {
  m.removeFromParent(); const g = m.geometry; if (g.userData.freed) return; g.userData.freed = true;
  if (g.userData.shared) { for (const a of g.userData.shared) g.deleteAttribute(a); g.setIndex(null); }
  g.dispose(); if (m.userData.ownMaterial) m.material.dispose();
}
export { V };
