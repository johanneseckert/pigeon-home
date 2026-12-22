import * as THREE from 'three';
import { buildContour, buildFlight, rng } from './plumage.js';
import { buildSolid, buildThighFeathers, EYE } from './anatomy.js';
import { makeFeatherAtlas } from './featherAtlas.js';
import { birdMaterials } from './materials.js';
import { paint } from './palettes.js';
import { Rig } from './rig.js';
import { flightForm } from './flight.js';
import { cross, norm } from './form.js';

const strip = (nu, nv) => {
  const g = new THREE.InstancedBufferGeometry(), p = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push((i / nu) * 2 - 1, j / nv, 0);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  return g;
};
const inst = (a, n) => new THREE.InstancedBufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n);

const STILL = new Array(9).fill(0);

function eyeGeometry() {
  const g = new THREE.BufferGeometry(), pos = [], lo = [], ax = [], ay = [], az = [], idx = [];
  for (const sd of [1, -1]) {
    const n = [EYE.n[0] * sd, EYE.n[1], EYE.n[2]], x = norm(cross([0, 1, 0], n)), y = cross(n, x), base = pos.length / 3, A = 28, B = 14;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const t = (j / B) * 1.45, p = (i / A) * Math.PI * 2, l = [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)], r = EYE.radius * (1 + 0.05 * Math.exp(-t * t * 5));
      pos.push(...[0, 1, 2].map((k) => EYE.centre[k] * (k ? 1 : sd) + (x[k] * l[0] + y[k] * l[1] + n[k] * l[2]) * r));
      lo.push(...l); ax.push(...x); ay.push(...y); az.push(...n);
      if (i < A && j < B) { const a = base + j * (A + 1) + i; idx.push(a, a + A + 1, a + 1, a + 1, a + A + 1, a + A + 2); }
    }
  }
  const f = (a) => new THREE.Float32BufferAttribute(a, 3);
  g.setAttribute('position', f(pos)); g.setAttribute('aLocal', f(lo)); g.setAttribute('aAx', f(ax)); g.setAttribute('aAy', f(ay)); g.setAttribute('aAz', f(az)); g.setIndex(idx);
  return g;
}

/** Geometry and textures shared by the whole flock. */
export class BirdKit {
  constructor(renderer) {
    this.atlas = makeFeatherAtlas(renderer);
    const R = rng(99), air = flightForm(), list = [...buildContour(1, air), ...buildThighFeathers()];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    this.contourList = list;
    this.flightList = buildFlight(5);
    const flat = (l, f) => new Float32Array(l.flatMap(f));
    const dim = (f, w) => [f.hw, f.len, f.layer + f.r * 0.98, w];
    this.contour = {
      iRoot: inst(flat(list, (f) => f.root), 3), iCtrl: inst(flat(list, (f) => f.ctrl), 3), iTip: inst(flat(list, (f) => f.tip), 3), iN: inst(flat(list, (f) => f.n), 3),
      iDim: inst(flat(list, (f) => dim(f, f.puff)), 4), iBone: inst(flat(list, (f) => [...f.bone, f.s]), 4),
      ...Object.fromEntries(['iLR', 'iLT', 'iLN'].map((k, i) => [k, inst(flat(list, (f) => (f.lean ?? STILL).slice(i * 3, i * 3 + 3)), 3)])),
    };
    const fl = this.flightList;
    this.flight = {
      iRoot: inst(flat(fl, (f) => f.A.root), 3), iCtrl: inst(flat(fl, (f) => f.A.ctrl), 3), iTip: inst(flat(fl, (f) => f.A.tip), 3), iN: inst(flat(fl, (f) => f.A.n), 3),
      iDim: inst(flat(fl, (f) => dim(f, f.kind === 'under' ? 0 : 1)), 4), iBone: inst(flat(fl, (f) => [f.A.bone[0], f.A.bone[1], f.A.bone[2], f.chan]), 4),
    };
    const open = flat(fl, ({ B, wide }) => [...B.root, B.bone[0], ...B.ctrl, B.bone[1], ...B.tip, B.bone[2], ...B.n, wide ?? 1.1]);
    this.open = new THREE.DataTexture(open, 4, fl.length, THREE.RGBAFormat, THREE.FloatType);
    this.open.needsUpdate = true;
    this.solid = buildSolid(air);
    this.eye = eyeGeometry();
  }
}

