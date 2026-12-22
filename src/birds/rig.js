import * as THREE from 'three';
import { spineAt } from './form.js';
import { BONE, NECK, WING, TAIL_ROOT } from './plumage.js';
import { LEG } from './anatomy.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q4 = THREE.Quaternion;
const v = (a, s = 1) => new V3(a[0] * s, a[1], a[2]);
const node = (s) => { const c = spineAt(s); return { p: new V3(0, c.y, c.z), t: new V3(0, c.ty, c.tz) }; };

const N0 = node(NECK.s0), N1 = node(NECK.s1);
export const HEAD_REST = N1.p.clone();
export const BODY_PIVOT = new V3(0, 0.092, 0.026);
const TAIL = v(TAIL_ROOT);
const L1 = v(LEG.knee).distanceTo(v(LEG.ankle)), L2 = v(LEG.ankle).distanceTo(v(LEG.foot));
export const FOOT_REST = v(LEG.foot);

const e = new THREE.Euler(0, 0, 0, 'YXZ');
const q = new Q4(), q2 = new Q4(), qb = new Q4(), qh = new Q4();
const a = new V3(), b = new V3(), c = new V3(), d = new V3(), t = new V3(), t0 = new V3(), t1 = new V3(), one = new V3(1, 1, 1);
const m = new M4(), m2 = new M4(), mb = new M4(), root = new M4(), rootInv = new M4();

const bez = (p0, c1, c2, p3, u, out, tan) => {
  const w = 1 - u;
  out.set(0, 0, 0).addScaledVector(p0, w * w * w).addScaledVector(c1, 3 * w * w * u).addScaledVector(c2, 3 * w * u * u).addScaledVector(p3, u * u * u);
  tan.set(0, 0, 0).addScaledVector(p0, -w * w).addScaledVector(c1, w * w - 2 * w * u).addScaledVector(c2, 2 * w * u - u * u).addScaledVector(p3, u * u).normalize();
};
const HANDLE = 0.4;
const REST = Array.from({ length: NECK.n }, (_, i) => {
  const l = N0.p.distanceTo(N1.p) * HANDLE, p = new V3(), tn = new V3();
  bez(N0.p, N0.p.clone().addScaledVector(N0.t, l), N1.p.clone().addScaledVector(N1.t, -l), N1.p, (i + 1) / (NECK.n + 1), p, tn);
  return { p, t: tn };
});

