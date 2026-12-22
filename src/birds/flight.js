import * as THREE from 'three';
import { STATIONS, cross, dot3, norm, pointAt, smooth } from './form.js';
import { WING, stationBone } from './plumage.js';
import { BODY_PIVOT, BODY_REST, NECK_BASE, Rig } from './rig.js';
import { CRUISE } from './stroke.js';

/**
 * The bird stretched out for flight. The museum scan stands: round back, upright neck. In the air a pigeon is one long
 * line from crown to tail over a belly like a boat, deepest at the breast.
 *
 * Outline traced from rock doves photographed side-on in cruising flight. Everything in parts of the length from bill tip (0)
 * to tail tip (1), height measured from the bill tip. Width from birds seen from below.
 */
const LENGTH = 0.385;
const TOP = [[0.1, 0.0965], [0.13, 0.1015], [0.17, 0.104], [0.22, 0.1035], [0.27, 0.1015], [0.32, 0.099], [0.38, 0.0957], [0.44, 0.0925], [0.5, 0.0875], [0.56, 0.0805], [0.62, 0.0715], [0.68, 0.0598], [0.74, 0.0458], [0.8, 0.0312], [0.86, 0.0152], [0.92, 0.0005]];
const BELLY = [[0.06, -0.001], [0.09, -0.01], [0.12, -0.022], [0.15, -0.036], [0.2, -0.0585], [0.25, -0.078], [0.3, -0.0935], [0.35, -0.105], [0.4, -0.111], [0.45, -0.1115], [0.5, -0.1055], [0.55, -0.0945], [0.6, -0.081], [0.65, -0.0675], [0.7, -0.0535], [0.75, -0.039], [0.8, -0.0245], [0.86, -0.0135], [0.92, -0.0105]];
const WIDE = [[0.08, 0.082], [0.13, 0.09], [0.17, 0.099], [0.21, 0.117], [0.25, 0.142], [0.29, 0.17], [0.33, 0.196], [0.37, 0.212], [0.42, 0.217], [0.48, 0.211], [0.54, 0.197], [0.6, 0.176], [0.66, 0.151], [0.72, 0.126], [0.78, 0.104], [0.84, 0.088]];
const read = (T, x) => { let i = 1; while (i < T.length - 1 && T[i][0] < x) i++; const p = T[Math.max(0, i - 2)], a = T[i - 1], b = T[i], q = T[Math.min(T.length - 1, i + 1)], h = b[0] - a[0], t = Math.min(1.5, Math.max(-0.5, (x - a[0]) / h)), m0 = ((b[1] - p[1]) / (b[0] - p[0] || h)) * h, m1 = ((q[1] - a[1]) / (q[0] - a[0] || h)) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1; };
const SHOULDER = [0.295, 0.065], BILL = [0, 0.1963, 0.17], RAD = Math.PI / 180;
/** Where a station of the standing body ends up along the flying one, and how far its top lies behind its belly. */
const along = (s) => (s < 30.5 ? 0.324 + (30.5 - s) * 0.0204 : 0.324 - (s - 30.5) * 0.0175) - 0.004 * Math.exp(-(((s - 30.5) / 3) ** 2));
const slant = (s) => 0.006 + 0.034 * smooth(18, 41, s);

/** Neck reach and rise that put the bill where the photographs have it, for the given body and head attitude. */
export const NECK_POSE = (() => {
  const turn = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + y * Math.sin(a)], P = (BODY_REST - CRUISE.nose) * RAD;
  const S = turn(WING.shoulder[1] - BODY_PIVOT.y, WING.shoulder[2] - BODY_PIVOT.z, P), N = turn(NECK_BASE.y - BODY_PIVOT.y, NECK_BASE.z - BODY_PIVOT.z, P), h = turn(0.1917 - BILL[1], 0.1173 - BILL[2], CRUISE.head);
  const y = S[0] - SHOULDER[1] * LENGTH + h[0] - N[0], z = S[1] + SHOULDER[0] * LENGTH + h[1] - N[1]; return { reach: Math.hypot(y, z), rise: Math.atan2(y, z) };
})();

/** Offsets that turn the standing body into the flying one, expressed in the standing pose so that the skeleton can carry them. */
export function flightForm() {
  const rig = new Rig(), p = rig.pose, P = (BODY_REST - CRUISE.nose) * RAD, c = Math.cos(P), s0 = Math.sin(P), at = (y, z) => [BODY_PIVOT.y + (y - BODY_PIVOT.y) * c - (z - BODY_PIVOT.z) * s0, BODY_PIVOT.z + (z - BODY_PIVOT.z) * c + (y - BODY_PIVOT.y) * s0];
  const [ny, nz] = at(NECK_BASE.y, NECK_BASE.z), [sy, sz] = at(WING.shoulder[1], WING.shoulder[2]); p.pitch = P; p.sleek = 1; p.tail.pitch = CRUISE.tail; p.head.pitch = CRUISE.head; p.head.relax = CRUISE.relax; p.head.pos.set(0, ny + Math.sin(NECK_POSE.rise) * NECK_POSE.reach, nz + Math.cos(NECK_POSE.rise) * NECK_POSE.reach); rig.solve();
  const by = sy - SHOULDER[1] * LENGTH, bz = sz + SHOULDER[0] * LENGTH, M = rig.mats, mix = new THREE.Matrix4(), v = new THREE.Vector3();
  const skin = ([a, b, w]) => { const A = M[a].elements, B = M[b].elements, E = mix.elements; for (let i = 0; i < 16; i++) E[i] = A[i] * (1 - w) + B[i] * w; return mix; };
  /** Surface of the flying bird at a station and angle, in the air. */
  const air = (s, th) => {
    const k = 1 - smooth(40.6, 44.6, s), q = v.fromArray(pointAt(s, th, 1)).applyMatrix4(skin(stationBone(s))).toArray(); if (k <= 0) return q;
    const x = along(s), t = slant(s), cs = Math.cos(th), sn = Math.sin(th), top = read(TOP, x + t), low = read(BELLY, x - t), b = read(WIDE, x) / 2, e = 2.12, r = (Math.abs(cs) ** e + Math.abs(sn) ** e) ** (-1 / e);
    const X = x + t * cs * r, Y = (top + low) / 2 + ((top - low) / 2) * cs * r, o = [sn * r * b * LENGTH, by + Y * LENGTH, bz - X * LENGTH]; return o.map((n, i) => q[i] + (n - q[i]) * k);
  };
  const rest = (p3, bone) => v.fromArray(p3).applyMatrix4(skin(bone).invert()).toArray();
  return {
    /** The same point, carried back into the standing pose by the bone that will move it. */
    point: (s, th, bone = stationBone(s)) => rest(air(s, th), bone),
    frame(s, th, bone = stationBone(s)) {
      const e = 0.12, h = 0.03, a = air(Math.max(0, s - e), th), b = air(Math.min(STATIONS - 1, s + e), th), l = air(s, th + h), r = air(s, th - h), m = air(s, 0), w = air(s, Math.PI), q = air(s, th), sub = (i, j) => i.map((n, k) => n - j[k]);
      let n = norm(cross(sub(l, r), sub(a, b))); if (dot3(n, sub(q, [0, (m[1] + w[1]) / 2, (m[2] + w[2]) / 2])) < 0) n = n.map((i) => -i);
      const N = v.fromArray(n).transformDirection(skin(bone).invert()).toArray(); return { p: rest(q, bone), n: N };
    },
  };
}
