import { Actor, damp, ss } from '../birds/actor.js';
import { dine } from './table.js';

const S = 1.5, rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/** The flock you chase. It flushes from the loft, leapfrogs ahead from perch to perch, waits when you fall behind, and shows the way through every obstacle. */
export class Chase {
  constructor(birds, level, say) {
    this.L = level; this.say = say; this.w = null; this.t = 0; this.v = 6.5; this.near = 0; this.rise = 0; this.lag = 0; this.fresh = 0; this.called = null; this.from = 0;
    this.b = birds.map((bird, i) => { const a = new Actor(bird, S * rnd(0.93, 1.05)); a.calm = 0.5; return { a, bird, i, st: 'sit', spot: { x: 0, y: 0, z: 0 }, delay: 0, via: 0, seed: rnd(0, 99) }; });
  }

  spots(w) {
    if (w.spots) return w.spots; const n = this.b.length, s = [];
    for (let i = 0; i < n; i++) { const k = (i * 0.618 + 0.21) % 1; s.push(w.axis === 'z' ? { x: w.x, y: w.y, z: 0.75 - i * 0.62 } : w.axis === 'x' ? { x: w.x + (i - n / 2 + 0.5) * 0.42, y: w.y, z: 0 } : { x: w.x + (k - 0.5) * 3, y: w.y, z: ((i * 0.37) % 1) * 1.7 - 1.05 }); }
    return s;
  }

  /** Sit the whole flock on the loft. */
  seat(w) { this.w = w; const s = this.spots(w); for (const o of this.b) { const p = s[o.i % s.length]; o.spot = p; o.st = 'sit'; const A = o.a; A.pos.set(p.x, p.y, p.z ?? 0); A.vel.set(0, 0, 0); A.air = A.flapping = A.flare = A.fold = 0; A.face = p.face ?? (Math.random() < 0.75 ? 1 : -1); A.yawBias = p.yaw ?? rnd(-0.6, 0.6); A.yaw = A.face * 1.5 + A.yawBias; A.perch = p.grip ?? w.grip ?? 1; } }

  go(w, burst) { this.w = w; if (burst) this.fresh = 2.6; const s = this.spots(w), from = this.b.map((o) => o.a.pos.x), order = [...this.b].sort((p, q) => from[q.i] - from[p.i]); order.forEach((o, k) => { o.spot = s[o.i % s.length]; if (o.guest) return; o.via = 0; if (o.st === 'sit') { o.st = 'up'; o.delay = burst ? 0.06 + k * 0.085 + rnd(0, 0.12) : k * 0.04 + rnd(0, 0.14); o.burst = burst; } }); }

  /** The next perch worth flying to: a good hop ahead, but not beyond what the player can see. */
  next(w, hero, skip = 0, room = 9) { const R = this.L.route, hop = Math.min(3.4, room * 0.62); let j = R.indexOf(w) + 1; while (j < R.length - 1 && !R[j].until && !R[j].home && !R[j - 1]?.home && R[j].x < hero.x + skip + hop + (hero.air ? Math.max(0, hero.vx) * 0.6 * Math.min(1, room / 8) : 0)) j++; return R[j]; }

