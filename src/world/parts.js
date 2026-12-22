import * as THREE from 'three';
import { V } from './kit.js';
import { FLAG } from './material.js';

const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const M = new THREE.Matrix4(), UP = V(0, 1, 0);
const quat = (X, Y, Z) => new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, Z));

// ---------------------------------------------------------------- instanced units

class Mesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.b = []; this.i = []; }
  v(p, n, u, v, occ = 1, dirt = 0) { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(u, v); this.b.push(dirt, occ, 0, 0); return this.p.length / 3 - 1; }
  grid(nu, nv, f, flip) { const id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) id.push(this.v(...f(i / nu, j / nv))); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) this.i.push(id[a], id[c], id[b], id[b], id[c], id[d]); else this.i.push(id[a], id[b], id[c], id[b], id[d], id[c]); } }
  face(P, n, occ, uv) { const id = P.map((p, k) => this.v(p, n, ...(uv ? uv[k] : [p[0] + p[2] * 0.3, p[1] + p[2]]), Array.isArray(occ) ? occ[k] : occ)); for (let k = 1; k < id.length - 1; k++) this.i.push(id[0], id[k], id[k + 1]); }
  geometry() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('aB', f(this.b, 4)); g.setIndex(this.i); return g; }
}

function brickUnit() {
  const m = new Mesh(), x = 0.12, y = 0.0355, d = 0.05, e = 0.0055;
  m.face([[-x + e, -y + e, 0], [x - e, -y + e, 0], [x - e, y - e, 0], [-x + e, y - e, 0]], [0, 0, 1], 1);
  m.face([[-x + e, y - e, 0], [x - e, y - e, 0], [x - e, y, -e], [-x + e, y, -e]], [0, 0.8, 0.6], 1); m.face([[-x + e, y, -e], [x - e, y, -e], [x - e, y, -d], [-x + e, y, -d]], [0, 1, 0], [0.9, 0.9, 0.5, 0.5]);
  m.face([[x - e, -y + e, 0], [-x + e, -y + e, 0], [-x + e, -y, -e], [x - e, -y, -e]], [0, -0.8, 0.6], 0.7); m.face([[x - e, -y, -e], [-x + e, -y, -e], [-x + e, -y, -d], [x - e, -y, -d]], [0, -1, 0], 0.35);
  for (const s of [1, -1]) { const q = (a) => (s > 0 ? a : a.reverse()); m.face(q([[s * (x - e), -y + e, 0], [s * x, -y + e, -e], [s * x, y - e, -e], [s * (x - e), y - e, 0]]), [s * 0.8, 0, 0.6], 0.9); m.face(q([[s * x, -y + e, -e], [s * x, -y + e, -d], [s * x, y - e, -d], [s * x, y - e, -e]]), [s, 0, 0], 0.8); }
  return m.geometry();
}

function coppoUnit() { // barrel tile and the channel beside it
  const m = new Mesh(), L = 0.42, t = 0.013;
  m.grid(7, 2, (u, v) => { const a = PI * u, r = lerp(0.074, 0.093, v), s = Math.sin(a); return [[-Math.cos(a) * r, s * r * 0.86 + 0.012 + v * 0.012, v * L], [-Math.cos(a), s * 1.15, 0.04], u * 0.27, v * L, lerp(0.4, 1, ss(0, 0.6, s)) * lerp(0.75, 1, v), (1 - s) * 0.35]; }, true);
  m.grid(7, 1, (u, v) => { const a = PI * u, r = 0.093 - v * t; return [[-Math.cos(a) * r, Math.sin(a) * r * 0.86 + 0.024, L], [0, 0, 1], u * 0.27, v * t, v ? 0.4 : 0.9]; }, true);
  m.grid(5, 1, (u, v) => { const a = PI * (1 - u), r = lerp(0.082, 0.07, v), s = Math.sin(a); return [[0.1075 + Math.cos(a) * r, 0.044 - s * 0.034 + v * 0.01, v * L], [-Math.cos(a), s, 0], u * 0.24, v * L, 0.55 - 0.2 * s, 0.6]; });
  m.grid(5, 1, (u, v) => { const a = PI * (1 - u), s = Math.sin(a); return [[0.1075 + Math.cos(a) * 0.07, 0.054 - s * 0.034 - v * t, L], [0, 0, 1], u * 0.24, v * t, v ? 0.3 : 0.6]; });
  return m.geometry();
}

function biberUnit() { // flat beaver-tail with a rounded foot
  const m = new Mesh(), w = 0.0865, L = 0.235, k = 0.052, t = 0.013, foot = [];
  for (let i = 0; i <= 8; i++) { const a = PI * (1 - i / 8); foot.push([Math.cos(a) * w, L - k + Math.sin(a) * k]); }
  const y = (z) => 0.006 + z * 0.045, top = [[-w, 0], ...foot, [w, 0]], id = top.map(([x, z]) => m.v([x, y(z), z], [x * 1.2, 1, -0.04], x, z, z < 0.03 ? 0.45 : 1, z < 0.05 ? 0.8 : 0.15)), c = m.v([0, y(0.1) + 0.0016, 0.1], [0, 1, 0], 0, 0.1, 0.92, 0.2);
  for (let i = 0; i < id.length; i++) m.i.push(c, id[i], id[(i + 1) % id.length]);
  for (let i = 0; i < top.length - 1; i++) { const [x0, z0] = top[i], [x1, z1] = top[i + 1], n = [-(z1 - z0), 0, x1 - x0]; m.face([[x0, y(z0) - t, z0], [x1, y(z1) - t, z1], [x1, y(z1), z1], [x0, y(z0), z0]], n, [0.35, 0.35, 0.95, 0.95], [[i * 0.03, 0], [i * 0.03 + 0.03, 0], [i * 0.03 + 0.03, t], [i * 0.03, t]]); }
  return m.geometry();
}

