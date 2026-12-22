import { clamp, damp, wrap } from '../birds/actor.js';

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), SIDE = Math.PI / 2 - 0.06, RIM = 0.32;

/** Nothing solid and no washing on the straight line between two points. */
function open(L, x0, y0, x1, y1) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2)), lo = Math.min(y0, y1) - 0.2, hi = Math.max(y0, y1) + 0.2;
  if (L.cloths.some((c) => (c.x - x0) * (c.x - x1) < 0 && c.y1 > lo && c.y0 < hi)) return false;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (L.solids.some((s) => s.on && x > s.x0 - 0.15 && x < s.x1 + 0.15 && y > s.y0 - 0.1 && y < s.y1 + 0.1)) return false;
    if (L.slopes.some((s) => { const over = y - s.y0 - (x - s.x0) * s.m; return x > s.x0 && x < s.x1 && over < 0.08 && over > -1.2; })) return false;
  }
  return true;
}

/** The ground at x if a bird can stand there, level with the dish. */
function room(L, f, x) {
  const e = f.loose ? 0.6 : 0.03, g = L.ground(x, f.y - e, f.y + e);
  return g && !L.solids.some((s) => s.on && x > s.x0 - 0.1 && x < s.x1 + 0.1 && g.y + 0.3 > s.y0 && g.y + 0.05 < s.y1) ? g : null;
}

const mid = (f) => (f.thin ? 0 : f.z), nearest = (S, p) => S.reduce((a, q) => (!a || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? q : a), null);

/** Places beside the player: across the dish and behind it, never in front, where a guest would hide him. */
function seats(L, f, side) {
  const at = f.thin ? [[-0.46, 0]] : f.loose ? [[-0.44, -0.12], [0.06, -0.34]] : [145, 85].map((a) => { const q = ((a + rnd(-7, 7)) * Math.PI) / 180; return [RIM * Math.cos(q), -RIM * Math.sin(q)]; });
  return at.map(([x, z]) => ({ x: f.x + side * x, z: mid(f) + z })).filter((q) => room(L, f, q.x));
}

/** One bird at the dish: waddles to its place, turns to the food and picks in short bursts with a look around in between. */
export function dine(o, dt, hero, L) {
  const A = o.a, g = o.guest, f = g.f, dx = g.x - A.pos.x, dz = g.z - A.pos.z, d = Math.hypot(dx, dz), walk = A.act !== 'peck' && d > (g.there ? 0.08 : 0.02), to = walk ? Math.atan2(dx, dz) : Math.atan2(f.x - A.pos.x, mid(f) - A.pos.z);
  if (A.air > 0.3) return; g.yaw = (g.yaw ?? A.yaw) + clamp(wrap(to - (g.yaw ?? A.yaw)), -6 * dt, 6 * dt); const off = wrap(to - g.yaw), v = walk ? Math.min(0.72, 0.14 + d * 3) * Math.max(0, Math.cos(off)) : 0;
  g.there = !walk; A.busy = true; A.perch = 0; A.lookAt = null; if (Math.abs(Math.sin(g.yaw)) > 0.2) A.face = Math.sign(Math.sin(g.yaw)); A.yawBias = wrap(g.yaw - A.face * SIDE); A.stride = Math.max(v, Math.min(0.24, Math.abs(off) * 0.3));
  if (walk) { const s = Math.min(1, (v * dt) / d); A.pos.x += dx * s; A.pos.z += dz * s; }
  // around the dish, not across it, and out of the way when the player comes down on their spot
  const low = !hero.air || hero.y - A.pos.y < 0.9; for (const [x, z, r] of [[f.x, mid(f), f.loose ? 0 : 0.28], [hero.x + (hero.air ? hero.vx * 0.15 : 0), 0, low ? 0.29 : 0]]) {
    const ex = A.pos.x - x || 0.01, ez = f.thin ? 0 : A.pos.z - z || -0.01, e = Math.hypot(ex, ez); if (e >= r) continue;
    const s = Math.min(r - e, dt * 1.2) / e; A.pos.x += ex * s; A.pos.z += ez * s; A.stride = Math.max(A.stride, Math.min(0.5, (r - e) * 6));
  }
  const G = room(L, f, A.pos.x); A.pos.y = damp(A.pos.y, G?.y ?? f.y, 20, dt); A.slope = G?.m ?? 0; if (walk || A.act !== 'idle' || Math.abs(off) > 0.3) return;
  g.wait -= dt; if (g.wait > 0 || (f.left <= 0 && g.crumbs <= 0)) { if (g.peep) A.lookAt = hero.a.pos; return; }
  A.play('peck', rnd(0.4, 0.52)); if (--g.run > 0) g.wait = rnd(0, 0.1); else { g.run = 2 + Math.floor(rnd(0, 3)); g.wait = rnd(0.35, 0.95); g.peep = Math.random() < 0.6; }
}

/**
 * Company at the dish. When the player comes down to eat, a friend or two join in and pick along for as long as there is food.
 * They live on the grains that jump: what the dish holds (`left`) belongs to the player and is never touched here.
 */
export class Company {
  constructor(level, chase, flock) { this.L = level; this.chase = chase; this.flock = flock; this.t = 0; }

  get guests() { return [...this.chase.b, ...this.flock.b].filter((o) => o.guest); }