  update(dt, hero, view) {
    // flew past the loft: they set off after you
    const L = this.L; this.t += dt; let w = this.w; if (!w) return; if (w.home && !w.leave && hero.x > w.x + 8) w.leave = true; const F = this.b.filter((o) => !o.guest), lead = F.reduce((s, o) => s + o.a.pos.x, 0) / F.length - hero.x;
    if (!w.home || w.leave) { const rush = hero.air ? Math.max(0, hero.vx) : 0, room = Math.max(2.4, view.x + view.half - hero.x), near = Math.min(w.near ?? 4.4, 4.6, room * 0.66) + rush * 0.3 * Math.min(1, room / 7), wy = w.at ? w.at(0).y : w.y, close = w === this.called ? hero.x > this.from + 1.1 : hero.x > w.x - near && (Math.abs(hero.y - wy) < 7.5 || hero.x > w.x + 6); if (close && (!w.until || w.until())) { const n = this.next(w, hero, w.leave ? 10.5 : 0, room); if (n && n !== w) { this.go(n, w.leave); w.leave = false; w = n; } } }
    const ahead = F.map((o) => o.a.pos.x - hero.x).sort((p, q) => p - q); this.near = ahead[1]; this.rise = F.reduce((s, o) => s + o.a.pos.y, 0) / F.length - hero.y;
    // fall far behind and they circle back to the next perch in front of you, then show the way again
    const sight = view.x + view.half - hero.x - 0.35, rests = !hero.air && hero.a.act !== 'idle'; this.lag = ahead[2] > Math.min(8.5, sight) && !w.leave && this.fresh <= 0 ? this.lag + dt : 0; if (this.lag > (rests ? 0.7 : 1.5)) {
      // they settle where the player can see them and stay until he really comes closer
      this.lag = 0; const ok = (q) => q.x < w.x - 1.5 && !q.home && (!q.until || q.until()) && !(this.table && Math.abs(q.x - this.table.x) < 2.4), want = hero.x + Math.max(1.6, sight * 0.7), near = (a, b) => L.route.filter((q) => ok(q) && q.x > hero.x + a && q.x < hero.x + b).reduce((p, q) => (!p || Math.abs(q.x - want) < Math.abs(p.x - want) ? q : p), null);
      const r = near(0.9, Math.max(2.4, sight)) ?? near(-2.6, 0.9) ?? near(0.9, 99); if (r) { this.called = r; this.from = hero.x; this.go(r); w = r; this.say('return'); }
    }
    this.lead = lead; this.v = damp(this.v, Math.max(3.4, Math.min(12.5, 6.6 + (3.6 - this.near) * 1.4)), 4, dt); if (this.fresh > 0) { this.fresh -= dt; this.v = Math.min(this.v, 6.2 + (2.6 - this.fresh) * 2.8); }
    for (const o of this.b) {
      const A = o.a, G = o.guest, p = G ? G.land : w.at ? { ...o.spot, ...w.at(o.i) } : o.spot;
      if (o.st === 'up') { o.delay -= dt; if (o.delay < 0) { o.st = 'fly'; const k = o.burst ? 1 : 0.55; if (o.burst) A.vel.set(rnd(1.2, 4.2), rnd(1.5, 2.7), rnd(-1.6, 1.3)); else A.vel.set(rnd(1.2, 3.6) * k * Math.sign(p.x - A.pos.x || 1), rnd(1.9, 3.1), rnd(-1.6, 1.2) * k); A.act = 'idle'; o.age = 0; this.say('wing', { x: A.pos.x, y: A.pos.y, burst: o.burst }); } }
      if (o.st === 'fly') {
        o.age += dt; let tx = p.x, ty = p.y, tz = p.z ?? 0; const via = (G ? G.via : w.via)?.[o.via]; if (via) { tx = via[0]; ty = via[1]; tz = (via[2] ?? 0) + Math.sin(o.seed) * 0.5; if (Math.hypot(tx - A.pos.x, ty - A.pos.y) < 1.3) o.via++; }
        const dx = tx - A.pos.x, dy = ty - A.pos.y, dz = tz - A.pos.z, d = Math.hypot(dx, dy, dz), last = !via; let ay = ty + (last && d < 1.4 ? 0 : Math.min(2.2, d * 0.13)) + Math.sin(this.t * 1.7 + o.seed) * 0.3 * Math.min(1, d * 0.2); const sg = Math.sign(dx || 1), far = (G ? Math.min(4.6, Math.abs(dx)) : 4.6) * sg, top = L.hurdle(Math.min(A.pos.x, A.pos.x + far), Math.max(A.pos.x, A.pos.x + far), A.pos.y), wash = L.cloths.find((c) => (c.x - A.pos.x) * sg > -0.15 && (c.x - A.pos.x) * sg < 1.5 && A.pos.y < c.y1 + 0.12 && A.pos.y > c.y0 - 0.6); if (d > 1.6 && Math.abs(dx) > 0.7 && !via) ay = Math.max(Math.min(ay, L.ceiling(A.pos.x) - 0.35), top + 0.75);
        const lane = d > 5 ? Math.sin(o.seed * 3 + this.t * 0.35) * 1.5 - 0.7 : tz, ex = dx, ey = ay - A.pos.y, ez = (d > 5 ? lane : tz) - A.pos.z, el = Math.hypot(ex, ey, ez) || 1, sp = (G ? Math.max(8.6, this.v) : this.v) * (0.92 + ((o.i * 0.37) % 1) * 0.16) * (last ? Math.min(1, 0.22 + d / 3.2) : 0.85), k = o.burst && o.age < 1.1 ? 1.1 : o.age < 0.6 ? 2 : 4.2;
        A.vel.x = damp(A.vel.x, (ex / el) * sp, k, dt); A.vel.y = damp(A.vel.y, Math.max(-5, Math.min(5.2, (ey / el) * sp * 1.15)), k, dt); A.vel.z = damp(A.vel.z, (ez / el) * sp * 0.7, 2.4, dt); for (const q of this.b) if (q !== o && q.st === 'fly') { const sx = A.pos.x - q.a.pos.x, sy = A.pos.y - q.a.pos.y, sz = A.pos.z - q.a.pos.z, m = sx * sx + sy * sy + sz * sz; if (m < 0.42 && m > 1e-4) { const f = (0.42 - m) * dt * 22; A.vel.x += sx * f; A.vel.y += sy * f; A.vel.z += sz * f; } }
        if (wash) { A.vel.x = damp(A.vel.x, sg * 0.5 * Math.max(0, (wash.x - A.pos.x) * sg - 0.45), 14, dt); A.vel.y = damp(A.vel.y, 5, 12, dt); } A.pos.addScaledVector(A.vel, dt); if (Math.abs(A.vel.x) > 0.5) A.face = Math.sign(A.vel.x); A.yawBias = damp(A.yawBias ?? 0, Math.atan2(A.vel.x, A.vel.z) - (A.face * Math.PI) / 2, 7, dt); if (Math.abs(A.yawBias) > 1.2) A.yawBias = 0; A.bank = A.vel.x * 0.018 - A.vel.z * 0.14; const fl = last ? ss(1.5, 0.3, d) : 0, glide = A.vel.y < 0.6 && d > 4 && Math.sin(this.t * 1.1 + o.seed) > 0.25; A.air = damp(A.air, 1, 16, dt); A.flare = damp(A.flare, fl, 11, dt); A.flapping = damp(A.flapping, glide ? 0.04 : 1, 9, dt); A.effort = o.age < 0.9 ? 1.3 : A.vel.y > 1.5 ? 1.05 : 0.75; A.lookAt = null; A.slope = 0;
        if (last && (d < 0.16 || (d < 0.5 && A.vel.length() < 0.5))) { o.st = G ? 'eat' : 'sit'; A.vel.set(0, 0, 0); A.squash = 0.6; if (!G) A.yawBias = p.yaw ?? rnd(-0.7, 0.7); A.perch = G ? 0 : p.grip ?? w.grip ?? 1; A.nextAct = rnd(0.6, 3); this.say('perch', { x: p.x, y: p.y }); }
      } else { if (o.st === 'sit') A.pos.set(p.x, p.y, p.z ?? 0); A.air = damp(A.air, 0, 13, dt); A.flapping = damp(A.flapping, 0, 10, dt); A.flare = damp(A.flare, 0, 9, dt); if (o.st === 'eat') dine(o, dt, hero, L); else { A.slope = p.m ?? w.m ?? 0; const d = Math.abs(hero.x - A.pos.x); A.lookAt = d < 16 && Math.sin(this.t * 0.6 + o.seed) > -0.2 ? hero.a.pos : null; if (hero.x < A.pos.x - 2.5 && Math.sin(o.seed) > 0) A.face = -1; } }
      A.update(dt);
    }
  }
}