function ridgeUnit() { // half-round hip and ridge tile, running along x
  const m = new Mesh(), L = 0.38, t = 0.014;
  m.grid(8, 2, (u, v) => { const a = PI * u, r = lerp(0.1, 0.116, v); return [[v * L, Math.sin(a) * r, Math.cos(a) * r], [0.03, Math.sin(a), Math.cos(a)], v * L, u * 0.36, lerp(0.55, 1, Math.sin(a)), 0.2]; }, true);
  m.grid(8, 1, (u, v) => { const a = PI * u, r = 0.116 - v * t; return [[L, Math.sin(a) * r, Math.cos(a) * r], [1, 0, 0], v * t, u * 0.36, v ? 0.4 : 0.9]; }, true);
  return m.geometry();
}

export const makeUnits = () => ({
  brick: { geometry: brickUnit(), layer: 'clay', flag: FLAG.flat },
  coppo: { geometry: coppoUnit(), layer: 'clay', flag: FLAG.lichen },
  biber: { geometry: biberUnit(), layer: 'clay', flag: FLAG.lichen },
  ridge: { geometry: ridgeUnit(), layer: 'clay', flag: FLAG.lichen },
});

export const TERRACOTTA = [[0.6, 0.6, 0.56], [0.72, 0.74, 0.68], [0.52, 0.47, 0.45], [0.66, 0.84, 0.86], [0.44, 0.4, 0.42], [0.8, 0.95, 0.96]];
export const RED_TILE = [[0.33, 0.29, 0.28], [0.39, 0.35, 0.33], [0.26, 0.23, 0.24], [0.36, 0.37, 0.39], [0.2, 0.19, 0.21]];
export const BRICK = {
  berlin: [[0.44, 0.38, 0.38], [0.36, 0.28, 0.28], [0.5, 0.45, 0.42], [0.27, 0.23, 0.25], [0.4, 0.42, 0.44], [0.52, 0.56, 0.56]],
  venice: [[0.56, 0.62, 0.6], [0.5, 0.48, 0.45], [0.62, 0.78, 0.8], [0.42, 0.38, 0.38], [0.66, 0.9, 0.92]],
  newyork: [[0.5, 0.38, 0.34], [0.42, 0.3, 0.29], [0.56, 0.44, 0.38], [0.34, 0.26, 0.27], [0.48, 0.42, 0.42]],
  buff: [[0.7, 1, 1], [0.6, 0.84, 0.82], [0.76, 1, 0.96], [0.5, 0.7, 0.72]],
};

/** Tiles laid course by course on a slope. A = left end of the eave, U along the eave, S up the slope. */
export function tileField(kit, type, A, U, S, w, len, { tints = TERRACOTTA, dark = 1, cut } = {}) {
  const N = V().crossVectors(U, S).normalize(), D = { coppo: [0.215, 0.325, 0.385], biber: [0.177, 0.128, 0.19] }[type], cols = Math.max(1, Math.round(w / D[0])), px = w / cols, rows = Math.max(1, Math.round((len - 0.06) / D[1])), ry = (len - 0.06) / rows, Z = S.clone().negate(), R = kit.R;
  const base = quat(U, N, Z), spin = new THREE.Quaternion(), tilt = new THREE.Quaternion(), p = V();
  for (let r = 0; r < rows; r++) {
    const off = type === 'biber' && r % 2 ? 0.5 : 0, sag = (R() - 0.5) * 0.004;
    for (let c = 0; c < cols + (off ? -1 : 0); c++) {
      if (R() < 0.0016) continue;
      const u = (c + 0.5 + off) * px + (R() - 0.5) * 0.007, s = r * ry - 0.045 + D[2] + sag + (R() - 0.5) * 0.008;
      if (cut && cut(u, s)) continue;
      p.copy(A).addScaledVector(U, u).addScaledVector(S, s).addScaledVector(N, 0.004 + R() * 0.004);
      spin.setFromAxisAngle(UP, (R() - 0.5) * 0.045); tilt.setFromAxisAngle(V(1, 0, 0), (R() - 0.4) * 0.018);
      const q = base.clone().multiply(spin).multiply(tilt), t = tints[Math.floor(Math.pow(R(), 1.5) * tints.length)], g = dark * (0.82 + R() * 0.34);
      kit.unit(type, p, q, type === 'coppo' ? px / 0.215 : px / 0.177, [t[0] * g, t[1] * g, t[2] * g]);
    }
  }
}

