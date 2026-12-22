import { Kit, freeMesh } from '../world/kit.js';
import { rng } from '../birds/plumage.js';
import { block } from '../world/backdrop.js';
import { Mover } from '../world/mover.js';
import { BITES, HANDFUL, plate } from '../world/seeds.js';

const AHEAD = 78, BEHIND = 62;

/** An endless city. Legs run from loft to loft, stacked from shuffled building modules; streets of background blocks stream at their own depth. */
export class Stream {
  constructor(W, L, C, seed = 1, only = null) {
    this.only = only;
    this.W = W; this.L = L; this.C = C; this.R = rng(seed); this.plan = []; this.jobs = []; this.legs = 0; this.recent = []; this.far = 0;
    this.x = -C.left; this.y = C.base; this.push(C.filler, C.left, -1); this.push('coop', undefined, 0);
    L.base = (x) => { const m = this.module(x) ?? this.plan[0]; return m.level ? m.level(x) : m.y; };
    this.rows = C.rows.map((r) => ({ ...r, cells: [], hi: null })); this.marks = C.landmarks?.map((l, i) => ({ ...l, m: new Mover(W, l.make, 60 + i) })) ?? [];
  }

  push(name, w, leg) {
    const def = this.C.modules[name], R = this.R; if (!def) throw new Error(`No module "${name}"`);
    const width = w ?? def.w[0] + R() * (def.w[1] - def.w[0]), y = def.y ? def.y(this.y, R) : Math.max(this.C.low, Math.min(this.C.high, this.y + (R() - 0.5) * 2 * this.C.step));
    const m = { name, def, x0: this.x, x1: this.x + width, w: width, y, leg, seed: Math.floor(R() * 1e9), state: 'plan', meshes: [], prev: this.y, after: this.plan[this.plan.length - 1]?.name }; this.plan.push(m); this.x += width; this.y = def.exit ? def.exit(y, m) : y; return m;
  }

  /** Shuffle modules so neighbours differ and every leg carries one or two things to figure out. */
  leg() {
    const C = this.C, R = this.R, n = ++this.legs, deck = C.easy.filter((k) => !this.recent.includes(k)), puzzle = C.puzzles.filter((k) => !this.recent.includes(k)), take = (d) => d.splice(Math.floor(R() * d.length), 1)[0];
    const P = [take(puzzle)]; if (n > 1) P.push(take(puzzle)); const E = Array.from({ length: P.length + 2 + (R() < 0.5 ? 1 : 0) }, () => take(deck) ?? C.easy[Math.floor(R() * C.easy.length)]); if (C.street && !E.includes(C.street)) E[Math.floor(R() * E.length)] = C.street; const seq = []; E.forEach((e, i) => { seq.push(i && C.modules[P[i - 1]]?.tall ? C.filler : e); if (P[i]) seq.push(P[i]); }); this.recent = P;
    if (this.only) seq.splice(0, seq.length, ...this.only);
    for (const s of seq) this.push(s, undefined, n); this.push('coop', undefined, n);
  }

  *make(m) { const k = new Kit(this.W.lib, { seed: m.seed, chunk: 400 }); m.R = k.R; const r = m.def.make(k, this.L, this.W, m); if (r?.next) yield* r; this.trail(m); this.table(k, m); yield; yield* k.steps(this.W); m.state = 'live'; this.dirty = true; }

  /** Resting places every few metres on ordinary stretches, on whatever is there, so the flock stays just ahead of you. */
  trail(m) {
    const L = this.L, R = m.R, mine = L.route.filter((w) => w.own === m).map((w) => w.x), lids = L.lids.filter((z) => z.own === m), flat = !m.casa;
    for (let x = m.x0 + 2.6; x < m.x1 - 1.6; x += 2.5 + R() * 0.9) {
      if (mine.some((q) => Math.abs(q - x) < 1.9) || lids.some((z) => x > z.x0 - 0.8 && x < z.x1 + 0.8)) continue; const b = L.base(x), at = (q) => L.ground(q, b - 1.4, b + 4.6), g = at(x); if (!g || g.ref.wall) continue;
      const spots = []; for (let i = 0; i < 6; i++) { const q = x + (i - 2.5) * 0.44 + (R() - 0.5) * 0.16, h = at(q) ?? g, up = h.y > b + 0.35 || h.grip > 0; spots.push({ x: q, y: h.y, z: flat && !h.grip ? (i % 2 ? 1 : -1) * (up ? 0.16 : 0.2 + R() * 0.4) : 0, grip: h.grip, m: h.m }); }
      L.way(x, g.y, { near: 4.4, spots });
    }
  }

