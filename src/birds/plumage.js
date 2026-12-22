import { frameAt, pointAt, norm, cross, dot3 } from './form.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rad = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const table = (t, x) => {
  const n = t.length - 1, f = clamp(x) * n, i = Math.min(n - 1, Math.floor(f));
  return lerp(t[i], t[i + 1], f - i);
};

export const BONE = { body: 0, tail: 1, neck: 2, head: 10, wingL: 11, wingR: 14, legL: 17, legR: 20, count: 23 };
export const NECK = { s0: 30.5, s1: 41.5, n: 8 };

/** Feather texture layers (see feather atlas). */
export const VANE = { contour: 0, covert: 1, secondary: 2, primary: 3, tail: 4, down: 5, scapular: 6 };

/** Spine station to a pair of bones and blend weight. */
export function stationBone(s) {
  if (s < 19) return [BONE.body, BONE.tail, sstep(13.5, 8.5, s)];
  const c = clamp((s - NECK.s0) / (NECK.s1 - NECK.s0)) * (NECK.n + 1);
  const i = Math.min(NECK.n, Math.floor(c)), w = c - i;
  const id = (k) => (k <= 0 ? BONE.body : k > NECK.n ? BONE.head : BONE.neck + k - 1);
  return [id(i), id(i + 1), w];
}

const EYE = { s: 0, p: [0.0148, 0.2088, 0.1352] };

/** Feather length and slenderness by body region. d = degrees from dorsal. Neck hackles are long and narrow; the face is short and velvety. */
const LEN = [[8, 34, 27], [15, 27, 28], [24, 21, 25], [31, 17, 21], [34, 15, 17.5], [38, 11.5, 12.5], [41, 7.2, 7.4], [44.5, 4.6, 4.8], [47, 3.4, 3.4]];
function contourLength(s, d) {
  let i = 1;
  while (i < LEN.length - 1 && LEN[i][0] < s) i++;
  const A = LEN[i - 1], B = LEN[i], t = clamp((s - A[0]) / (B[0] - A[0])), k = d / 180;
  return lerp(lerp(A[1], A[2], k), lerp(B[1], B[2], k), t) * 1e-3;
}
const slender = (s) => (s > 33 ? lerp(0.3, 0.27, clamp((s - 33) / 5)) : lerp(0.4, 0.3, clamp((s - 26) / 7)));

/** How a feather's root, tip and normal move from the resting to the flying body; it keeps its length. */
function stretch(root, tip, n, r2, t2, n2) {
  const d = add(t2, r2, -1), k = Math.hypot(...add(tip, root, -1)) / Math.max(1e-5, Math.hypot(...d)), t3 = add(r2, d, Math.min(1.3, Math.max(0.75, k)));
  return [...add(r2, root, -1), ...add(t3, tip, -1), ...add(n2, n, -1)];
}

/** Bones of a feather's tip: on the rump they give way to the tail, as in the shader. */
const tipBone = (s, len) => { const b = stationBone(s); return b[1] === BONE.tail ? [b[0], b[1], Math.max(b[2], 1 - sstep(8.5, 13.5, s - len * 119))] : b; };