export function ridgeRow(kit, a, b, tints = TERRACOTTA, dark = 1) {
  const d = b.clone().sub(a), L = d.length(); d.normalize(); const n = Math.max(1, Math.round(L / 0.33)), z = V().crossVectors(d, UP).normalize(), y = V().crossVectors(z, d), base = quat(d, y, z), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) { const t = kit.pick(tints), g = dark * (0.85 + kit.R() * 0.3); q.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(UP, (kit.R() - 0.5) * 0.05)); kit.unit('ridge', a.clone().addScaledVector(d, (i * L) / n).add(V(0, 0.002 + kit.R() * 0.006, 0)), q, L / n / 0.33, [t[0] * g, t[1] * g, t[2] * g]); }
}

/** A block whose visible faces are individually laid bricks over a mortar core. */
export function bricks(kit, x0, y0, z0, x1, y1, z1, { tints = BRICK.berlin, faces = 'flr', soot = 0, mortar = [0.42, 0.41, 0.4], dark = 1, course = 0.0833, frost = 0 } = {}) {
  const k = 0.014; kit.box(x0 + k, y0, z0 + k, x1 - k, y1 - 0.004, z1 - k, { m: 'concrete', tint: mortar.map((v) => v * dark * (1 - soot * 0.45)), skip: 'b', flag: FLAG.flat });
  const rows = Math.max(1, Math.round((y1 - y0) / course)), ch = (y1 - y0) / rows, R = kit.R, p = V(), rot = new THREE.Quaternion();
  const F = { f: [V(x0, y0, z1), V(1, 0, 0), V(0, 0, 1), x1 - x0, 0], k: [V(x1, y0, z0), V(-1, 0, 0), V(0, 0, -1), x1 - x0, 0], r: [V(x1, y0, z1), V(0, 0, -1), V(1, 0, 0), z1 - z0, 0.052], l: [V(x0, y0, z0), V(0, 0, 1), V(-1, 0, 0), z1 - z0, 0.052] };
  for (const f of faces) {
    const [O, U, N, W, inset] = F[f], a0 = inset, a1 = W - inset, q0 = quat(U, UP, N);
    for (let r = 0; r < rows; r++) {
      const v = (r + 0.5) * ch, up = (r + 0.5) / rows, so = 1 - soot * ss(0.35, 1, up);
      for (let u = a0 - (r % 2 ? 0.125 : 0); u < a1; u += 0.25) {
        const a = Math.max(u + 0.005, a0), b = Math.min(u + 0.245, a1); if (b - a < 0.03) continue;
        const t = tints[Math.floor(Math.pow(R(), 1.35) * tints.length)], g = dark * so * (0.84 + R() * 0.32), fr = frost * Math.max(0, R() - 0.6) * 1.4;
        p.copy(O).addScaledVector(U, (a + b) / 2).addScaledVector(N, (R() - 0.35) * 0.007); p.y += v + (R() - 0.5) * 0.003;
        rot.setFromAxisAngle(V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R() * 0.022);
        kit.unit('brick', p, q0.clone().multiply(rot), (b - a) / 0.24, [lerp(t[0] * g, 0.7, fr), lerp(t[1] * g, 0.95, fr), lerp(t[2] * g, 1, fr)]);
      }
    }
  }
}

// ---------------------------------------------------------------- walls and windows

/** Local wall frame: u along the wall, y up, n outwards. */
export function wallFrame(O, U) { const N = V().crossVectors(U, UP).normalize(); return { O, U, N, map: (u, y, n) => V(O.x + U.x * u + N.x * n, O.y + y, O.z + U.z * u + N.z * n) }; }

/** Wall with real openings: reveals, frame, glass and a room behind. openings: [{ u, y, w, h, ... }] with u,y = bottom left. */
export function wall(kit, F, u0, u1, y0, y1, openings, o, win) {
  const us = [...new Set([u0, u1, ...openings.flatMap((k) => [k.u, k.u + k.w])])].filter((u) => u >= u0 - 1e-6 && u <= u1 + 1e-6).sort((a, b) => a - b), ys = [...new Set([y0, y1, ...openings.flatMap((k) => [k.y, k.y + k.h])])].filter((y) => y >= y0 - 1e-6 && y <= y1 + 1e-6).sort((a, b) => a - b);
  const q = kit.opts(o), P = F.map, dirtAt = (y) => (o.dirt ?? 0) * (0.35 + 0.65 * ss(y1 - 3.2, y1, y)), occAt = o.occAt ?? (() => 1);
  for (let j = 0; j < ys.length - 1; j++) {
    let run = null; const a = ys[j], b = ys[j + 1], my = (a + b) / 2, flush = (end) => { if (run !== null) { kit.poly([P(run, a, 0), P(end, a, 0), P(end, b, 0), P(run, b, 0)], { ...q, dirt: [dirtAt(a), dirtAt(a), dirtAt(b), dirtAt(b)], occ: [occAt(a), occAt(a), occAt(b), occAt(b)] }); run = null; } };
    for (let i = 0; i < us.length - 1; i++) { const mu = (us[i] + us[i + 1]) / 2, hole = openings.some((k) => mu > k.u && mu < k.u + k.w && my > k.y && my < k.y + k.h); if (hole) flush(us[i]); else if (run === null) run = us[i]; }
    flush(us[us.length - 1]);
  }
  for (const k of openings) win(kit, F, k, o);
}