  /** Seeds on every block that has a safe spot for them: a dish where it is level, a strewn handful on ridges and slopes. */
  table(k, m) {
    const L = this.L, R = m.R, city = this.W.city, mine = L.feeds.filter((f) => f.own === m), shut = (x, y) => L.solids.some((s) => s.on && x + 0.45 > s.x0 && x - 0.45 < s.x1 && y + 0.5 > s.y0 && y + 0.06 < s.y1);
    const spot = (x, y) => { const g = L.ground(x, y - 0.4, y + 0.35); if (!g || g.grip || g.ref.vx || g.ref.vy || g.ref.unsafe || g.ref.wall || shut(x, g.y)) return null; const ridge = m.casa && Math.abs(g.y - m.y - 0.13) < 0.06; if (!g.m && !ridge) for (const d of [-0.42, -0.2, 0.2, 0.42]) { const q = L.ground(x + d, g.y - 0.1, g.y + 0.1); if (!q || Math.abs(q.y - g.y) > 0.02) return null; } return { y: g.y, thin: ridge, loose: ridge || !!g.m }; };
    const lay = (f, p) => { const n = f.loose || p.loose ? HANDFUL : BITES; Object.assign(f, p, { left: n, full: n, loose: f.loose || p.loose }); if (f.loose) f.lie = (x) => L.ground(x, f.y - 0.5, f.y + 0.5)?.y ?? f.y; else plate(city, k, f); if (!f.home && R() < 0.55) for (const s of R() < 0.4 ? [-1, 1] : [R() < 0.5 ? -1 : 1]) L.roost(f.x + s * (0.46 + R() * 0.3), f.y, f.loose ? 0 : -0.12 - R() * 0.3, { grip: 0, face: -s, yaw: (R() - 0.5) * 0.5, eat: f, m: 0 }); };
    let last = -1e9; for (const f of mine.sort((a, b) => a.x - b.x)) { const p = f.home ? { y: f.y, loose: true } : f.x - last > 6 ? spot(f.x, f.y) : null; if (p) { lay(f, p); last = f.x; } else L.feeds.splice(L.feeds.indexOf(f), 1); }
    if (L.feeds.some((f) => f.own === m && !f.home)) return; const mid = m.x0 + m.w * (0.35 + R() * 0.35), ways = L.route.filter((w) => w.own === m && !w.until && !w.home && !w.at && w.x > m.x0 + 1.6 && w.x < m.x1 - 1.6).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    for (const w of ways) for (const d of [0.9, -0.9, 1.7, 0]) { const p = spot(w.x + d, w.y); if (p) { lay(L.feed(w.x + d, p.y), p); return; } }
  }

  *cell(row, c) {
    const k = new Kit(this.W.lib, { seed: c.seed, chunk: 4000 }); k.group = row.group; const gaps = this.plan.flatMap((m) => (m.def.gaps ? m.def.gaps(m) : m.def.gap ? [m.def.gap(m)] : [])).filter((g) => row.z > (g[2] ?? -1e9) && row.z <= (g[3] ?? 1e9)); let x = c.x0;
    while (x < c.x1) { const g = gaps.find(([a, b]) => x > a - 3.5 && x < b); if (g) { x = g[1]; continue; } let w = k.rand(...row.w); const edge = gaps.find(([a]) => a > x && x + w > a - row.w[0] * 0.55); if (edge) w = edge[0] - x; const gap = k.R() < (row.gap ?? 0.1) ? k.rand(3, 9) : 0, o = this.C.style(k, row, x + w / 2); if (o) block(k, { x0: x, x1: x + w, z1: row.z + k.rand(-0.8, 0.8), z0: row.z - k.rand(...row.d), detail: row.detail ?? 1, ...o }); x += w + gap; yield; }
    row.edge = x; yield* k.steps(this.W); this.dirty = true;
  }

  job(own, it) { this.jobs.push({ own, it }); }

  update(cx, budget = 2.4) {
    const reach = (r) => 55 + Math.abs(r.z) * 1.25; while (this.x < cx + 640) this.leg();
    for (const m of this.plan) if (m.state === 'plan' && m.x0 < cx + AHEAD && m.x1 > cx - BEHIND) { m.state = 'build'; this.jobs.unshift({ own: m, it: this.make(m) }); }
    for (const r of this.rows) { const W = Math.max(46, Math.abs(r.z) * 0.6); r.hi ??= cx - reach(r); while (r.hi < cx + reach(r)) { const c = { x0: r.hi, x1: r.hi + W, meshes: [], seed: Math.floor(this.R() * 1e9), row: true }; r.cells.push(c); r.hi += W; this.job(c, this.cell(r, c)); } while (r.cells[0] && r.cells[0].x1 < cx - reach(r) - 10) this.drop(r.cells.shift()); }
    const t0 = performance.now(); while (this.jobs.length && performance.now() - t0 < budget) { const j = this.jobs[0]; this.L.own = j.own; this.W.sink = j.own.meshes; if (j.it.next().done) this.jobs.shift(); } this.L.own = null; this.W.sink = null;
    while (this.plan.length && this.plan[0].x1 < cx - BEHIND && this.plan[0].state === 'live') { const m = this.plan.shift(); this.L.drop(m); this.drop(m); }
    for (const l of this.marks) { const s = l.span ?? 900, q = (((l.x - cx * (l.drift ?? 0.07)) % s) + s * 1.5) % s - s / 2; l.m.set(cx + q, l.y ?? 0, l.z, 0, l.spin ? (l.turn ?? 0) + Math.sin((this.L.time ?? 0) * l.spin) * 1.3 : 0); }
  }

  drop(o) { for (const m of o.meshes) freeMesh(m); o.meshes.length = 0; }
  module(x) { return this.plan.find((m) => x >= m.x0 && x < m.x1); }
  dispose() { for (const m of this.plan) this.drop(m); for (const r of this.rows) for (const c of r.cells) this.drop(c); for (const l of this.marks) for (const m of l.m.meshes) freeMesh(m); this.jobs.length = 0; }
}