export class Pigeon {
  constructor(kit, scene, shadowScene, morph, seed = 1) {
    this.kit = kit;
    this.rig = new Rig();
    const u = (value) => ({ value }), V4 = THREE.Vector4;
    const { body, wing, morph: M } = paint(morph, kit.contourList, kit.flightList, seed);
    const c = (a) => new THREE.Color(...a);
    this.u = {
      uBones: u(this.rig.data), uPuff: u(new V4(0, 0, 1, 0)), uSleek: u(0), uFold: u(new THREE.Vector3()), uPose: u(new V4(0, 0, 0, 1)), uId: u(-1), uKey: u(1), uBlink: u(0), uPupil: u(0.43), uFlight: u(kit.open),
      uSkinHead: u(c(M.head)), uSkinNeck: u(c(M.neck)), uSkinBody: u(c(M.belly)), uBeak: u(c(M.beak)), uFoot: u(c(M.foot)), uIris: u(c(M.iris)), uIrisIn: u(c(M.irisIn)),
    };
    const mats = birdMaterials(kit.atlas, this.u);
    this.puffShadow = u(new V4(0, 0, 1.3, 0));
    mats.contourDepth.uniforms.uPuff = this.puffShadow;

    const contour = strip(2, 3), flight = strip(4, 7), contourS = strip(2, 2);
    for (const g of [contour, contourS]) for (const k in kit.contour) g.setAttribute(k, kit.contour[k]);
    for (const k in kit.flight) flight.setAttribute(k, kit.flight[k]);
    const col = (g, o) => { g.setAttribute('iC1', inst(o.c1, 4)); g.setAttribute('iC2', inst(o.c2, 4)); g.setAttribute('iBand', inst(o.bd, 4)); };
    col(contour, body); col(flight, wing);
    for (const k of ['iC1', 'iC2', 'iBand']) contourS.setAttribute(k, contour.getAttribute(k));
    this.nContour = kit.contourList.length;
    contour.instanceCount = this.nContour; contourS.instanceCount = Math.round(this.nContour * 0.5); flight.instanceCount = kit.flightList.length;
    this.contourGeo = contour;

    this.sphere = new THREE.Sphere(new THREE.Vector3(), 0.36);
    const add = (sc, g, m) => { const o = new THREE.Mesh(g, m); o.boundingSphere = this.sphere; o.matrixAutoUpdate = false; o.userData.pigeon = this; sc.add(o); return o; };
    this.meshes = [add(scene, kit.solid, mats.solid), add(scene, kit.eye, mats.eye), add(scene, flight, mats.flight), add(scene, contour, mats.contour)];
    this.shadows = shadowScene ? [add(shadowScene, kit.solid, mats.solidDepth), add(shadowScene, flight, mats.flightDepth), add(shadowScene, contourS, mats.contourDepth)] : [];
  }

  /** Slot in the renderer's motion table, so temporal anti-aliasing can follow this bird. */
  set id(i) { this.u.uId.value = -(i + 1); }
  set key(k) { this.u.uKey.value = k; }

  set visible(v) { for (const m of [...this.meshes, ...this.shadows]) m.visible = v; }
  get visible() { return this.meshes[0].visible; }

  /** Fewer, slightly larger feathers when the bird is far away. */
  setDetail(dist) {
    const k = THREE.MathUtils.clamp(1.25 - dist * 0.16, 0.42, 1);
    this.contourGeo.instanceCount = Math.round(this.nContour * k);
    this.u.uPuff.value.z = 1 + (1 - k) * 0.5;
  }

  update() {
    const p = this.rig.pose, u = this.u;
    this.rig.solve();
    u.uPuff.value.x = p.puff; u.uPuff.value.y = p.neckPuff; u.uPuff.value.w = p.breath;
    this.puffShadow.value.set(p.puff, p.neckPuff, 1.3, p.breath);
    u.uFold.value.set(p.wing[0].open, p.wing[1].open, p.tail.fan);
    u.uPose.value.set(p.foot[0].grip, p.foot[1].grip, p.jaw, 1);
    u.uBlink.value = p.blink; u.uSleek.value = p.sleek;
    this.sphere.radius = 0.42 * p.scale; this.sphere.center.set(p.pos.x, p.pos.y + (p.lift + 0.1) * p.scale, p.pos.z);
  }
}