function reveal(kit, F, k, d, o) {
  const P = F.map, { u, y, w, h } = k, q = { ...o, dirt: 0, flag: FLAG.flat };
  kit.quad(P(u, y, 0), P(u, y, -d), P(u, y + h, -d), P(u, y + h, 0), { ...q, occ: [0.9, 0.55, 0.4, 0.7] }); kit.quad(P(u + w, y, -d), P(u + w, y, 0), P(u + w, y + h, 0), P(u + w, y + h, -d), { ...q, occ: [0.55, 0.9, 0.7, 0.4] });
  kit.quad(P(u, y + h, -d), P(u + w, y + h, -d), P(u + w, y + h, 0), P(u, y + h, 0), { ...q, occ: [0.35, 0.35, 0.65, 0.65] });
}

/** Casement: outer frame, sashes with glazing bars, glass. bars = [columns, rows]. */
export function casement(kit, F, k, d, { m = 'plankpale', tint = [0.75, 0.95, 1], bars = [2, 2], fw = 0.055, lit = 0, transom = 0, arch = 0 } = {}) {
  const { u, y, w, h } = k, o = { m, tint: kit.shade(tint, 0.06), map: F.map, flag: FLAG.flat, skip: 'k' }, n = -d;
  kit.box(u, y, n - 0.05, u + fw, y + h, n, o); kit.box(u + w - fw, y, n - 0.05, u + w, y + h, n, o); kit.box(u + fw, y, n - 0.05, u + w - fw, y + fw * 1.2, n, o); kit.box(u + fw, y + h - fw, n - 0.05, u + w - fw, y + h, n, o);
  const iw = w - fw * 2, ih = h - fw * 2.2, x0 = u + fw, y0 = y + fw * 1.2, tr = transom ? y0 + ih * transom : 0;
  if (transom) kit.box(x0, tr - 0.03, n - 0.05, x0 + iw, tr + 0.03, n + 0.012, o);
  for (let c = 1; c < bars[0]; c++) { const x = x0 + (iw * c) / bars[0], b = c * 2 === bars[0] ? 0.034 : 0.013; kit.box(x - b, y0, n - 0.045, x + b, y0 + ih, n - 0.004, o); }
  for (let r = 1; r < bars[1]; r++) { const t = y0 + ((transom ? ih * transom : ih) * r) / bars[1]; kit.box(x0, t - 0.013, n - 0.045, x0 + iw, t + 0.013, n - 0.01, o); }
  if (arch) for (const s of [0, 1]) kit.poly((s ? [[iw, 0], [iw, -arch], [iw * 0.72, -arch * 0.12], [iw * 0.5, 0]] : [[0, 0], [iw * 0.5, 0], [iw * 0.28, -arch * 0.12], [0, -arch]]).map(([a, b]) => F.map(x0 + a, y0 + ih + b, n - 0.002)).reverse(), { ...o, flag: FLAG.flat });
  kit.pane(F.map(x0, y0, n - 0.03), F.map(x0 + iw, y0, n - 0.03), F.map(x0 + iw, y0 + ih, n - 0.03), F.map(x0, y0 + ih, n - 0.03), { lit: kit.R() < lit ? kit.rand(0.45, 1.1) : 0 });
}