/** Body feathers: blue-noise scattered over the measured surface, flowing beak to tail. `air` is the flying body (flight.js). */
export function buildContour(seed, air) {
  const R = rng(seed);
  const cells = [];
  let sum = 0;
  for (let s = 9; s < 47; s += 0.25) for (let d = -180; d < 180; d += 4) {
    const f = frameAt(s + 0.125, (d + 2) * rad, 1);
    const L = contourLength(s, Math.abs(d));
    const w = (f.area * 0.25 * 4 * rad) / (L * L);
    if (!Number.isFinite(w)) continue;
    sum += w;
    cells.push([sum, s, d]);
  }
  const grid = new Map(), G = 0.004;
  const key = (p) => `${Math.floor(p[0] / G)},${Math.floor(p[1] / G)},${Math.floor(p[2] / G)}`;
  const list = [];
  const tries = Math.round(sum * 130);
  for (let i = 0; i < tries; i++) {
    const x = R() * sum;
    let lo = 0, hi = cells.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cells[m][0] < x) lo = m + 1; else hi = m; }
    const s = cells[lo][1] + R() * 0.25, d = cells[lo][2] + R() * 4;
    const f = frameAt(s, d * rad, 1), ad = Math.abs(d), L = contourLength(s, ad);
    const under = s < 31.5 && s > 15 && ad > 14 && ad < 104;
    const sp = L * (s > 43 ? 0.3 : s > 34 ? lerp(0.2, 0.27, clamp((s - 36) / 6)) : under ? 0.31 : 0.225);
    const q = f.p, r = Math.ceil(sp / G);
    const gx = Math.floor(q[0] / G), gy = Math.floor(q[1] / G), gz = Math.floor(q[2] / G);
    let ok = true;
    for (let a = -r; a <= r && ok; a++) for (let b = -r; b <= r && ok; b++) for (let c = -r; c <= r && ok; c++) {
      const g = grid.get(`${gx + a},${gy + b},${gz + c}`);
      if (g) for (const o of g) { const m = Math.min(sp, o.sp); if ((o.p[0] - q[0]) ** 2 + (o.p[1] - q[1]) ** 2 + (o.p[2] - q[2]) ** 2 < m * m) { ok = false; break; } }
    }
    if (!ok) continue;
    if (s > 46.3 && ad > 20) continue;
    const e = [Math.abs(q[0]) - EYE.p[0], q[1] - EYE.p[1], q[2] - EYE.p[2]];
    const ed = Math.hypot(e[1], e[2]);
    if (Math.abs(q[0]) > 0.008 && ed < 0.0062) continue;
    const rec = { p: q, sp };
    const k = key(q);
    if (grid.has(k)) grid.get(k).push(rec); else grid.set(k, [rec]);

    const calm = sstep(16, 12.5, s), jitter = (R() - 0.5) * 0.24 * (1 - 0.6 * calm); // tail coverts lie flat and tidy
    const side0 = norm(cross(f.n, f.f));
    const dir = norm(add(f.f, side0, jitter));
    let len = L * (0.86 + R() * 0.3);
    if (Math.abs(q[0]) > 0.008 && e[2] > 0 && ed < len + 0.0066 && ed > 0) len = Math.max(0.0012, Math.min(len, ed - 0.0058));
    // walk along the surface so the feather hugs the body
    const ds = 0.0084, on = (l) => [Math.max(2, s - (l / ds) * clamp(dot3(dir, f.f))), d * rad + (jitter * l) / Math.max(0.012, Math.hypot(q[0], 0.012)) * 0.4], st = (l) => pointAt(...on(l), 1);
    const lift = lerp(0.025, 0.07, R()) * (s > 40 ? 0.75 : 1 - 0.75 * calm);
    const tip = add(add(st(len), f.n, len * lift), [0, 0, 0]);
    const mid = add(st(len * 0.5), f.n, len * lift * 0.75);
    const root = add(q, f.n, -0.0007 - R() * 0.0004);
    const reach = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]) / len;
    if (reach > 1.3 || (s > 40.5 && s < 45.5 && ad > 142)) { // tight throat fold: keep these short and flat
      const k = Math.min(0.55, 0.8 / reach);
      for (let c = 0; c < 3; c++) { tip[c] = lerp(root[c], tip[c], k); mid[c] = lerp(root[c], mid[c], k); }
    }
    const ctrl = [0, 1, 2].map((c) => 2 * mid[c] - 0.5 * (root[c] + tip[c]));
    const g = air.frame(s, d * rad), lean = stretch(root, tip, f.n, add(g.p, g.n, dot3(add(root, q, -1), f.n)), add(air.point(...on(len), tipBone(s, len)), g.n, len * lift), g.n);
    list.push({ lean,
      root, ctrl, tip, n: f.n, hw: len * slender(s) * lerp(0.9, 1.15, R()), s, d, len, r: R(),
      layer: s < 22 ? VANE.scapular : VANE.contour, bone: stationBone(s), puff: s > 43 ? 0.25 : s > 34 ? 0.8 : 1, under,
    });
  }
  buildScapulars(list, R, air);
  return list;
}

