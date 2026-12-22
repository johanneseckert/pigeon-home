import { clamp, ss } from '../birds/actor.js';

/** Everything the bird can touch, ride, feel or trigger. Coordinates are in the flight plane (x along, y up). */
export class Level {
  constructor() {
    this.solids = []; this.perches = []; this.slopes = []; this.airs = []; this.keys = []; this.route = []; this.feeds = []; this.roosts = []; this.lights = []; this.smoke = []; this.things = []; this.homes = []; this.lids = []; this.base = () => 0; this.cloths = []; this.start = { x: 0, y: 0 }; this.own = null;
  }

  /** Everything is tagged with the block that made it, so old blocks can be dropped as the city scrolls by. */
  tag(list, o) { o.own = this.own; list.push(o); return o; }
  drop(own) { for (const k of ['solids', 'perches', 'slopes', 'airs', 'keys', 'route', 'feeds', 'roosts', 'lights', 'smoke', 'things', 'homes', 'cloths', 'lids']) this[k] = this[k].filter((o) => o.own !== own); }

  box(x0, y0, x1, y1, o) { return this.tag(this.solids, { x0, y0, x1, y1, on: true, vx: 0, vy: 0, ...o }); }
  /** Thin landing place: wires, ledges, boards. Passed through unless the bird wants to land. */
  perch(x0, x1, y, o) { return this.tag(this.perches, { x0, x1, y, on: true, vx: 0, vy: 0, grip: 1, load: 0, ...o }); }
  slope(x0, y0, x1, y1) { return this.tag(this.slopes, { x0, y0, x1, y1, m: (y1 - y0) / (x1 - x0) }); }
  /** Moving air. lift m/s up, push m/s sideways; pulse(t) 0..1 optional. */
  air(x0, y0, x1, y1, o) { return this.tag(this.airs, { x0, y0, x1, y1, lift: 0, push: 0, on: true, k: 1, ...o }); }
  cam(x, o) { this.tag(this.keys, { x, ...o }); this.keys.sort((a, b) => a.x - b.x); }
  way(x, y, o) { const w = this.tag(this.route, { x, y, ...o }); this.route.sort((a, b) => a.x - b.x); return w; }
  /** Seeds to eat. The stream decides whether they lie in a dish or loose, and drops those that cannot be reached. */
  feed(x, y, o) { return this.tag(this.feeds, { x, y, z: 0.05, left: 0, full: 0, ...o }); }
  roost(x, y, z, o) { return this.tag(this.roosts, { x, y, z, ...o }); }
  light(x, y, z, c, r = 6, o) { return this.tag(this.lights, { x, y, z, c, r, k: 1, ...o }); }
  add(t) { return this.tag(this.things, t); }
  puff(o) { return this.tag(this.smoke, o); }
  say() {}

  /** Highest surface under x between y0 (low) and y1 (high). */
  ground(x, y0, y1, thin = true) {
    let best = null, by = y0;
    for (const s of this.solids) if (s.on && x > s.x0 && x < s.x1 && s.y1 <= y1 && s.y1 > by) { by = s.y1; best = { y: by, m: 0, ref: s, grip: 0 }; }
    for (const s of this.slopes) if (x > s.x0 && x < s.x1) { const y = s.y0 + (x - s.x0) * s.m; if (y <= y1 && y > by) { by = y; best = { y, m: s.m, ref: s, grip: 0 }; } }
    if (thin) for (const p of this.perches) if (p.on && x > p.x0 && x < p.x1 && p.y <= y1 && p.y > by) { by = p.y; best = { y: by, m: 0, ref: p, grip: p.grip }; }
    return best;
  }

  /** Top of the next low obstacle between a and b, seen from height y. */
  hurdle(a, b, y) { let t = -1e9; for (const s of this.solids) if (s.on && !s.wall && s.x1 > a && s.x0 < b && s.y1 < y + 4.8 && s.y1 > t) t = s.y1; for (const c of this.cloths) if (c.x > a && c.x < b + 0.6 && c.y0 < y + 3) t = Math.max(t, c.y1); for (const s of this.slopes) if (s.x1 > a && s.x0 < b) t = Math.max(t, Math.min(y + 3, Math.max(s.y0, s.y1))); return t; }