export const windows = {
  /** Berlin Altbau: tall double casement under a stucco pediment. */
  berlin(kit, F, k, o) {
    const { u, y, w, h } = k, st = { m: 'plastergrey', tint: (o.trim ?? [0.72, 0.8, 0.95]), map: F.map, flag: FLAG.flat, dirt: 0.5 };
    reveal(kit, F, k, 0.2, o); casement(kit, F, k, 0.2, { lit: o.lit ?? 0.15, transom: 0.7, bars: [2, 1] });
    kit.box(u - 0.17, y - 0.1, 0, u + w + 0.17, y, 0.13, { ...st, bevel: 0.012 });
    if (k.plain) return;
    kit.box(u - 0.15, y, 0, u, y + h + 0.02, 0.05, { ...st, skip: 'k', bevel: 0.008 }); kit.box(u + w, y, 0, u + w + 0.15, y + h + 0.02, 0.05, { ...st, skip: 'k', bevel: 0.008 }); kit.box(u - 0.15, y + h + 0.02, 0, u + w + 0.15, y + h + 0.2, 0.06, { ...st, skip: 'k', bevel: 0.008 });
    if (k.pediment) { const a = y + h + 0.26, c = u + w / 2; kit.box(u - 0.26, a - 0.06, 0, u + w + 0.26, a + 0.03, 0.17, { ...st, bevel: 0.012 }); for (const s of [-1, 1]) kit.poly((s < 0 ? [[u - 0.26, a + 0.03], [c, a + 0.36], [c, a + 0.45], [u - 0.26, a + 0.12]] : [[c, a + 0.36], [u + w + 0.26, a + 0.03], [u + w + 0.26, a + 0.12], [c, a + 0.45]]).map(([p, q]) => F.map(p, q, 0.16)), st); kit.poly([F.map(u - 0.2, a + 0.03, 0.06), F.map(u + w + 0.2, a + 0.03, 0.06), F.map(c, a + 0.36, 0.06)], st); }
  },
  /** Venice: Istrian stone surround, green shutters hanging open. */
  venice(kit, F, k, o) {
    const { u, y, w, h } = k, st = { m: 'marble', tint: kit.shade([0.62, 0.74, 0.98], 0.06), map: F.map, dirt: 0.75 };
    reveal(kit, F, k, 0.18, st); casement(kit, F, k, 0.18, { m: 'roughwood', tint: [0.5, 0.42, 0.34], lit: o.lit ?? 0.2, bars: [2, 3], arch: k.arch ? 0.34 : 0 });
    const j = 0.13; kit.box(u - j, y, -0.02, u, y + h, 0.045, { ...st, bevel: 0.01, skip: 'k' }); kit.box(u + w, y, -0.02, u + w + j, y + h, 0.045, { ...st, bevel: 0.01, skip: 'k' }); kit.box(u - j - 0.03, y + h, -0.02, u + w + j + 0.03, y + h + 0.15, 0.07, { ...st, bevel: 0.012 }); kit.box(u - j - 0.07, y - 0.11, -0.02, u + w + j + 0.07, y, 0.15, { ...st, bevel: 0.014 });
    if (k.shutters === false) return;
    for (const s of [-1, 1]) { const a = kit.R() < 0.2 ? kit.rand(0.5, 1.4) : kit.rand(0.02, 0.16), hx = s < 0 ? u - 0.02 : u + w + 0.02, sw = w / 2, dir = V(s * Math.cos(a), 0, Math.sin(a)); shutter(kit, F, hx, y + 0.01, sw, h - 0.02, s, dir, o.shutter); }
  },
  /** New York tenement: double-hung sash, stone sill and lintel. */
  newyork(kit, F, k, o) {
    const { u, y, w, h } = k, st = { m: 'concrete', tint: o.trim ?? [0.52, 0.5, 0.5], map: F.map, dirt: 0.8 };
    reveal(kit, F, k, 0.16, o); casement(kit, F, k, 0.13, { m: 'greenmetal', tint: kit.pick([[0.35, 0.3, 0.4], [0.9, 0.85, 1], [0.5, 0.35, 0.5]]), lit: o.lit ?? 0.45, bars: [1, 2], fw: 0.05 });
    kit.box(u - 0.09, y - 0.11, 0, u + w + 0.09, y, 0.09, { ...st, bevel: 0.012 }); kit.box(u - 0.12, y + h, 0, u + w + 0.12, y + h + 0.2, 0.05, { ...st, bevel: 0.01 });
    if (k.key) kit.box(u + w / 2 - 0.09, y + h - 0.02, 0, u + w / 2 + 0.09, y + h + 0.27, 0.085, { ...st, bevel: 0.014 });
  },
};

function shutter(kit, F, hx, y, w, h, s, dir, tint = [0.42, 0.5, 0.42]) {
  const O = F.map(hx, y, 0.055), D = V().addScaledVector(F.U, dir.x).addScaledVector(F.N, dir.z), Nn = V().crossVectors(D, UP).multiplyScalar(s > 0 ? 1 : 1), map = (a, b, c) => O.clone().addScaledVector(D, a).addScaledVector(UP, b).addScaledVector(Nn, c), o = { m: 'plankgreen', tint: kit.shade(tint, 0.1), map, flag: FLAG.flat }, t = 0.016;
  kit.box(0, 0, -t, 0.05, h, t, o); kit.box(w - 0.05, 0, -t, w, h, t, o); for (const b of [0, h * 0.48, h - 0.07]) kit.box(0.05, b, -t, w - 0.05, b + 0.07, t, o);
  const n = Math.floor((h - 0.2) / 0.062); for (let i = 0; i < n; i++) { const b = 0.08 + (i * (h - 0.16)) / n; if (Math.abs(b - h * 0.5) < 0.06) continue; const q = (c, e) => [map(0.05, b + c, e), map(w - 0.05, b + c, e)]; const [a0, a1] = q(0, t * 0.9), [b0, b1] = q(0.05, -t * 0.7); kit.poly([a0, a1, b1, b0], { ...o, occ: [1, 1, 0.45, 0.45] }); kit.poly([b0, b1, a1, a0], { ...o, occ: [0.45, 0.45, 1, 1] }); }
}

// ---------------------------------------------------------------- roof furniture

export function flashing(kit, x0, z0, x1, z1, y, h = 0.16) { kit.box(x0 - 0.02, y - 0.05, z0 - 0.02, x1 + 0.02, y + h, z1 + 0.02, { m: 'zinc', tint: [0.5, 0.55, 0.68], flag: FLAG.flat, bevel: 0.006, skip: 'b', dirt: 0.5 }); }