/** Resident birds. A handful of actors are reused for every roost along the route, always out of sight. */
export class Flock {
  constructor(birds, level, say) { this.L = level; this.say = say; this.b = birds.map((b) => { const a = new Actor(b, S * (0.92 + Math.random() * 0.12)); a.calm = 1; b.visible = false; return { a, bird: b, r: null, state: 'free', t: 0 }; }); this.first = true; }

  update(dt, hero, view) {
    const taken = new Set(this.b.map((o) => o.r)), open = this.L.roosts.filter((r) => !taken.has(r) && !r.gone && (this.first || Math.abs(r.x - view.x) > view.half + 1.2) && r.x > view.x - view.half - 9 && r.x < view.x + view.half + 24).sort((p, q) => Math.abs(p.x - view.x) - Math.abs(q.x - view.x)); this.first = false;
    for (const o of this.b) {
      const A = o.a; if (o.state === 'sit' && (o.r.x < view.x - view.half - 10 || o.r.x > view.x + view.half + 26)) { o.state = 'free'; o.r = null; o.guest = null; A.stride = null; o.bird.visible = false; }
      if (o.state === 'free') { const r = open.shift(); if (!r) continue; o.r = r; o.state = 'sit'; A.pos.set(r.x, r.y, r.z ?? 0); A.vel.set(0, 0, 0); A.face = r.face ?? (Math.random() < 0.5 ? 1 : -1); A.yawBias = r.yaw ?? (Math.random() - 0.5) * 1.1; A.yaw = A.face * 1.5 + A.yawBias; A.air = A.flapping = A.flare = 0; A.fold = 0; A.perch = r.grip ?? 1; A.slope = r.m ?? 0; A.sleepy = r.sleep ? 1 : Math.random() < 0.18 ? 0.8 : 0; A.act = 'idle'; o.bird.visible = true; o.t = 0; }
      if (o.state === 'sit') { const dx = hero.x - A.pos.x, dy = hero.y - A.pos.y, d = Math.hypot(dx, dy, (A.pos.z ?? 0) * 0.8), fast = hero.air ? Math.hypot(hero.vx, hero.vy) : 0, food = o.r.eat?.left > 0; A.lookAt = d < 3 ? hero.a.pos : null; if (o.guest) dine(o, dt, hero, this.L); else if (food && A.act === 'idle' && Math.random() < dt * 1.3) A.play('peck', 0.5); if (d < 2.4) A.sleepy = damp(A.sleepy, 0, 4, dt); if (!o.r.tame && ((d < 1.05 && fast > (food ? 5.4 : 2.6)) || o.r.scare)) { o.state = 'go'; o.guest = null; A.stride = null; A.busy = false; o.t = 0; o.r.gone = !!o.r.once; o.r.scare = false; const s = Math.sign(-dx || 1); o.v = [s * (1.6 + Math.random() * 2.4), 3.1 + Math.random() * 1.6, -1.6 - Math.random() * 2.6]; A.face = s; A.lookAt = null; this.say('flush', { x: A.pos.x, y: A.pos.y }); } }
      else if (o.state === 'go') { o.t += dt; const v = o.v; v[0] += Math.sign(v[0]) * dt * 1.7; v[1] = damp(v[1], 1.7, 0.7, dt); v[2] -= dt * 1.5; A.vel.set(v[0], v[1], v[2]); A.pos.addScaledVector(A.vel, dt); A.yawBias = damp(A.yawBias ?? 0, Math.sign(v[0]) * 0.75, 3, dt); A.air = damp(A.air, 1, 14, dt); A.flapping = damp(A.flapping, o.t > 2.4 ? 0.5 + 0.5 * Math.sin(o.t * 2) : 1, 9, dt); A.effort = o.t < 1 ? 1.35 : 0.8; if (o.t > 6.5) { o.state = 'free'; o.r = null; o.bird.visible = false; continue; } }
      if (o.bird.visible) A.update(dt);
    }
  }
}
