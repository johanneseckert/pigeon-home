import * as THREE from 'three';
import { Pipeline } from '../core/pipeline.js';
import { Env } from '../core/env.js';
import { shared, MAX_LIGHTS } from '../core/shared.js';
import { LOOKS, applyLook } from '../cities/looks.js';
import { BirdKit, Pigeon } from '../birds/pigeon.js';
import { Actor, damp, ss } from '../birds/actor.js';
import { Library } from '../world/material.js';
import { Kit } from '../world/kit.js';
import { makeUnits } from '../world/parts.js';
import { Fx } from '../world/fx.js';
import { Seeds } from '../world/seeds.js';
import { Level } from './level.js';
import { Flight } from './flight.js';
import { Chase, Flock } from './others.js';
import { Company } from './table.js';
import { Stream } from './stream.js';
import { FLAG } from '../world/material.js';
import { screenMaterial } from '../world/screens.js';

const CITY = { berlin: () => import('../cities/berlin.js'), venice: () => import('../cities/venice.js'), newyork: () => import('../cities/newyork.js') };
const RAD = Math.PI / 180, { Vector3 } = THREE, HALF = Math.tan(17 * Math.PI / 180); // half the field of view, top to bottom
const soft = (v, a, b) => { const m = Math.abs(v); return m <= a ? v : Math.sign(v) * (a + (b - a) * Math.tanh((m - a) / (b - a))); };
export const HERO = 1.56;

export class Game {
  constructor(canvas, input, on = () => {}) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.on = on; this.input = input; this.canvas = canvas;
    this.r.debug.onShaderError = (gl, p, v, f) => { this.error = (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + gl.getProgramInfoLog(p); console.error(this.error); };
    this.pipe = new Pipeline(this.r); this.env = new Env(this.r); this.cam = new THREE.PerspectiveCamera(34, 1, 0.25, 2500); this.T = new Vector3(); this.sunC = new Vector3(); this.view = { x: 0, half: 6 }; this.mode = 'menu'; this.shot = { d: 6, yaw: -8, pitch: -6, ox: 0.6, oy: 0.4 }; this.blend = 0; this.time = 0; this.fade = 0; this.fadeTo = 1; this.px = 0; this.py = 0; this.slow = 0; this.frames = [];
    this.units = makeUnits();
  }

  async init() {
    const b = await new THREE.TextureLoader().loadAsync('textures/blue.png'); b.minFilter = b.magFilter = THREE.NearestFilter; b.wrapS = b.wrapT = THREE.RepeatWrapping; b.generateMipmaps = false; shared.uBlue.value = b;
    this.meta = await (await fetch('textures/mat/meta.json')).json(); this.kit = new BirdKit(this.r); this.resize();
  }

  resize() { const w = innerWidth, h = innerHeight; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.pipe.setSize(w, h, Math.min(devicePixelRatio, 2)); }

  /** Frees a city's geometry and textures now; returns a function that drops its shaders once the next city has compiled its own. */
  dispose() {
    this.stream?.dispose(); const mats = new Set();
    for (const s of [this.scene, this.near, this.far]) s?.traverse((o) => { if (!o.isMesh || o === this.env.sky) return; o.geometry.dispose(); mats.add(o.material); });
    if (this.lib) for (const k of ['tA', 'tB']) this.lib.uniforms[k].value?.dispose(); this.lib?.screen?.uniforms.tAds.value.dispose();
    return () => mats.forEach((m) => m.dispose());
  }