/** Berlin and New York stack: laid brick, corbelled head, clay pots or a tin hood. */
export function chimney(kit, { x, y, z, w = 0.9, d = 0.6, h = 1.6, tints = BRICK.berlin, pots = 2, hood = false, soot = 0.55, dark = 1, frost = 0.15 }) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, hb = h - 0.25;
  bricks(kit, x0, y, z0, x1, y + hb, z1, { tints, soot, dark, frost }); bricks(kit, x0 - 0.035, y + hb, z0 - 0.035, x1 + 0.035, y + hb + 0.083, z1 + 0.035, { tints, soot: 0, dark: dark * (1 - soot * 0.8) }); bricks(kit, x0 - 0.075, y + hb + 0.083, z0 - 0.075, x1 + 0.075, y + h, z1 + 0.075, { tints, soot: 0, dark: dark * (1 - soot * 0.9) });
  flashing(kit, x0, z0, x1, z1, y, 0.13);
  kit.box(x0 - 0.1, y + h, z0 - 0.1, x1 + 0.1, y + h + 0.06, z1 + 0.1, { m: 'concrete', tint: [0.36, 0.35, 0.34], bevel: 0.012, dirt: 0.6 });
  const top = [];
  for (let i = 0; i < pots; i++) {
    const px = lerp(x0, x1, (i + 0.5) / pots), r = Math.min(0.13, (w / pots) * 0.36), ph = kit.rand(0.26, 0.42), t = kit.shade([0.52, 0.5, 0.48], 0.2);
    kit.lathe([[r * 1.15, 0], [r * 1.12, 0.05], [r, 0.07], [r * 0.86, ph - 0.07], [r * 1.02, ph - 0.05], [r * 1.05, ph], [r * 0.82, ph], [r * 0.76, ph - 0.12]], px, y + h + 0.06, z, 14, { m: 'clay', tint: t, dirt: (v) => (v > 0.5 ? 0.9 : 0.4), occ: (v) => (v > 0.95 ? 0.15 : 1), flag: FLAG.flat });
    top.push(V(px, y + h + 0.06 + ph, z));
  }
  if (hood) { const hy = y + h + 0.06; for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) kit.bar(V(a, hy, b), V(a, hy + 0.3, b), 0.011, 5, { m: 'rust' }); kit.sweep([[-d / 2 - 0.12, 0], [-d / 4, 0.12], [0, 0.17], [d / 4, 0.12], [d / 2 + 0.12, 0]], V(x0 - 0.12, hy + 0.3, z), V(1, 0, 0), w + 0.24, V(0, 0, -1), UP, { m: 'rust', tint: [0.5, 0.5, 0.5] }); kit.sweep([[-d / 2 - 0.12, 0], [-d / 4, 0.12], [0, 0.17], [d / 4, 0.12], [d / 2 + 0.12, 0]].reverse(), V(x0 - 0.12, hy + 0.29, z), V(1, 0, 0), w + 0.24, V(0, 0, -1), UP, { m: 'rust', tint: [0.3, 0.3, 0.3] }); }
  return { top: top.length ? top : [V(x, y + h + 0.06, z)], x0: x0 - 0.1, x1: x1 + 0.1, y1: y + h + 0.06 };
}

/** The Venetian chimney: a rendered shaft opening into an inverted cone. */
export function camino(kit, { x, y, z, h = 1.9, r = 0.2, square = false, tint = [0.52, 0.5, 0.48], m = 'plasterpink' }) {
  const seg = square ? 4 : 22, k = square ? 1.3 : 1, o = { m, tint: kit.shade(tint, 0.12), square, dirt: (v) => 0.25 + 0.75 * v, flag: FLAG.flat }, b = h - 0.78;
  kit.lathe([[r * k, 0], [r * k, b]], x, y, z, seg, o); kit.lathe([[r * k * 1.12, 0], [r * k * 1.18, 0.05], [r * k * 1.02, 0.08]], x, y + b - 0.06, z, seg, { ...o, m: 'marble', tint: [0.55, 0.68, 0.9] });
  kit.lathe([[r * k, 0], [r * k * 1.18, 0.12], [r * k * 2.05, 0.6], [r * k * 2.12, 0.62], [r * k * 2.14, 0.72], [r * k * 1.86, 0.72], [r * k * 1.8, 0.62], [r * k * 1.05, 0.3]], x, y + b + 0.02, z, seg, { ...o, occ: (v) => (v > 0.85 ? 0.25 : 1) });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.6, rr = r * k * 1.5; kit.bar(V(x + Math.cos(a) * rr, y + h - 0.12, z + Math.sin(a) * rr), V(x + Math.cos(a) * rr * 0.7, y + h + 0.17, z + Math.sin(a) * rr * 0.7), 0.024, 5, { m: 'clay', tint: [0.5, 0.45, 0.42] }); }
  kit.lathe([[r * k * 1.62, 0], [r * k * 1.66, 0.03], [r * k * 0.8, 0.13], [0.02, 0.19]], x, y + h + 0.13, z, seg, { m: 'clay', tint: [0.55, 0.5, 0.46], square });
  kit.lathe([[r * k * 1.4, 0], [r * k * 1.35, 0.2], [r * k * 1.05, 0.24]], x, y - 0.06, z, seg, { m: 'zinc', tint: [0.5, 0.54, 0.66], square, flag: FLAG.flat });
  return { top: [V(x, y + h + 0.1, z)], x0: x - r * 2.1, x1: x + r * 2.1, y1: y + h + 0.3 };
}