  /** Asks around until somebody comes. Birds already standing at the dish step up first; the rest of the party flies in from the flock. */
  call(f, hero) {
    if (f.home || !(f.left > 0) || this.t < (f.again ?? 0) || this.guests.some((o) => o.guest.f === f)) return; f.again = this.t + 0.4;
    const L = this.L, side = Math.sign(hero.x + (hero.air ? hero.vx * 0.3 : 0) - f.x) || -hero.a.face; let S = seats(L, f, side), n = Math.random() < 0.55 ? 2 : 1;
    const seat = (o, q, o2) => { S = S.filter((s) => s !== q && Math.abs(s.x - q.x) + Math.abs(s.z - q.z) > 0.25); o.guest = { f, side, x: q.x, z: q.z, t: 0, wait: rnd(0, 0.15), run: 2 + Math.floor(rnd(0, 3)), crumbs: 2 + Math.floor(rnd(0, 4)), there: false, ...o2 }; f.again = this.t + 4; n--; };
    for (const o of this.flock.b) if (o.state === 'sit' && o.r.eat === f && !o.guest) { const p = o.a.pos, q = f.thin ? { x: p.x, z: p.z } : nearest(S, p); if (f.thin && (p.x - f.x) * side > 0) o.r.scare = true; else if (q) seat(o, q); } // a ridge has room for one on each side
    const around = this.chase.b.map((o) => [Math.hypot(o.a.pos.x - f.x, o.a.pos.y - f.y), o]).filter(([d, o]) => !o.guest && d < 13).sort((a, b) => a[0] - b[0]).slice(0, 3).sort(() => Math.random() - 0.5);
    for (const [, o] of around) { if (n < 1 || !S.length) break; const q = nearest(S, o.a.pos), way = this.way(o, f, q); if (!way) continue; seat(o, q, way); if (way.walk) o.st = 'eat'; else { o.via = 0; if (o.st === 'sit') { o.st = 'up'; o.delay = rnd(0.02, 0.2); o.burst = false; } } }
  }

  /** How a bird gets there: on foot if it is close, else straight through the air or over the top of what stands between. */
  way(o, f, q) {
    const L = this.L, p = o.a.pos, out = Math.sign(Math.abs(q.x - f.x) > 0.12 ? q.x - f.x : p.x - f.x) || 1;
    if (o.st === 'sit' && Math.abs(p.x - q.x) < 1.6 && Math.abs(p.y - f.y) < 0.03 && [0.25, 0.5, 0.75].every((k) => room(L, f, p.x + (q.x - p.x) * k))) return { walk: true, land: { x: p.x, y: p.y, z: p.z } };
    let land = null; for (const k of [1, 0.6, 0.25, 0]) { const x = q.x + out * k * rnd(0.2, 0.34), g = room(L, f, x); if (g) { land = { x, y: g.y, z: f.thin ? 0 : q.z - k * rnd(0.06, 0.2) }; break; } } if (!land) return null;
    const y0 = p.y + 0.3, y1 = land.y + 0.3; if (open(L, p.x, y0, land.x, y1)) return { land };
    for (const h of [0.8, 1.7, 2.8]) for (const u of [0.5, 0.15, 0.85]) { const x = land.x + (p.x - land.x) * u, y = Math.max(y0, y1) + h; if (y < L.ceiling(x) + 0.8 && open(L, p.x, y0, x, y) && open(L, x, y, land.x, y1)) return { land, via: [[x, y, land.z]] }; }
    return null;
  }

  update(dt, hero) {
    this.t += dt; this.chase.table = this.guests[0]?.guest.f ?? null; // the rest of the flock keeps its distance: a party, not a crowd
    for (const o of this.guests) {
      const g = o.guest, f = g.f, side = Math.sign(hero.x - f.x); g.t += dt;
      // the player ended up on the other side of the dish: they make room for him
      if (!hero.air && side && side !== g.side && Math.abs(hero.x - f.x) > 0.1) { g.side = side; g.x = 2 * f.x - g.x; if (g.land) g.land.x = 2 * f.x - g.land.x; if (!room(this.L, f, g.x) || (g.land && !room(this.L, f, g.land.x))) { this.leave(o); continue; } }
      const gone = Math.abs(hero.x - f.x) > (hero.air && g.t < 1.5 ? 2.6 : 1.4) || Math.abs(hero.y - f.y) > 2.4 || (hero.air && g.t > 1.5), done = f.left <= 0 && g.crumbs <= 0;
      if (g.bye === undefined && (gone || done || g.t > 24)) g.bye = gone ? rnd(0.05, 0.4) : rnd(0.6, 1.8); if (g.bye !== undefined && (g.bye -= dt) < 0 && o.a.act !== 'peck') this.leave(o);
    }
  }

  /** Back to the others. Residents simply stay where they are. */
  leave(o) {
    const A = o.a; o.guest = null; A.stride = null; A.busy = false; A.lookAt = null; if (o.st === undefined) return;
    o.via = open(this.L, A.pos.x, A.pos.y + 0.3, o.spot.x, o.spot.y + 0.3) ? 99 : 0; if (o.st === 'eat') { o.st = 'up'; o.delay = 0; o.burst = false; }
  }
}