  /** Push a round body out of solids; returns the contact normal. */
  collide(q, r) {
    let hit = null;
    for (const s of this.solids) {
      if (!s.on || q.x < s.x0 - r || q.x > s.x1 + r || q.y < s.y0 - r || q.y > s.y1 + r) continue;
      const cx = clamp(q.x, s.x0, s.x1), cy = clamp(q.y, s.y0, s.y1); let dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy);
      if (d > r) continue;
      if (d < 1e-5) { const l = q.x - s.x0, R = s.x1 - q.x, b = q.y - s.y0, t = s.y1 - q.y, k = Math.min(l, R, b, t); dx = k === l ? -1 : k === R ? 1 : 0; dy = k === t ? 1 : k === b ? -1 : 0; if (dx) dy = 0; q.x += dx * (k + r); q.y += dy * (k + r); hit = { nx: dx, ny: dy, ref: s }; continue; }
      dx /= d; dy /= d; q.x += dx * (r - d); q.y += dy * (r - d); hit = { nx: dx, ny: dy, ref: s };
    }
    for (const s of this.slopes) if (q.x > s.x0 && q.x < s.x1) { const y = s.y0 + (q.x - s.x0) * s.m, c = 1 / Math.hypot(1, s.m), d = (q.y - y) * c; if (d < r && d > -1.1) { q.x += -s.m * c * (r - d); q.y += c * (r - d); hit = { nx: -s.m * c, ny: c, ref: s }; } }
    return hit;
  }

  flow(x, y, t) {
    let lift = 0, push = 0;
    for (const a of this.airs) if (a.on && x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1) { const e = 0.7, k = a.k * (a.pulse ? a.pulse(t) : 1) * ss(0, e, x - a.x0) * ss(0, e, a.x1 - x) * ss(0, a.soft ?? 1.6, a.y1 - y); lift += a.lift * k; push += a.push * k; }
    return { lift, push };
  }

  /** Wind over the top of a place you are meant to go through: end up there and it carries you back to the front. */
  topwind(x0, x1, y) { return this.air(x0 - 1.5, y, x1 + 0.8, y + 40, { push: -17, lift: -1.5, soft: 0.1 }); }

  /** Fixed lid for places you go through, not over. y is a height or a function of x. */
  lid(x0, x1, y) { return this.tag(this.lids, { x0, x1, y }); }

  /**
   * How high it is worth flying at x. Follows the roofs, rises like a tent over each thing in the way (just enough to
   * clear it, at a slope a pigeon can climb), and dips again behind it. Solids marked `wall` never lift it.
   */
  auto(x) {
    const b = Math.max(this.base(x - 1.5), this.base(x + 1.5)); let y = b + 2.3;
    const tent = (x0, x1, top) => { if (top > b + 7) return; const d = Math.max(0, x0 - x, x - x1); if (d < 10) y = Math.max(y, top + 1.15 - 0.58 * d); };
    for (const s of this.solids) if (s.on && !s.wall && s.y1 > b + 0.2) tent(s.x0, s.x1, s.y1);
    for (const c of this.cloths) tent(c.x, c.x, c.y1);
    for (const p of this.perches) if (p.on && p.y > b + 0.8) tent(p.x0, p.x1, p.y - 0.3);
    return y;
  }
  ceiling(x) {
    const z = this.lids.find((q) => x > q.x0 && x < q.x1); if (!z) return this.auto(x);
    let y = typeof z.y === 'function' ? z.y(x) : z.y;
    // a lid may never sit below something you have to get over
    for (const s of this.solids) if (s.on && !s.wall && x > s.x0 - 1.1 && x < s.x1 + 1.1 && s.y1 < y + 3) y = Math.max(y, s.y1 + 0.85);
    return y;
  }

  shot(x) {
    const K = this.keys; if (!K.length) return { d: 7, yaw: -8, pitch: -6, ox: 0.6, oy: 0.4 };
    let i = 0; while (i < K.length - 1 && K[i + 1].x < x) i++;
    const a = K[i], b = K[Math.min(K.length - 1, i + 1)], u = b === a ? 0 : ss(0, 1, (x - a.x) / (b.x - a.x)), g = (k, d) => { const p = a[k] ?? d, q = b[k] ?? d; return p + (q - p) * u; };
    return { d: g('d', 7), yaw: g('yaw', -8), pitch: g('pitch', -6), ox: g('ox', 0.6), oy: g('oy', 0.4), fov: g('fov', 34) };
  }
}
