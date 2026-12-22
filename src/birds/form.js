import { SPINE, RADII } from './loftData.js';

// Scan is a large breed; scale it to a homing pigeon (~33 cm beak to tail), millimetres to metres.
export const SCALE = 0.9e-3;
const N = SPINE.length;
const K = RADII[0].length - 1;

const clampI = (i, n) => (i < 0 ? 0 : i > n ? n : i);
const crW = (t) => {
  const t2 = t * t, t3 = t2 * t;
  return [-0.5 * t + t2 - 0.5 * t3, 1 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3];
};

/** Spine centre (z, y) and unit tangent at station s, in metres. */
export function spineAt(s) {
  const i = clampI(Math.floor(s), N - 2), t = s - i;
  const w = crW(t);
  let z = 0, y = 0;
  for (let k = 0; k < 4; k++) {
    const p = SPINE[clampI(i + k - 1, N - 1)];
    z += p[0] * w[k];
    y += p[1] * w[k];
  }
  const a = SPINE[clampI(i, N - 1)], b = SPINE[clampI(i + 1, N - 1)];
  const a0 = SPINE[clampI(i - 1, N - 1)], b1 = SPINE[clampI(i + 2, N - 1)];
  let tz = (1 - t) * (b[0] - a0[0]) + t * (b1[0] - a[0]);
  let ty = (1 - t) * (b[1] - a0[1]) + t * (b1[1] - a[1]);
  const l = Math.hypot(tz, ty) || 1;
  tz /= l;
  ty /= l;
  return { z: z * SCALE, y: y * SCALE, tz, ty };
}

/** Surface radius in metres. th: 0 = dorsal, +/-PI/2 = left/right, PI = ventral. */
export function radiusAt(s, th) {
  let a = Math.abs(th) % (2 * Math.PI);
  if (a > Math.PI) a = 2 * Math.PI - a;
  const f = (a / Math.PI) * K;
  const j = Math.min(Math.floor(f), K - 1), wj = crW(f - j);
  const i = clampI(Math.floor(s), N - 2), wi = crW(s - i);
  let r = 0;
  for (let m = 0; m < 4; m++) {
    const row = RADII[clampI(i + m - 1, N - 1)];
    let q = 0;
    for (let n = 0; n < 4; n++) {
      let c = j + n - 1;
      if (c < 0) c = -c;
      if (c > K) c = 2 * K - c;
      q += row[c] * wj[n];
    }
    r += q * wi[m];
  }
  return Math.max(r, 0.5) * SCALE;
}

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far the flank sits beneath the closed wing. */
export function wingInset(s, th) {
  const d = (Math.abs(th) * 180) / Math.PI;
  return 0.0088 * smooth(11, 16, s) * (1 - smooth(30.5, 33.8, s)) * smooth(3, 22, d) * (1 - smooth(98, 122, d));
}

export function pointAt(s, th, inset = 0, out = [0, 0, 0]) {
  const c = spineAt(s);
  const r = radiusAt(s, th) - (inset ? wingInset(s, th) * inset : 0);
  const u = Math.cos(th) * r;
  out[0] = Math.sin(th) * r;
  out[1] = c.y + c.tz * u;
  out[2] = c.z - c.ty * u;
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Position, outward normal and feather flow (towards the tail) at a surface coordinate. */
export function frameAt(s, th, inset = 0) {
  const e = 0.12, h = 0.03;
  const s0 = Math.max(0, s - e), s1 = Math.min(N - 1, s + e);
  const p = pointAt(s, th, inset);
  const ds = sub(pointAt(s0, th, inset), pointAt(s1, th, inset));
  const dt = sub(pointAt(s, th + h, inset), pointAt(s, th - h, inset));
  let n = norm(cross(dt, ds));
  const c = spineAt(s);
  if (dot3(n, sub(p, [0, c.y, c.z])) < 0) n = [-n[0], -n[1], -n[2]];
  let f = norm(ds);
  const k = dot3(f, n);
  f = norm([f[0] - n[0] * k, f[1] - n[1] * k, f[2] - n[2] * k]);
  const du = Math.hypot(...ds) / (s1 - s0);
  const dv = Math.hypot(...dt) / (2 * h);
  return { p, n, f, area: du * dv };
}

export const STATIONS = N;