  async load(city, progress = () => {}) {
    this.ready = false; const release = this.dispose(), look = LOOKS[city], [mod] = await Promise.all([CITY[city](), this.env.load(city, look)]), C = mod.default; this.city = city; this.C = C;
    this.lib = new Library(this.r); await this.lib.load(C.materials, this.meta, progress); if (C.screens) this.lib.screen = await screenMaterial(this.lib, C.screens);
    [this.scene, this.near, this.far] = [0, 1, 2].map(() => { const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; return s; }); applyLook(this.pipe, look); this.lib.uniforms.uGlow.value = look.lit ?? 1; this.scene.add(this.env.sky);
    const W = (this.W = { city, r: this.r, pipe: this.pipe, scene: this.scene, near: this.near, far: this.far, lib: this.lib, units: this.units, sink: null, mesh: (g, m, z = 0) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.renderOrder = z; this.scene.add(o); W.sink?.push(o); return o; } }); this.fx = W.fx = new Fx(W); this.seeds = new Seeds(W); const L = (this.L = new Level()); L.say = (e, d) => this.say(e, d); C.setup(L, W); C.life?.(L, W);
    if (C.water) this.lib.water.uniforms.uDeep.value.setRGB(...C.water);
    this.floor = []; if (C.ground) { const k = new Kit(this.lib, { chunk: 1e6 }), g = C.ground, y = g.y; k.group = 'far'; k.quad(new Vector3(-900, y, 90), new Vector3(900, y, 90), new Vector3(900, y, -900), new Vector3(-900, y, -900), { m: g.m, tint: g.tint, flag: FLAG.flat }); this.floor = k.build(W); } if (C.sea) this.floor.push(W.mesh(new THREE.PlaneGeometry(2400, 1500, 1, 1).rotateX(-Math.PI / 2).translate(0, C.sea, -650), this.lib.water)); for (const m of this.floor) { m.matrixWorld = this.floorM ??= new THREE.Matrix4(); m.frustumCulled = false; }
    this.stream = new Stream(W, L, C, this.seed ?? Math.floor(Math.random() * 1e9), this.only); for (let i = 0; i < 4000 && (i < 2 || this.stream.jobs.length); i++) { this.stream.update(0, 30); if (i % 6 === 5) await new Promise((r) => setTimeout(r)); }
    const P = (m, i) => new Pigeon(this.kit, this.scene, this.near, m, i), H = L.homes.reduce((a, b) => (b.start.x < a.start.x ? b : a)); this.leg = 0; this.hero = new Flight(new Actor(P('bluebar', 3), HERO), L, L.say); this.hero.place(H.start.x, H.start.y); this.chase = new Chase(C.flock.map((m, i) => P(m, 11 + i)), L, L.say); this.chase.seat(L.route.find((w) => w.home)); this.flock = new Flock(C.residents.map((m, i) => P(m, 30 + i)), L, L.say); this.company = new Company(L, this.chase, this.flock);
    this.actors = [this.hero.a, ...this.chase.b.map((o) => o.a), ...this.flock.b.map((o) => o.a)]; this.actors.forEach((a, i) => { a.b.id = i; a.b.key = i === 0 ? 1.22 : i <= this.chase.b.length ? 1 : 0.9; });
    this.eaten = 0; this.plate = null; this.gulp = 0; this.best = -1e9; this.halt = 0; this.time = 0; this.rest = 0; this.state = 'loft'; this.origin = H.start.x; this.blend = 0; this.lead = 0; Object.assign(this.shot, { d: 6.9, yaw: 16, pitch: -1.5, ox: 0.7, oy: 1.12 }); this.snap(); this.warm(); release(); this.ready = true;
  }

  warm() { this.r.compile(this.scene, this.cam); this.step(1 / 60, true); this.pipe.resetFrames = 4; }
  snap() { const h = this.hero; this.T.set(h.x + 0.6, h.y + (this.state === 'loft' ? 1.12 : 0.5), 0); this.pipe.resetFrames = 3; this.farX = 1e9; }

  /** Something spooks the loft: everyone goes, and so do you. */
  startle() { const w = this.chase.w; if (!w?.home || w.leave) return; w.leave = true; this.L.alarm?.(this.hero); this.state = 'chase'; this.on('startle', { x: this.hero.x, y: this.hero.y }); const h = this.hero; this.kick = h.air ? 0 : 1.25; for (let i = 0; i < 3; i++) this.fx.puff(h.x - 0.5 - i * 0.7, h.y + 0.6 + i * 0.3, 3); for (const o of this.flock.b) if (o.st === undefined && o.state === 'sit' && !o.r.tame && Math.abs(o.a.pos.x - h.x) < 5) o.r.scare = true; }

  say(e, d) { this.on(e, d); if (e === 'bump') this.fx.puff(this.hero.x, this.hero.y + 0.25, 4); if (e === 'cloth') this.fx.puff(this.hero.x - 0.2, this.hero.y + 0.25, 3 + Math.round(d.v)); if (e === 'flush') this.fx.puff(d.x, d.y + 0.2, 2, [0.55, 0.57, 0.6]); if (e === 'takeoff' && Math.random() < 0.35) this.fx.puff(this.hero.x, this.hero.y + 0.15, 1); }

  update(dt) {
    if (!this.ready) return; dt = Math.max(0.001, Math.min(0.05, dt)) * (this.C.pace ?? 1); const L = this.L, h = this.hero, I = this.input; I.poll(); const play = this.mode === 'play', nil = { x: 0, up: false, down: false, act: false }; this.time += dt; L.time = this.time; this.stream.update(this.T.x);
    for (const t of L.things) t.update?.(dt, this.time, h, L); const m = this.stream.module(h.x), cap = L.ceiling(h.x + (h.air ? h.vx * 0.12 : 0)); L.floorY = m ? (m.floor ?? Math.min(m.y, m.prev) - 9.5) : -1e9; L.cap = cap > (L.cap ?? cap) ? damp(L.cap, cap, 9, dt) : Math.max(cap, (L.cap ?? cap) - dt * 4.4);
    if (this.kick > 0) { this.kick -= dt; if (this.kick <= 0 && !h.air) { h.leave(3.7); h.vx += 2.8; h.a.face = 1; this.on('takeoff'); } }
    h.update(dt, play && this.state !== 'loft' ? I : nil); for (const e of h.a.events.splice(0)) { this.on(e, { who: 'hero', x: h.x, y: h.y, weary: h.weary, easy: h.easy }); if (e === 'peck') this.bite(); }
    this.company.update(dt, h); for (const [who, F] of [['chase', this.chase], ['flock', this.flock]]) { F.update(dt, h, this.view); for (const o of F.b) for (const e of o.a.events.splice(0)) if (e !== 'step') { this.on(e, { who, x: o.a.pos.x, y: o.a.pos.y, z: o.a.pos.z }); if (e === 'peck' && o.guest?.there) this.nibble(o); } }
    if (h.y < (L.floorY ?? -1e9) && !this.falling) { this.falling = true; this.fadeTo = 0; this.on('gust'); } if (this.falling && this.fade < 0.03) { this.falling = false; h.place(h.safe.x, h.safe.y + 0.02, h.a.face); this.snap(); this.fadeTo = 1; }
    this.meal(dt, play ? I : nil); this.nudge(dt, play ? I : nil);
    if (play && this.state === 'loft') { this.rest += dt; if (this.rest > 1.5 || (this.rest > 0.5 && (I.up || I.x))) this.startle(); }
    if (play && this.state === 'chase' && !h.air) { const H = L.homes.find((q) => q.leg > this.leg && h.x > q.x0 && h.x < q.x1 && h.y > q.y0 && h.y < q.y1); if (H) { this.leg = H.leg; this.state = 'home'; this.rest = 0; const hw = L.route.find((w) => w.home && w.leg === H.leg); if (hw && this.chase.w !== hw) { hw.leave = false; this.chase.go(hw); } this.on('home', { leg: this.leg, metres: Math.round(h.x - this.origin), eaten: this.eaten }); h.a.play('coo'); } }
    if (this.state === 'home') { this.rest += dt; const there = this.chase.w?.home && this.chase.b.filter((o) => o.st === 'sit').length > 3; if ((this.rest > (this.C.rest ?? 4.6) && there) || (h.air && this.rest > 0.7)) { this.startle(); if (this.state !== 'chase') this.state = 'chase'; } }
    this.fade = damp(this.fade, this.fadeTo, this.fadeTo ? 2.4 : 7, dt); this.camera(dt); this.track(); this.step(dt); this.adapt(dt);
  }

  /** World motion of every bird since the last frame, for temporal anti-aliasing and motion blur. */
  track() { this.actors.forEach((a, i) => { const q = (a.was ??= a.pos.clone()), m = this.pipe.moves[i].copy(a.pos).sub(q); if (m.lengthSq() > 1) m.set(0, 0, 0); q.copy(a.pos); }); }

  /** Land near seeds and the bird walks up and eats for as long as you let it. Steering on ends the meal; walking past still gets you one peck. */
  meal(dt, I) {
    const h = this.hero, a = h.a; h.seat = null; if (h.air && h.fed < 0.985 && h.vy < 0 && Math.abs(h.vx) < 4.2) { const q = this.L.feeds.find((f) => f.left > 0 && Math.abs(h.x + h.vx * 0.4 - f.x) < 0.9 && h.y > f.y && h.y - f.y < 2); if (q) this.company.call(q, h); }
    if (h.air || h.fed > 0.985 || this.state === 'loft') { this.plate = null; return; }
    let c = null, b = I.x ? 0.4 : 1.15; for (const q of this.L.feeds) { const d = Math.abs(q.x - h.x); if (q.left > 0 && d < b && Math.abs(q.y - h.y) < 0.34) { b = d; c = q; } } if (c !== this.plate) { this.plate = c; this.wait = 0; this.sip = false; this.gulp = 0; } if (!c || a.act === 'peck' || a.act === 'coo') return; this.wait += dt;
    if (I.x) { if (!this.sip) { this.sip = true; a.play('peck', 0.44); } return; }
    this.company.call(c, h); const side = Math.sign(h.x - c.x) || -a.face, seat = c.home ? h.x : c.x + side * (c.loose ? 0.2 : 0.29); if (Math.abs(seat - h.x) > 0.05 && this.wait < 1.6) { h.seat = seat; return; }
    if (!c.home) a.face = -side; if ((this.gulp -= dt) > 0) return; if (Math.abs(h.vx) < 0.15) { a.play('peck', 0.46); this.wait = 1.6; }
  }

  /** Trying hard and getting nowhere for a while: the others call from where they sit, which is always the way on. */
  nudge(dt, I) {
    const h = this.hero; if (this.state !== 'chase' || h.x > this.best + 1) { this.best = h.x; this.halt = 0; return; }
    if ((I.x || I.up) && h.a.act !== 'peck') this.halt += dt; if (this.halt < 13) return; const near = this.chase.b.map((o) => o.a.pos).sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x))[0]; this.halt = -30; this.glance = 5; this.on('stuck', { x: near.x, y: near.y, z: near.z });
  }

  /** The beak hits the plate. */
  bite() {
    const h = this.hero, f = this.L.feeds.find((q) => q.left > 0 && Math.abs(q.x - h.x) < 0.55 && Math.abs(q.y - h.y) < 0.34); if (!f || h.air) return;
    this.company.call(f, h); f.left--; this.eaten++; if (this.eaten % 2 === 0) this.gulp = 0.45; h.fed = Math.min(1, h.fed + 0.08); this.seeds.toss(f, h.x); this.on('seed', { x: h.x, y: h.y, left: f.left, fed: h.fed, city: this.city, loose: !!f.loose });
  }

  /** A friend's beak at the player's dish: a grain or two jump, but what is left for the player stays as it is. */
  nibble(o) { const { f } = o.guest, p = o.a.pos; if (f.left <= 0) o.guest.crumbs--; this.seeds.toss(f, p.x, p.z, 2); this.on('share', { x: p.x, y: p.y, z: p.z }); }

  camera(dt) {
    const h = this.hero, L = this.L, I = this.input, menu = this.mode === 'menu', close = menu ? 0 : this.state === 'loft' ? 0.12 : this.state === 'home' ? 0.15 : 1, t = this.time; this.blend = damp(this.blend, close, menu ? 1.2 : 1.05, dt); const s = L.shot(h.x), S = this.shot, C = { d: 7.4, yaw: 13, pitch: -1.5, ox: 0.7, oy: 1.12 }, b = this.blend;
    for (const k of ['d', 'yaw', 'pitch', 'ox', 'oy']) S[k] = damp(S[k], C[k] + (s[k] - C[k]) * ss(0, 1, b), 5, dt); const run = this.state === 'chase' && !menu ? 1 : 0, gap = run ? Math.max(0, Math.min(10, this.chase.near)) : 0, A = this.cam.aspect, back = Math.min(2, Math.max(1, (1.6 / A) ** 0.62)), wide = HALF * S.d * 0.8 * back * A; this.lead = damp(this.lead, soft((h.air ? h.vx * 0.12 : 0) + (run ? Math.max(0.5, Math.min(3.4, gap * 0.5)) : h.a.face * S.ox * (0.4 + 0.6 * b)), wide * 0.34, wide * 0.56), 1.7, dt); const sp = h.air ? Math.hypot(h.vx, h.vy) : 0; this.pull = damp(this.pull ?? 0, b * (sp * 0.02 + run * 0.02), 1.2, dt);
    // a look towards the flock when the player is stuck
    this.glance = Math.max(0, (this.glance ?? 0) - dt); const gk = (this.gaze = damp(this.gaze ?? 0, this.glance > 0 ? 1 : 0, 2.4, dt)), F = this.chase.b, off = (i, at) => (gk > 0.01 ? Math.max(-9, Math.min(9, F.reduce((q, o) => q + o.a.pos.getComponent(i), 0) / F.length - at)) : 0), fx = off(0, h.x), fy = off(1, h.y), gx = fx / 2 - this.lead, gy = fy / 2 + 0.2 - S.oy - (this.peek ?? 0);
    const T = this.T; T.x = damp(T.x, h.x + this.lead + gx * gk, 5.5, dt); const burst = run && this.chase.fresh > 0.4 ? 1 : 0; this.zoom = damp(this.zoom ?? 1, burst ? 1.3 : run ? Math.max(1, Math.min(1.24, (gap - this.lead + 0.9) / wide)) : 1, burst ? 2.6 : 1.3, dt); this.peek = damp(this.peek ?? 0, run ? Math.max(-0.7, Math.min(burst ? 1.7 : 1.3, this.chase.rise * (burst ? 0.42 : 0.2))) : 0, burst ? 2.6 : 1.2, dt); T.y = damp(T.y, h.y + S.oy + this.peek + gy * gk + (h.air ? h.vy * 0.09 : 0), h.air ? 3.4 : 2.6, dt); T.z = damp(T.z, s.z ?? 0, 3, dt); this.px = damp(this.px, I.mx, 3, dt); this.py = damp(this.py, I.my, 3, dt);
    const n = (a, f) => (this.calm ? 0 : Math.sin(t * f + a) * 0.5 + Math.sin(t * f * 2.3 + a * 3) * 0.3), yaw = (S.yaw - this.px * 5.5 + n(1, 0.23) * 0.5) * RAD, pitch = (S.pitch + this.py * 3 + n(4, 0.31) * 0.3 - (this.high ?? 0) * 2.6) * RAD, high = (this.high = damp(this.high ?? 0, h.air && !menu ? ss(0, 1, (h.y - L.base(h.x)) / Math.max(2, L.cap - L.base(h.x))) + Math.min(0.5, Math.max(0, h.y - L.base(h.x) - 3) * 0.06) : 0, 1.1, dt)), near = S.d * 0.8 * Math.min(1.48, this.zoom * (1 + 0.24 * high)) * (1 + this.pull) * back, both = Math.max((Math.abs(fy) + 1.1) / 1.8, (Math.abs(fx) + 1.8) / (1.8 * A)) / HALF, d = near * (1 + gk * (Math.max(1.2, Math.min(2.1, both / near)) - 1)), c = this.cam;
    c.position.set(T.x + Math.sin(yaw) * Math.cos(pitch) * d, T.y - Math.sin(pitch) * d + n(7, 0.4) * 0.012, T.z + Math.cos(yaw) * Math.cos(pitch) * d); c.up.set(this.calm ? 0 : Math.sin(n(9, 0.2) * 0.004 - h.vx * 0.0006), 1, 0); c.lookAt(T); this.view.half = HALF * d * A; this.view.x = T.x + this.keep(h); const f = c.position.distanceTo(h.a.pos); this.pipe.dof.focus = damp(this.pipe.dof.focus, f, 6, dt); this.pipe.dof.aperture = 5 + 26 / Math.max(2, d);
  }

  /** Slides the camera, without turning it, until the bird sits inside the safe part of the picture. Returns the sideways shift in metres. */
  keep(h) {
    const c = this.cam, e = (c.updateMatrixWorld(), c.matrixWorld.elements), x = h.x - c.position.x, y = h.y + 0.22 - c.position.y, z = -c.position.z, dot = (i) => x * e[i] + y * e[i + 1] + z * e[i + 2], far = -dot(8) * HALF, u = dot(0) / (far * c.aspect), v = dot(4) / far, room = Math.min(0.72, 1 - 0.5 / (far * c.aspect));
    const du = (u - soft(u, room * 0.72, room)) * far * c.aspect, dv = (v - soft(v, 0.5, 0.7)) * far; c.position.x += e[0] * du + e[4] * dv; c.position.y += e[1] * du + e[5] * dv; c.position.z += e[2] * du + e[6] * dv; c.updateMatrixWorld(); return e[0] * du;
  }

  step(dt, once) {
    shared.uCalm.value = this.calm ? 1 : 0; this.pipe.grade.shutter = this.calm ? 0 : 0.55;
    const { pipe, T, L } = this, h = this.hero; shared.uTime.value += dt; pipe.grade.fade = this.fade; const w = shared.uWind.value; w.x = L.wind?.x ?? 0.7; w.y = L.wind?.y ?? 0.2; w.z = (L.wind?.z ?? 0.5) * (1 + 0.35 * Math.sin(this.time * 0.7)); if (L.canyon) shared.uCanyon.value.set(...L.canyon); if (L.water) shared.uWater.value.set(L.water.y, L.water.chop, L.water.scale, L.water.gust ?? 0);
    const near = [...L.lights].filter((l) => l.k > 0.01).sort((a, b) => Math.abs(a.x - T.x) + Math.abs(a.z) * 0.3 - Math.abs(b.x - T.x) - Math.abs(b.z) * 0.3).slice(0, MAX_LIGHTS); shared.uLn.value = near.length; near.forEach((l, i) => { const k = l.k * (l.flick ? 0.86 + 0.14 * Math.sin(this.time * 13 + l.x) * Math.sin(this.time * 7.3) : 1); shared.uLp.value[i].set(l.x, l.y, l.z, 1 / (l.r * l.r)); shared.uLc.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k, 0); });
    const cd = this.cam.position; h.a.b.setDetail(1); for (const o of this.chase.b) o.a.b.setDetail(cd.distanceTo(o.a.pos) * 0.5); for (const o of this.flock.b) if (o.bird.visible) o.bird.setDetail(cd.distanceTo(o.a.pos) * 0.55); if (h.air && h.thin > 0.45 && Math.random() < dt * 26 * h.thin) this.fx.emit({ t: 0, x: h.x + 1.5 + Math.random() * 4.5, y: L.cap + 0.55 + Math.random() * 0.9, z: Math.random() * 3 - 1.8, vx: -5 - Math.random() * 3, s: 0.35 + Math.random() * 0.5, grow: 0.5, life: 0.9 + Math.random() * 0.5, c: [0.8, 0.82, 0.86], a: 0.1 * h.thin, wind: 1, in: 0.25 }); this.seeds.update(L.feeds, T.x, dt); this.fx.update(dt, this.cam, T, L.smoke, this.time);
    this.sunC.set(T.x, T.y - 0.6, -0.5); pipe.fitSun(pipe.near, shared.uSunDir.value, this.sunC, 13.5, 9, 95, 16); pipe.drawShadow(pipe.near, this.near); this.floorM?.makeTranslation(Math.round(T.x / 48) * 48, 0, 0); if (Math.abs(T.x - this.farX) > 14 || once || (this.stream.dirty && this.time - (this.farT ?? 0) > 0.6)) { this.farX = T.x; this.farT = this.time; this.stream.dirty = false; pipe.fitSun(pipe.far, shared.uSunDir.value, this.sunC.set(T.x, L.midY ?? 16, -45), 115, 42, 170, 130); pipe.drawShadow(pipe.far, this.far); }
    pipe.render(this.scene, this.cam, this.fx.scene, dt);
  }

  /** Holds frame rate by trading resolution, never effects. */
  adapt(dt) { const F = this.frames; F.push(dt); if (F.length < 50) return; const m = [...F].sort((a, b) => a - b)[25]; F.length = 0; const p = this.pipe; if (this.full) { if (p.scale === 1) return; p.scale = 1; } else if (m > 0.0225 && p.scale > 0.66) p.scale = Math.max(0.66, p.scale * 0.9); else if (m < 0.0128 && p.scale < 1) p.scale = Math.min(1, p.scale * 1.06); else return; p.setSize(...p.css); }
}