/** Steel or zinc flue with a rain cap. */
export function flue(kit, { x, y, z, h = 1.4, r = 0.09, m = 'zinc', tint = [0.8, 0.86, 1], cap = 'cone' }) {
  const o = { m, tint: kit.shade(tint, 0.1), flag: FLAG.flat, dirt: (v) => 0.3 + v * 0.6 }; kit.lathe([[r * 1.9, 0], [r * 1.7, 0.03], [r * 1.08, 0.13], [r, 0.15], [r, h * 0.55], [r * 1.12, h * 0.555], [r * 1.12, h * 0.585], [r, h * 0.59], [r, h]], x, y, z, 14, o);
  if (cap === 'cone') { for (let i = 0; i < 3; i++) { const a = i * 2.09; kit.bar(V(x + Math.cos(a) * r * 0.95, y + h - 0.02, z + Math.sin(a) * r * 0.95), V(x + Math.cos(a) * r * 0.95, y + h + 0.13, z + Math.sin(a) * r * 0.95), 0.006, 4, { m: 'rust' }); } kit.lathe([[r * 1.9, 0], [r * 1.9, 0.012], [0.01, 0.12]], x, y + h + 0.11, z, 16, o); kit.lathe([[0.01, 0.05], [r * 1.88, 0]], x, y + h + 0.105, z, 16, { ...o, occ: 0.4 }); }
  if (cap === 'mushroom') kit.lathe([[r, 0], [r * 1.5, -0.03], [r * 2.3, 0.0], [r * 2.35, 0.05], [r * 1.9, 0.14], [r * 1.0, 0.21], [0.01, 0.23]], x, y + h, z, 18, o);
  if (cap === 'elbow') { const P = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * PI * 0.62; P.push(V(x + (1 - Math.cos(a)) * r * 1.9, y + h + Math.sin(a) * r * 1.9, z)); } kit.tube(P, r, 12, o); }
  return { top: [V(x, y + h + 0.1, z)] };
}

/** Rooftop television aerial. */
export function aerial(kit, x, y, z, h = 2.4, { yaw = 0.3, n = 9 } = {}) {
  const o = { m: 'zinc', tint: [0.8, 0.82, 0.95], flag: FLAG.flat }, D = V(Math.cos(yaw), 0, Math.sin(yaw)), S = V(-D.z, 0, D.x), at = (a, b, dy = 0) => V(x, y + dy, z).addScaledVector(D, a).addScaledVector(S, b);
  kit.bar(V(x, y - 0.1, z), V(x, y + h, z), 0.017, 6, { ...o, m: 'rust' }); const by = h - 0.12; kit.bar(at(-0.55, 0, by), at(0.75, 0, by), 0.011, 5, o); for (let i = 0; i < n; i++) { const a = lerp(-0.52, 0.72, i / (n - 1)), l = lerp(0.36, 0.17, i / (n - 1)); kit.bar(at(a, -l, by), at(a, l, by), 0.0055, 4, o); }
  if (h > 1.9) { const b2 = h - 0.75; kit.bar(at(-0.4, 0, b2), at(0.35, 0, b2), 0.01, 5, o); for (let i = 0; i < 4; i++) { const a = lerp(-0.38, 0.33, i / 3); kit.bar(at(a, -0.62, b2), at(a, 0.62, b2), 0.0065, 4, o); } }
  return { perch: [at(-0.5, 0, by), at(0.7, 0, by)] };
}

export function dish(kit, x, y, z, r = 0.38, yaw = 0.7, tint = [0.75, 0.78, 0.8]) {
  const N = V(Math.sin(yaw) * 0.86, 0.5, Math.cos(yaw) * 0.86).normalize(), X = V().crossVectors(UP, N).normalize(), Y = V().crossVectors(N, X), C = V(x, y, z).addScaledVector(N, 0.16), o = { m: 'zinc', tint: kit.shade(tint, 0.08), flag: FLAG.flat, dirt: 0.5 };
  const ring = (k, c) => { const a = (k / 24) * PI * 2, q = r * c; return C.clone().addScaledVector(X, Math.cos(a) * q).addScaledVector(Y, Math.sin(a) * q * 1.08).addScaledVector(N, c * c * r * 0.28); };
  for (let j = 0; j < 4; j++) for (let k = 0; k < 24; k++) { const a = ring(k, j / 4), b = ring(k + 1, j / 4), c = ring(k + 1, (j + 1) / 4), d = ring(k, (j + 1) / 4); if (j) kit.poly([a, d, c, b], o); else kit.poly([a, d, c], o); if (j) kit.poly([b, c, d, a], { ...o, tint: [0.4, 0.4, 0.42] }); else kit.poly([c, d, a], { ...o, tint: [0.4, 0.4, 0.42] }); }
  const f = C.clone().addScaledVector(N, r * 0.95).addScaledVector(Y, -r * 0.35); kit.bar(ring(18, 1), f, 0.009, 5, { m: 'rust' }); kit.box(f.x - 0.035, f.y - 0.035, f.z - 0.035, f.x + 0.035, f.y + 0.035, f.z + 0.035, { m: 'concrete', bevel: 0.01, flag: FLAG.flat }); kit.bar(V(x, y - 0.5, z), V(x, y, z), 0.02, 6, { m: 'rust' }); kit.bar(V(x, y, z), C, 0.016, 5, { m: 'rust' });
}