const about = (out, pivot, quat, to = pivot) => out.compose(to, quat, one).multiply(m2.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
const basis = (out, dir, side) => {
  a.copy(side).addScaledVector(dir, -side.dot(dir)).normalize();
  b.crossVectors(dir, a);
  return out.makeBasis(a, b, dir);
};
const SIDE = new V3(1, 0, 0), HIP = new V3(0, -0.002, -0.042), RUMP = new V3(0, 0.0103, -0.0054); // in flight the legs fold back and the tail carries on the line of the back
export const NECK_BASE = N0.p.clone(), BODY_REST = 33.8; // body angle of the standing bird in degrees
const legRest = [1, -1].map((s) => {
  const K = v(LEG.knee, s), A = v(LEG.ankle, s), F = v(LEG.foot, s);
  return { K, A, F, tib: basis(new M4(), A.clone().sub(K).normalize(), SIDE).transpose(), tar: basis(new M4(), F.clone().sub(A).normalize(), SIDE).transpose() };
});

export function restPose() {
  const wing = () => ({ open: 0, tilt: 0, flap: 0, sweep: 0, twist: 0, flex: 0, bend: 0, fold: 0, hand: 0 });
  return {
    pos: new V3(), scale: 1, yaw: 0, pitch: 0, roll: 0, twist: 0, lift: 0, shift: 0,
    head: { pos: HEAD_REST.clone(), yaw: 0, pitch: 0, roll: 0, relax: 0 },
    tail: { pitch: 0, yaw: 0, fan: 0 },
    wing: [wing(), wing()],
    foot: [1, -1].map((s) => ({ pos: new V3(FOOT_REST.x * s, 0, FOOT_REST.z), yaw: 0, pitch: 0, grip: 0, world: false })),
    puff: 0, neckPuff: 0, breath: 0, jaw: 0, blink: 0, sleek: 0,
  };
}

/** Solves a pose into skinning matrices (world space). */
export class Rig {
  constructor() {
    this.data = new Float32Array(BONE.count * 16);
    this.mats = Array.from({ length: BONE.count }, (_, i) => { const x = new M4(); x.elements = this.data.subarray(i * 16, i * 16 + 16); return x.identity(); });
    this.pose = restPose();
    this.headWorld = new M4();
  }

  solve() {
    const P = this.pose, M = this.mats;
    root.makeRotationFromEuler(e.set(P.slopeX ?? 0, P.yaw, P.slopeZ ?? 0, 'ZXY')).scale(d.setScalar(P.scale)).setPosition(P.pos);
    rootInv.copy(root).invert();

    qb.setFromEuler(e.set(P.pitch, P.twist, P.roll, 'YXZ'));
    about(mb, BODY_PIVOT, qb, c.copy(BODY_PIVOT).add(d.set(0, P.lift, P.shift)));
    M[BONE.body].copy(mb);

    const h = P.head;
    qh.setFromEuler(e.set(h.pitch, h.yaw, h.roll, 'YXZ'));
    about(M[BONE.head], HEAD_REST, qh, h.pos);

    const p0 = N0.p.clone().applyMatrix4(mb), p3 = h.pos, len = p0.distanceTo(p3) * HANDLE;
    t0.copy(N0.t).applyQuaternion(qb);
    t1.copy(N1.t).applyQuaternion(q2.setFromAxisAngle(SIDE, h.relax)).applyQuaternion(qh); // stretched neck enters the head from behind, not from below
    const c1 = p0.clone().addScaledVector(t0, len), c2 = p3.clone().addScaledVector(t1, -len);
    const by = P.twist;
    for (let i = 0; i < NECK.n; i++) {
      const u = (i + 1) / (NECK.n + 1), w = u * u * (3 - 2 * u);
      bez(p0, c1, c2, p3, u, c, t);
      q.setFromEuler(e.set(P.pitch + (h.pitch - P.pitch) * w, by + (h.yaw - by) * w, P.roll + (h.roll - P.roll) * w, 'YXZ'));
      d.copy(REST[i].t).applyQuaternion(q);
      q2.setFromUnitVectors(d, t).multiply(q);
      about(M[BONE.neck + i], REST[i].p, q2, c);
    }

    q.setFromEuler(e.set(P.tail.pitch, P.tail.yaw, 0, 'YXZ'));
    M[BONE.tail].copy(mb).multiply(about(m, TAIL, q, c.copy(TAIL).addScaledVector(RUMP, P.sleek)));

    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1, w = P.wing[k], B = k ? BONE.wingR : BONE.wingL, f = w.flex;
      const S = v(WING.shoulder, s), E = v(WING.elbow, s).add(S), W = v(WING.wrist, s).add(S);
      // the stroke plane leans back by `tilt`, the chord keeps its own angle to the body; twist and hand > 0 turn the leading edge down
      q.setFromEuler(e.set(-w.tilt, 0, 0, 'XYZ'));
      q.multiply(q2.setFromEuler(e.set(0, 0, s * w.flap, 'XYZ')));
      q.multiply(q2.setFromEuler(e.set(0, s * (w.sweep + 0.42 * f), 0, 'XYZ')));
      q.multiply(q2.setFromEuler(e.set(w.tilt + w.twist, 0, 0, 'XYZ')));
      M[B].copy(mb).multiply(about(m, S, q));
      q.setFromEuler(e.set(0, -s * 1.05 * f, 0, 'XYZ'));
      M[B + 1].copy(M[B]).multiply(about(m, E, q));
      q.setFromEuler(e.set(0, s * (1.4 * f - w.fold), 0, 'XYZ'));
      q.multiply(q2.setFromEuler(e.set(0, 0, s * w.bend, 'XYZ')));
      q.multiply(q2.setFromEuler(e.set(w.hand, 0, 0, 'XYZ')));
      M[B + 2].copy(M[B + 1]).multiply(about(m, W, q));
    }

    for (let k = 0; k < 2; k++) {
      const R = legRest[k], ft = P.foot[k], B = k ? BONE.legR : BONE.legL;
      const K = R.K.clone().add(HIP.clone().multiplyScalar(P.sleek)).applyMatrix4(mb), F = ft.pos.clone();
      let fy = ft.yaw;
      if (ft.world) { F.applyMatrix4(rootInv); fy -= P.yaw; }
      F.y += FOOT_REST.y;
      d.copy(F).sub(K);
      const max = (L1 + L2) * 0.985, min = Math.abs(L1 - L2) + 0.006;
      let len2 = d.length();
      if (len2 > max) { F.copy(K).addScaledVector(d, max / len2); len2 = max; } else if (len2 < min) { F.copy(K).addScaledVector(d, min / Math.max(len2, 1e-5)); len2 = min; }
      d.copy(F).sub(K).divideScalar(len2);
      const x = (L1 * L1 - L2 * L2 + len2 * len2) / (2 * len2), y = Math.sqrt(Math.max(0, L1 * L1 - x * x));
      c.set(0, 0.12, -1).addScaledVector(d, d.z - 0.12 * d.y).normalize();
      const A = K.clone().addScaledVector(d, x).addScaledVector(c, y);
      basis(m, t.copy(A).sub(K).normalize(), SIDE).multiply(R.tib).setPosition(0, 0, 0);
      M[B].makeTranslation(K.x, K.y, K.z).multiply(m).multiply(m2.makeTranslation(-R.K.x, -R.K.y, -R.K.z));
      basis(m, t.copy(F).sub(A).normalize(), SIDE).multiply(R.tar).setPosition(0, 0, 0);
      M[B + 1].makeTranslation(A.x, A.y, A.z).multiply(m).multiply(m2.makeTranslation(-R.A.x, -R.A.y, -R.A.z));
      q.setFromEuler(e.set(ft.pitch, fy, 0, 'YXZ'));
      about(M[B + 2], R.F, q, F);
    }
    for (const x of M) x.premultiply(root);
    this.headWorld.copy(M[BONE.head]);
  }
}