/** Scapulars drape over the wing root; they stay with the body when the wing opens. */
function buildScapulars(list, R, air) {
  for (const sd of [1, -1]) for (let row = 0; row < 5; row++) for (let c = -1; c < 8; c++) {
    const s = 31.2 - c * 1.15 - (row % 2) * 0.55 + (R() - 0.5) * 0.3;
    const d = 5 + row * 9.8 + c * 0.6 + (R() - 0.5) * 3.4;
    const len = lerp(0.019, 0.037, Math.max(0, c) / 7) * (0.92 + R() * 0.16);
    const f = frameAt(s, sd * d * rad);
    const h = (c < 1 ? 0.0036 + 0.0015 * (c + 1) : 0.0066) - row * 0.00025;
    const at = (l, k) => add(pointAt(s - (l / 0.0084), sd * (d + (l / 0.0084) * 0.7) * rad), f.n, k);
    const root = add(f.p, f.n, h - 0.0022), tip = at(len, h + 0.0012), mid = at(len / 2, h + 0.0006);
    const O = [BONE.body, BONE.body, 0], g = air.frame(s, sd * d * rad, O), l = len / 0.0084, lean = stretch(root, tip, f.n, add(g.p, g.n, h * 0.4 - 0.0022), add(air.point(s - l, sd * (d + l * 0.7) * rad, O), g.n, h * 0.4 + 0.0008), g.n);
    list.push({ lean,
      root, tip, ctrl: [0, 1, 2].map((i) => 2 * mid[i] - 0.5 * (root[i] + tip[i])), n: f.n, hw: len * 0.36, s, d: sd * d, len, r: R(),
      layer: VANE.scapular, bone: [0, 0, 0], puff: 0.5, scap: Math.max(0, c) / 7, under: false,
    });
  }
}

// ---- wings and tail: every feather has a folded pose on the body and a spread pose on the wing skeleton ----

const LOW = [103, 112, 120, 122, 123, 124, 122, 118, 114, 108, 104];
const UPP = [58, 34, 20, 13, 9, 7, 6, 6, 7, 9, 12];
const STN = 0.0084;

/** Closed wing: x = metres back from the wrist, b = 0 lower edge .. 1 over the back. */
function closed(x, b, h, sd) {
  const s = 33.4 - x / STN, t = clamp(x / 0.255);
  const d = lerp(table(LOW, t), table(UPP, t), b);
  const f = frameAt(Math.max(1.2, s), sd * d * rad);
  return { p: add(f.p, f.n, h), n: f.n };
}

/** The scan is a large bird: its open wings span almost twice its length, and at the root they are a third as wide as the bird is long. */
const SPAN = 1.22;
export const WING = {
  shoulder: [0.027, 0.148, 0.074],
  elbow: [0.037 * SPAN, 0, -0.012 * SPAN], wrist: [0.086 * SPAN, 0, 0.018 * SPAN], tip: [0.129 * SPAN, 0, 0.003 * SPAN],
};
const armAt = (t) => (t < 1 ? mix3([0, 0, 0], WING.elbow, t) : t < 2 ? mix3(WING.elbow, WING.wrist, t - 1) : mix3(WING.wrist, WING.tip, t - 2));
const leadAt = (t) => {
  const P = [[0, 0, 0.014], [0.042, 0.001, 0.0185], [0.088, 0.001, 0.0275], [0.133, 0, 0.009]];
  const i = Math.min(2, Math.floor(t));
  return mix3(P[i], P[i + 1], t - i).map((v) => v * SPAN);
};
const wingBone = (t) => (t < 0.75 ? [0, 0, 0] : t < 1.25 ? [0, 1, (t - 0.75) * 2] : t < 1.8 ? [1, 1, 0] : t < 2.2 ? [1, 2, (t - 1.8) * 2.5] : [2, 2, 0]);

function bez(root, mid, tip) {
  return { root, tip, ctrl: [0, 1, 2].map((c) => 2 * mid[c] - 0.5 * (root[c] + tip[c])) };
}

