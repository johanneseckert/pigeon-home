import * as THREE from 'three';
import { BODY_PIVOT, BODY_REST, HEAD_REST, NECK_BASE } from './rig.js';
import { CRUISE, GLIDE_SEAT, LANDING, TAKEOFF, bodyAngle, bodybeat, strokeLean, tailFan, tailPitch, wingbeat } from './stroke.js';
import { NECK_POSE } from './flight.js';

const PI = Math.PI, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v = new THREE.Vector3(), RAD = PI / 180;

/** Procedural pigeon performance: walking with head-bob, flight, landing flare, idling, preening, pecking, cooing. */
export class Actor {
  constructor(bird, scale = 1) {
    this.b = bird; this.s = scale; this.rig = bird.rig; this.rig.pose.scale = scale;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.face = 1; this.yaw = PI / 2; this.air = 1; this.flapping = 1; this.dive = 0; this.flare = 0; this.slope = 0; this.perch = 0; this.effort = 1; this.weary = 0; this.stride = null;
    this.phase = Math.random() * 6; this.walk = 0; this.t = Math.random() * 50; this.t0 = this.t;
    this.headHold = 0; this.act = 'idle'; this.actT = 0; this.nextAct = 1 + Math.random() * 3; this.look = { yaw: 0.2, pitch: 0, roll: 0, x: 0, y: 0 }; this.lookT = 0; this.blinkT = 2; this.calm = 1; this.sleepy = 0; this.events = []; this.lookAt = null; this.bump = 0;
    this.h = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }; this.pitch = 0.4; this.roll = 0; this.fold = 0; this.lift = 0; this.puff = 0.1; this.neck = 0; this.gz = 0;
    this.feet = [1, -1].map((s) => ({ s, x: 0, from: 0, to: 0, k: 1, up: 0 }));
  }

  /** What this bird should do for `secs`: peck, preen, coo, ruffle, bow, idle. */
  play(act, secs) { this.act = act; this.actT = 0; this.actLen = secs ?? { peck: 0.55, preen: 4.5, coo: 2.1, ruffle: 0.9, bow: 2.6, stretch: 2.4 }[act] ?? 1; if (act === 'coo' || act === 'bow') this.events.push('coo'); if (act === 'ruffle') this.events.push('ruffle'); }

  idle(dt) {
    if (this.act !== 'idle') { this.actT += dt; if (this.actT > this.actLen) { this.act = 'idle'; this.nextAct = 1.2 + Math.random() * 4 * this.calm; } }
    this.nextAct -= dt;
    if (this.nextAct < 0 && this.act === 'idle') { const r = Math.random(); if (this.calm > 0.5 && !this.busy) this.play(r < 0.22 ? 'preen' : r < 0.45 ? 'coo' : r < 0.55 ? 'ruffle' : r < 0.62 ? 'bow' : 'idle', undefined); this.nextAct = 2 + Math.random() * 6; }
    this.lookT -= dt; // heads snap, then hold perfectly still
    if (this.lookT < 0) { this.lookT = 0.35 + Math.random() * Math.random() * 3.2; this.look.yaw = (Math.random() - 0.5) * 2.1; this.look.pitch = (Math.random() - 0.45) * 0.4; this.look.roll = (Math.random() - 0.5) * 0.35; this.look.y = Math.random() * 0.018 - 0.008; }
  }

  update(dt) {
    const p = this.rig.pose, S = this.s, H = this.h, ground = 1 - this.air; this.t += dt;
    const want = this.face > 0 ? PI / 2 - 0.06 : -PI / 2 + 0.06; this.yaw += clamp(wrap(want + (this.yawBias ?? 0) - this.yaw), -11 * dt, 11 * dt) * (this.air > 0.5 ? 0.75 : 1) ;
    p.yaw = this.yaw; p.pos.copy(this.pos); p.slopeZ = damp(p.slopeZ ?? 0, ground * this.slope, 12, dt);
    this.idle(dt); this.bump = Math.max(0, this.bump - dt * 2.4);
    const a = this.act, k = this.actT / (this.actLen ?? 1), env = a === 'idle' ? 0 : ss(0, 0.12, k) * ss(1, 0.85, k);

    // --- wings and body in the air, after measured pigeons (see stroke.js)
    const f = this.flapping, wy = this.weary, freq = lerp(5, 7.3, clamp(this.effort - 0.6, 0, 1)) * (1 - 0.17 * wy); if (f > 0.05) this.phase += dt * freq * 2 * PI; const c0 = this.lastC ?? 0, turn = this.phase / (2 * PI), c = Math.floor(turn); if (c !== c0 && this.air > 0.4 && f > 0.25) this.events.push('flap'); this.lastC = c;
    const cyc = turn - c, open = this.air > 0.02 ? 1 : 0; this.fold = damp(this.fold, open, open ? 26 : 9, dt); const gl = (1 - f) * (1 - this.dive); this.aloft = this.air > 0.3 ? (this.aloft ?? 1) + dt : 0;
    const leaving = ss(0.75, 0.15, this.aloft), speed = (this.speed = damp(this.speed ?? 5, Math.hypot(this.vel.x, this.vel.y, this.vel.z) / Math.sqrt(S), 5, dt)), pace = ss(1.7, 3.6, speed) * (1 - 0.8 * leaving) * (1 - this.flare), tilt = strokeLean(pace), W = wingbeat(cyc, lerp(0.86, 1.12, clamp(this.effort - 0.6, 0, 1)) + 0.08 * wy, pace);
    p.wing.forEach((w, i) => {
      const s = i ? -1 : 1, t = this.t; w.open = ss(0, 1, this.fold); w.tilt = lerp(0.56, tilt, f);
      w.flap = lerp(0.15 + gl * 0.03 * Math.sin(t * 3.1 + i), W.flap, f) - s * this.roll * 0.12 + this.flare * 0.12; w.bend = lerp(0.05, W.bend, f); w.fold = lerp(-0.07, W.fold, f); w.twist = lerp(GLIDE_SEAT, W.twist, f); w.hand = lerp(0.02, W.hand, f);
      w.flex = clamp(lerp(0.05, W.flex, f) + this.dive * 0.74, 0, 0.9); w.sweep = -0.08 + this.dive * 0.56 - this.flare * 0.16;
    });
    const path = clamp(Math.atan2(this.vel.y, Math.max(1.2, Math.abs(this.vel.x))) / RAD, -50, 50), beat = bodybeat(cyc, leaving);
    const nose = lerp(lerp(lerp(bodyAngle(pace, path) + 5 * wy, TAKEOFF + path * 0.4, leaving), path * 0.8, this.dive), LANDING, this.flare), bodyFly = (BODY_REST - nose) * RAD + this.bump * 0.3 * Math.sin(this.t * 30);
    const vx = (this.stride ?? this.vel.x * this.face) / S, walkPitch = 0.05 + clamp(Math.abs(vx), 0, 1.4) * 0.09, act = env * (a === 'peck' ? 0.62 : a === 'preen' ? 0.03 : a === 'coo' ? 0.08 : a === 'bow' ? 0.34 + 0.1 * Math.sin(this.t * 9) : a === 'stretch' ? 0.2 : 0);
    this.pitch = damp(this.pitch, lerp(walkPitch + act, bodyFly, ss(0.1, 0.9, this.air)), this.air > 0.5 ? 9 : 14, dt); p.pitch = this.pitch - this.air * f * beat.nose * lerp(5, 1.6, pace) * RAD; p.sleek = ss(0.1, 0.85, this.air) * (1 - 0.45 * this.flare); // braking fills the bird out again
    this.roll = damp(this.roll, clamp((this.bank ?? 0), -0.7, 0.7) + Math.sin(this.t * 1.3) * 0.06 * this.air, 5, dt); p.roll = this.roll * this.air;
    p.tail.fan = damp(p.tail.fan, clamp(this.air * lerp(lerp(tailFan(pace) + Math.min(0.25, Math.abs(this.bank ?? 0) * 0.12), 1, Math.max(this.flare, leaving * 0.5)), 0, this.dive) + (a === 'bow' ? env * 0.5 : 0), 0, 1), 10, dt); p.tail.pitch = damp(p.tail.pitch, this.air * lerp(lerp(tailPitch(pace), -0.505, this.flare), CRUISE.tail, this.dive) + ground * (a === 'peck' ? 0.05 : -0.03), 9, dt); p.tail.yaw = Math.sin(this.t * 2.2) * 0.04 * this.air;
    this.lift = damp(this.lift, this.air * 0.05 + ground * (-0.004 - this.sleepy * 0.016 - 0.007 * wy + (a === 'peck' ? -0.012 * env : 0) + (a === 'preen' ? 0.004 : 0)), 14, dt); p.lift = this.lift - 0.03 * (this.squash ?? 0) + this.air * f * beat.rise * 0.0045; p.shift = this.air * f * beat.surge * 0.006; this.squash = damp(this.squash ?? 0, 0, 9, dt);

    // --- legs: drawn up into the belly feathers in flight, thrown forward to land
    const cP = Math.cos(this.pitch), sP = Math.sin(this.pitch), inBody = (y, z) => [BODY_PIVOT.y + (y - BODY_PIVOT.y) * cP - (z - BODY_PIVOT.z) * sP + this.lift, BODY_PIVOT.z + (z - BODY_PIVOT.z) * cP + (y - BODY_PIVOT.y) * sP], tuck = inBody(0.048, -0.053), back = PI - BODY_REST * RAD + this.pitch + 0.2;
    const moving = ground > 0.5 && Math.abs(vx) > 0.04, st = 0.085; if (moving) { this.walk += (vx * dt) / (st * 2); const w = Math.floor(this.walk * 2); if (w !== this.lastW) this.events.push('step'); this.lastW = w; }
    p.foot.forEach((ft, i) => {
      const F = this.feet[i], q = (((this.walk + (i ? 0.5 : 0)) % 1) + 1) % 1, stance = q < 0.62, u = stance ? q / 0.62 : (q - 0.62) / 0.38, tgt = moving ? (stance ? lerp(st * 0.62, -st * 0.62, u) : lerp(-st * 0.62, st * 0.62, ss(0, 1, u))) : (i ? 0.006 : -0.006);
      F.x = damp(F.x, tgt, moving ? 60 : 10, dt); F.up = damp(F.up, moving && !stance ? Math.sin(u * PI) * 0.026 : 0, 50, dt); const reach = this.flare * ss(0.5, 1, this.air + 0.3), air = ss(0, 0.8, this.air);
      ft.pos.x = (i ? -1 : 1) * 0.0205 * lerp(1, 0.42, air * (1 - reach)); ft.pos.y = lerp(F.up, lerp(tuck[0] - 0.005, 0.004, reach), air); ft.pos.z = lerp(0.0405 + F.x, lerp(tuck[1], 0.075, reach), air); ft.pitch = lerp(moving && !stance ? (1 - u) * 0.7 : 0, lerp(back, -0.5, reach), air); ft.grip = damp(ft.grip, Math.max(this.perch * ground, air * lerp(0.55, 0.1, reach)), 14, dt); ft.yaw = (i ? -1 : 1) * lerp(0.1, 0.32, air * (1 - reach)); ft.world = false;
    });

    // --- head: stays level, holds still in space, then thrusts
    const R = HEAD_REST; let hx = 0, hroll = 0, hy, hz, hyaw, hpitch, kh;
    if (moving) { this.headHold += vx * dt; if (this.headHold > 0.052) this.headHold -= 0.085; hz = 0.012 - this.headHold; hy = -0.004; hpitch = 0.04; kh = 38; hyaw = this.look.yaw * 0.12; } else { this.headHold = 0; hyaw = this.look.yaw * 0.62; hpitch = this.look.pitch + 0.04; hroll = this.look.roll * 0.5; hy = this.look.y - 0.01 - this.sleepy * 0.026; hz = -0.004 - this.sleepy * 0.014; kh = 21; }
    if (this.lookAt && a === 'idle' && ground > 0.5) { v.copy(this.lookAt).sub(this.pos); const w = wrap(Math.atan2(v.x, v.z) - this.yaw); hyaw = clamp(w - Math.sign(w) * 0.5, -1.5, 1.5); hpitch = clamp(-Math.atan2(v.y - 0.2 * S, Math.hypot(v.x, v.z)) * 0.6, -0.5, 0.5); }
    if (a === 'peck') { const d = Math.sin(clamp(k * 1.15, 0, 1) * PI); hy = lerp(hy, -0.137, d * env); hz = lerp(hz, 0.054, d * env); hpitch = lerp(hpitch, 1.12, d * env); hyaw *= 1 - env; kh = 34; p.jaw = d > 0.8 ? 0.3 : 0; if (d > 0.93 && !this.tick) { this.tick = 1; this.events.push('peck'); } if (d < 0.5) this.tick = 0; } else p.jaw = damp(p.jaw, wy > 0.35 ? wy * (0.26 + 0.1 * Math.sin(this.t * 19)) : 0, 12, dt); // too warm: the beak stays open
    if (a === 'preen') { const n = Math.sin(this.t * 17) * 0.004 * ss(0.3, 0.6, Math.sin(this.t * 1.9) * 0.5 + 0.5), s = this.preenSide ?? (this.preenSide = Math.random() < 0.5 ? 1 : -1); hx = 0.035 * s * env; hy = lerp(hy, -0.045 + n, env); hz = lerp(hz, -0.03 + n, env); hyaw = lerp(hyaw, 2.3 * s, env); hpitch = lerp(hpitch, 0.75 + n * 20, env); hroll = 0.2 * s * env; kh = 11; } else this.preenSide = undefined;
    if (a === 'coo') { hy -= 0.02 * env; hz += 0.004 * env; hpitch += 0.24 * env; hyaw *= 0.4; kh = 9; }
    if (a === 'bow') { hy -= (0.05 + 0.02 * Math.sin(this.t * 9)) * env; hz += 0.03 * env; hpitch += 0.5 * env; kh = 9; }
    if (a === 'ruffle') { hroll += Math.sin(this.t * 52) * 0.3 * env; hyaw += Math.sin(this.t * 47) * 0.2 * env; p.twist = Math.sin(this.t * 55) * 0.09 * env; } else p.twist = damp(p.twist, 0, 14, dt);
    // in flight the neck reaches forward from the shoulders and tapers into the head, which tips forward until crown, nape and back make one line; it stays level while the body works
    const fly = ss(0.15, 0.85, this.air), base = inBody(NECK_BASE.y, NECK_BASE.z), rise = lerp(clamp(NECK_POSE.rise + (nose - CRUISE.nose) * RAD * 0.62, -0.7, 0.75), 0.68, this.flare) - 0.1 * wy, reachN = lerp(NECK_POSE.reach, 0.088, this.flare);
    hx = lerp(hx, 0, fly); hy = lerp(hy, base[0] + Math.sin(rise) * reachN - R.y - this.lift * 0.8, fly); hz = lerp(hz, base[1] + Math.cos(rise) * reachN - R.z, fly); hyaw = lerp(hyaw, this.look.yaw * 0.12, fly); hpitch = lerp(hpitch, clamp(lerp(CRUISE.head - (nose - CRUISE.nose) * RAD * 0.35, 0.12, this.flare), -0.1, 0.75), fly); hroll *= 1 - fly; p.head.relax = fly * lerp(CRUISE.relax, 0.2, this.flare);
    H.x = damp(H.x, hx, kh, dt); H.y = damp(H.y, hy, moving ? 30 : kh, dt); H.z = damp(H.z, hz, kh, dt); H.yaw = damp(H.yaw, hyaw, kh, dt); H.pitch = damp(H.pitch, hpitch, kh, dt); H.roll = damp(H.roll, hroll, kh, dt);
    p.head.pos.set(R.x + H.x, R.y + H.y + lerp(p.lift, this.lift, this.air) * 0.8, R.z + H.z); p.head.yaw = H.yaw; p.head.pitch = H.pitch; p.head.roll = H.roll;

    this.puff = damp(this.puff, a === 'ruffle' ? 0.9 * env : a === 'bow' ? 0.4 : this.sleepy * 0.75 + (a === 'preen' ? 0.3 : 0.12) * ground, 7, dt); p.puff = this.puff; this.neck = damp(this.neck, a === 'coo' ? env * (0.72 + 0.28 * Math.sin(this.t * 8.5)) : a === 'bow' ? env : 0, 8, dt); p.neckPuff = this.neck; p.breath = 0.5 + 0.5 * Math.sin(this.t * (this.air > 0.5 ? 9 : 3.4 + 6 * wy));
    this.blinkT -= dt; if (this.blinkT < -0.13) this.blinkT = 1.2 + Math.random() * 4.5; p.blink = Math.max(this.sleepy * 0.75, this.blinkT < 0 ? Math.sin((-this.blinkT / 0.13) * PI) : 0);
    this.b.update();
  }
}
export { damp, ss, wrap, clamp, lerp };