/** Half-round gutter with brackets, running along x. */
export function gutter(kit, x0, x1, y, z, { r = 0.075, m = 'zinc', tint = [0.62, 0.68, 0.84], down = [] } = {}) {
  const pr = [], pi = []; for (let i = 0; i <= 8; i++) { const a = PI + (i / 8) * PI; pr.push([Math.cos(a) * r, Math.sin(a) * r]); pi.push([Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93]); }
  const o = { m, tint, flag: FLAG.flat, dirt: 0.5 }, X = V(1, 0, 0), Zm = V(0, 0, -1); kit.sweep(pr, V(x0, y, z), X, x1 - x0, Zm, UP, o); kit.sweep(pi.reverse(), V(x0, y, z), X, x1 - x0, Zm, UP, { ...o, tint: tint.map((v) => v * 0.5), occ: 0.5 }); kit.bar(V(x0, y, z + r), V(x1, y, z + r), 0.009, 5, o);
  for (let x = x0 + 0.3; x < x1; x += 0.75) kit.box(x - 0.012, y - r - 0.004, z - r, x + 0.012, y + 0.008, z + r + 0.006, { ...o, tint: [0.35, 0.36, 0.38], skip: 't' });
  for (const [dx, len] of down) { kit.tube([V(dx, y - r, z), V(dx, y - r - 0.12, z), V(dx, y - r - 0.36, z - 0.3), V(dx, y - r - 0.5, z - 0.32), V(dx, y - len, z - 0.32)], 0.045, 9, o); for (let q = 1; q < len; q += 1.8) kit.lathe([[0.05, 0], [0.056, 0.012], [0.056, 0.03], [0.05, 0.042]], dx, y - r - 0.4 - q, z - 0.32, 9, o); }
}

export function railing(kit, a, b, h = 1, { r = 0.014, m = 'rust', tint = [0.4, 0.4, 0.42], step = 1.4, bars = 2 } = {}) {
  const L = a.distanceTo(b), n = Math.max(1, Math.round(L / step)), o = { m, tint }; for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); kit.bar(p, p.clone().add(V(0, h, 0)), r, 6, o); } for (let k = 1; k <= bars; k++) { const u = V(0, (h * k) / bars, 0); kit.bar(a.clone().add(u), b.clone().add(u), r * 0.92, 6, o); }
}
export function ladder(kit, a, b, side, { w = 0.36, step = 0.29, r = 0.013, m = 'rust', tint = [0.42, 0.42, 0.44] } = {}) {
  const s = side.clone().multiplyScalar(w / 2), L = a.distanceTo(b), o = { m, tint }; kit.bar(a.clone().add(s), b.clone().add(s), r * 1.25, 6, o); kit.bar(a.clone().sub(s), b.clone().sub(s), r * 1.25, 6, o); for (let d = step; d < L; d += step) { const p = a.clone().lerp(b, d / L); kit.bar(p.clone().add(s), p.clone().sub(s), r, 5, o); }
}

/** Glazed roof hatch. */
export function skylight(kit, x, y, z, w = 1.1, d = 0.9, { lit = 0.3, tilt = 0.18, m = 'greenmetal', tint = [0.42, 0.4, 0.5] } = {}) {
  const h = 0.2, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, t = d * tilt, o = { m, tint, flag: FLAG.flat, dirt: 0.4 };
  kit.quad(V(x0, y, z1), V(x1, y, z1), V(x1, y + h, z1), V(x0, y + h, z1), o); kit.quad(V(x1, y, z1), V(x1, y, z0), V(x1, y + h + t, z0), V(x1, y + h, z1), o); kit.quad(V(x0, y, z0), V(x0, y, z1), V(x0, y + h, z1), V(x0, y + h + t, z0), o); kit.quad(V(x1, y, z0), V(x0, y, z0), V(x0, y + h + t, z0), V(x1, y + h + t, z0), o);
  const F = { map: (u, v, n) => V(x0 + u, y + h + (v / d) * t + n, z1 - v) }, f = 0.05; for (const [a, b, c, e] of [[-0.03, -0.03, w + 0.03, f], [-0.03, d - f, w + 0.03, d + 0.03], [-0.03, f, f, d - f], [w - f, f, w + 0.03, d - f], [w / 2 - 0.02, f, w / 2 + 0.02, d - f]]) kit.box(a, b, 0, c, e, 0.045, { ...o, map: F.map, bevel: 0.006 });
  kit.pane(F.map(f, f, 0.02), F.map(w - f, f, 0.02), F.map(w - f, d - f, 0.02), F.map(f, d - f, 0.02), { lit: kit.R() < lit ? 0.9 : 0 });
}
export { FLAG, ss, lerp, clamp, quat };