export function buildFlight(seed = 5) {
  const out = [];
  for (const sd of [1, -1]) {
    const R = rng(seed);
    const base = sd > 0 ? BONE.wingL : BONE.wingR, chan = sd > 0 ? 0 : 1;
    const S = [WING.shoulder[0], WING.shoulder[1], WING.shoulder[2]];
    const push = (o) => {
      const fold = o.fold, sp = o.spread;
      const b = wingBone(sp.t).map((v, i) => (i < 2 ? v + base : v));
      const mir = (v, off) => [sd * (v[0] + (off ? S[0] : 0)), v[1] + (off ? S[1] : 0), v[2] + (off ? S[2] : 0)];
      out.push({
        ...o, sd, chan, wide: (o.wide ?? 1.1) * SPAN,
        A: { ...fold, bone: [BONE.body, BONE.tail, o.kind === 'primary' ? 0.35 : 0] },
        B: { root: mir(sp.root, 1), ctrl: mir(sp.ctrl, 1), tip: mir(sp.tip, 1), n: mir(sp.n ?? [0, 1, 0]), bone: b },
        r: R(),
      });
    };
    const foldPose = (x0, b0, h0, x1, b1, h1, roll = 0) => {
      const a = closed(x0, b0, h0, sd), m = closed((x0 + x1) / 2, (b0 + b1) / 2, (h0 + h1) / 2, sd), c = closed(x1, b1, h1, sd);
      const f = norm(add(c.p, a.p, -1)), sv = norm(cross(m.n, f));
      const n = norm(add(m.n, sv, roll * sd));
      return { ...bez(a.p, m.p, c.p), n };
    };
    const spreadPose = (t, root, ang, rest, y = 0, arch = 0.05) => {
      const c = Math.cos(ang * rad), s = Math.sin(ang * rad), len = rest * SPAN;
      const p = add(root, [0, y, 0]);
      const tip = add(p, [c * len, -len * 0.03, -s * len]);
      const mid = add(mix3(p, tip, 0.5), [0, len * arch, 0]);
      return { t, ...bez(p, mid, tip), n: [0, 1, 0] };
    };

    const PL = [0.098, 0.102, 0.108, 0.115, 0.124, 0.134, 0.144, 0.151, 0.153, 0.147];
    const PT = [0.166, 0.174, 0.183, 0.193, 0.205, 0.218, 0.232, 0.243, 0.249, 0.246];
    for (let k = 0; k < 10; k++) {
      const u = k / 9, len = PL[k];
      push({
        kind: 'primary', i: k, u, len, hw: lerp(0.0112, 0.0086, u), wide: lerp(1.75, 1.5, u), layer: k < 6 ? VANE.secondary : VANE.primary, // round tips inside, fingers only at the wingtip
        fold: foldPose(PT[k] - len, lerp(0.2, 0.04, u), 0.0006 + 0.00015 * k, PT[k], lerp(0.5, 0.36, u), 0.0032 - 0.00022 * k, 0.1),
        spread: spreadPose(2 + u, armAt(2 + u * 0.98), lerp(80, 9, Math.pow(u, 0.9)), len * (1 + 0.16 * Math.max(0, 1 - u * 1.7)), -0.001 - 0.0004 * k, 0.03),
      });
    }
    for (let k = 0; k < 12; k++) {
      const u = k / 11, len = lerp(0.096, 0.087, u), x1 = lerp(0.141, 0.15, u) - 0.004 * Math.sin(u * 3.1);
      push({
        kind: 'secondary', i: k, u, len, hw: 0.0108, wide: 1.4, layer: VANE.secondary,
        fold: foldPose(x1 - len, lerp(0.09, 0.7, u), 0.0012 + 0.00006 * k, x1, lerp(0.05, 0.72, u), 0.0036 + 0.0001 * k, 0.1),
        spread: spreadPose(2 - u, armAt(2 - u), lerp(80, 97, u), len * lerp(1.1, 1.07, u), 0.0002 * k, 0.05),
      });
    }
    for (let k = 0; k < 4; k++) {
      const u = k / 3, len = [0.084, 0.079, 0.07, 0.058][k], x1 = [0.152, 0.15, 0.142, 0.13][k];
      push({
        kind: 'tertial', i: k, u, len, hw: 0.0136, wide: 1.3, layer: VANE.secondary,
        fold: foldPose(x1 - len, lerp(0.76, 0.93, u), 0.0026 + 0.0004 * k, x1, lerp(0.79, 0.95, u), 0.005 + 0.0003 * k, 0.08),
        spread: spreadPose(0.95 - u * 0.55, armAt(0.95 - u * 0.55), lerp(97, 94, u), len * lerp(1.06, 0.95, u), 0.003, 0.05),
      });
    }
    for (let k = 0; k < 13; k++) {
      const u = k / 12, len = 0.043, x1 = lerp(0.098, 0.106, u);
      push({
        kind: 'greater', i: k, u, len, hw: 0.0094, wide: 1.25, layer: VANE.covert,
        fold: foldPose(x1 - len, lerp(0.05, 0.93, u), 0.0026, x1, lerp(0.035, 0.94, u), 0.0053, 0.12),
        spread: spreadPose(2 - u * 1.9, add(armAt(2 - u * 1.9), [0, 0.003, 0.002]), lerp(82, 98, u), len * 1.32, 0.0026, 0.05),
      });
    }
    const rows = [[0.0815, 0.03, 0.0088, 13], [0.067, 0.026, 0.0083, 12], [0.0545, 0.022, 0.0076, 12], [0.044, 0.0195, 0.007, 11], [0.0345, 0.0175, 0.0064, 11], [0.026, 0.0155, 0.0058, 10], [0.0182, 0.0135, 0.0053, 10], [0.0112, 0.0115, 0.0048, 9], [0.0052, 0.0098, 0.0044, 8]];
    rows.forEach(([x1, len, hw, n], r) => {
      for (let k = 0; k < n; k++) {
        const u = clamp((k + (r % 2 ? 0.25 : 0.75)) / n + (R() - 0.5) * 0.04), jx = (R() - 0.5) * 0.0042;
        const L = len * (0.9 + R() * 0.22), t = 2 - u * 1.96, lead = leadAt(t), arm = armAt(t);
        const c = 1 - r / rows.length;
        const h = 0.0032 + 0.0011 * Math.sin(Math.min(1, x1 / 0.05) * 1.57);
        push({
          kind: 'covert', row: r, i: k, u, len: L, hw, layer: VANE.covert,
          fold: foldPose(x1 + jx - L, lerp(0.0, 0.985, u), h - 0.0024, x1 + jx, lerp(-0.01, 0.99, u) + (R() - 0.5) * 0.02, h + 0.0004 + R() * 0.0006, 0.1),
          spread: spreadPose(t, mix3(lead, add(arm, [0, 0.004, 0.0]), c), lerp(80, 97, u), L, 0.0035, 0.08),
        });
      }
    });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) {
      const u = (k + 0.5) / 9, t = 2 + u, len = [0.04, 0.027, 0.017][r];
      push({
        kind: 'handcovert', row: r, i: k, u, len, hw: [0.0075, 0.007, 0.0055][r], layer: VANE.covert,
        fold: foldPose([0.05, 0.026, 0.008][r] + u * 0.014, 0.02, 0.0001, [0.05, 0.026, 0.008][r] + len + u * 0.014, 0.0, 0.0006),
        spread: spreadPose(Math.min(2.98, t), mix3(armAt(Math.min(2.98, t)), leadAt(Math.min(2.98, t)), [0.05, 0.5, 0.95][r]), lerp(78, 24, u), len, 0.003, 0.05),
      });
    }
    for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) {
      const u = (k + (r % 2) * 0.5) / 11, t = 2.9 - u * 2.75, len = [0.044, 0.034, 0.025, 0.017][r];
      push({
        kind: 'under', row: r, i: k, u, len, hw: 0.0096, layer: VANE.covert,
        fold: foldPose(0.03 + r * 0.01, lerp(0.1, 0.8, u), -0.003, 0.05 + r * 0.01, lerp(0.1, 0.8, u), -0.003),
        spread: { ...spreadPose(t, mix3(armAt(t), leadAt(t), r / 3.4), lerp(62, 98, u), len, -0.005, -0.04), n: [0, -1, 0] },
      });
    }
  }
  buildTail(out, seed);
  return out;
}

export const TAIL_ROOT = [0, 0.0605, -0.0565];

function buildTail(out, seed) {
  const R = rng(seed + 9);
  const [, y0, z0] = TAIL_ROOT;
  const slope = -0.285;
  for (let k = 0; k < 12; k++) {
    const side = k % 2 ? 1 : -1, j = Math.floor(k / 2), q = (j + 0.5) * side;
    const len = 0.121 - 0.0012 * j;
    const pose = (fan, stack) => {
      const a = q * fan * rad, c = Math.cos(a), s = Math.sin(a);
      const root = [q * 0.0014, y0 - j * stack, z0];
      const dir = norm([s, slope, -c]);
      const tip = add(root, dir, len);
      const mid = add(mix3(root, tip, 0.5), [0, 0.0014, 0]);
      return { ...bez(root, mid, tip), n: norm([side * (0.07 + 0.03 * j), 1, slope]), bone: [BONE.tail, BONE.tail, 0] };
    };
    out.push({ kind: 'tail', i: j, u: j / 5, sd: side, chan: 2, len, hw: 0.0132, layer: VANE.tail, r: R(), A: pose(1.75, 0.0006), B: pose(13.4, 0.0004) });
  }
}
