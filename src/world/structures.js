import { V } from './kit.js';
import { FLAG, lerp } from './parts.js';

const UP = V(0, 1, 0), PI = Math.PI;

/** Board wall: individually cut planks with uneven gaps, nail heads and raised grain. map(u, y, n) positions the wall. */
export function boards(kit, map, w, h, { m = 'plankbrown', tint = [0.5, 0.5, 0.5], bw = 0.13, t = 0.02, vertical = true, gap = 0.006, hole, vary = 0.2, miss = 0 } = {}) {
  const along = (vertical ? map(0, 1, 0) : map(1, 0, 0)).sub(map(0, 0, 0)).normalize();
  const L = vertical ? w : h, n = Math.max(1, Math.round(L / bw)), b = L / n;
  for (let i = 0; i < n; i++) {
    if (kit.R() < miss) continue;
    const a = i * b + gap / 2 + kit.rand(0, 0.003), c = (i + 1) * b - gap / 2 - kit.rand(0, 0.003), o = { m, tint: kit.shade(tint, vary), map, along, bevel: 0.0035, flag: FLAG.flat, du: kit.rand(0, 9), dv: kit.rand(0, 9), dirt: 0.45 }, d = kit.rand(-0.004, 0.004), j = () => kit.rand(-0.012, 0.012);
    const cut = (lo, hi) => { if (hi - lo < 0.02) return; if (vertical) kit.box(a, lo, -t + d, c, hi, d, o); else kit.box(lo, a, -t + d, hi, c, d, o); for (const e of [lo + 0.05, hi - 0.05]) for (const s of [0.28, 0.72]) { const q = lerp(a, c, s), p = vertical ? map(q, e, d + 0.001) : map(e, q, d + 0.001), k = 0.0035, r = map(1, 0, 0).sub(map(0, 0, 0)), u = map(0, 1, 0).sub(map(0, 0, 0)); kit.poly([p.clone().addScaledVector(r, -k).addScaledVector(u, -k), p.clone().addScaledVector(r, k).addScaledVector(u, -k), p.clone().addScaledVector(r, k).addScaledVector(u, k), p.clone().addScaledVector(r, -k).addScaledVector(u, k)], { m: 'rust', tint: [0.3, 0.28, 0.27], flag: FLAG.flat }); } };
    const mid = (a + c) / 2, H = hole && (vertical ? mid > hole.u0 && mid < hole.u1 : mid > hole.v0 && mid < hole.v1);
    if (vertical) { if (H) { cut(j(), hole.v0); cut(hole.v1, h + j()); } else cut(j(), h + j()); } else if (H) { cut(0, hole.u0); cut(hole.u1, w); } else cut(0, w);
  }
}

/** Rooftop pigeon loft. `side` = +1 landing board on the right, -1 on the left. Returns perch and lamp positions. */
export function coop(kit, { x, y, z = 0, side = 1, wood = 'plankgreen', tint = [0.5, 0.5, 0.5], roof = 'corrugated', roofTint = [0.5, 0.5, 0.5], trim = [0.5, 0.48, 0.45] }) {
  const w = 2.3, d = 1.7, h = 1.75, leg = 0.42, x0 = x - w / 2, x1 = x + w / 2, z1 = z + d * 0.42, z0 = z1 - d, y0 = y + leg, y1 = y0 + h, W = { m: 'roughwood', tint: trim, bevel: 0.006, rot: 1, dirt: 0.4, flag: FLAG.flat };
  for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) kit.box(a - 0.045, y, b - 0.045, a + 0.045, y1 + (b === z1 ? 0.24 : 0.02), b + 0.045, W);
  kit.box(x0, y0 - 0.1, z1 - 0.05, x1, y0, z1 + 0.03, { ...W, rot: 0 }); kit.box(x0, y0 - 0.1, z0 - 0.03, x1, y0, z0 + 0.05, { ...W, rot: 0 }); boards(kit, (u, v, n) => V(x0 + u, y0 + n, z1 - v), w, d, { m: 'plankgrey', tint: [0.5, 0.48, 0.46], bw: 0.15, vertical: false });
  const front = (u, v, n) => V(x0 + u, y0 + v, z1 + 0.012 + n), H = { u0: 0.42, u1: w - 0.3, v0: 0.52, v1: 1.52 };
  boards(kit, front, w, h + 0.16, { m: wood, tint, hole: H, bw: 0.125 });
  for (const [a, b, c, e] of [[H.u0 - 0.05, H.v0 - 0.06, H.u1 + 0.05, H.v0], [H.u0 - 0.05, H.v1, H.u1 + 0.05, H.v1 + 0.06], [H.u0 - 0.05, H.v0, H.u0, H.v1], [H.u1, H.v0, H.u1 + 0.05, H.v1]]) kit.box(a, b, -0.03, c, e, 0.022, { ...W, map: front, rot: b === H.v0 ? 1 : 0 });
  for (let u = H.u0 + 0.05; u < H.u1 - 0.02; u += 0.058) kit.bar(front(u, H.v0, -0.008), front(u + kit.rand(-0.004, 0.004), H.v1, -0.008), 0.0065, 6, { m: 'plankpale', tint: [0.42, 0.44, 0.46], rot: 1 });
  const bh = 0.39, cols = 4, bw = w / cols, by = y0 + 0.12, bz = z0 + 0.42; // nest boxes along the back
  for (let r = 0; r < 4; r++) { kit.box(x0 + 0.03, by + r * bh - 0.018, z0 + 0.02, x1 - 0.03, by + r * bh, bz, { m: 'plankpale', tint: kit.shade([0.4, 0.4, 0.42], 0.15), flag: FLAG.flat, occ: 0.75 }); if (r < 3) { kit.box(x0 + 0.03, by + r * bh, bz - 0.018, x1 - 0.03, by + r * bh + 0.075, bz, { m: 'plankpale', tint: kit.shade([0.44, 0.43, 0.44], 0.15), flag: FLAG.flat }); for (let c = 0; c <= cols; c++) { const a = x0 + 0.03 + c * (bw - 0.015); kit.box(a - 0.009, by + r * bh, z0 + 0.02, a + 0.009, by + (r + 1) * bh, bz, { m: 'plankpale', tint: kit.shade([0.42, 0.41, 0.42], 0.15), flag: FLAG.flat, rot: 1, occ: 0.8 }); } for (let c = 0; c < cols; c++) straw(kit, x0 + 0.05 + (c + 0.5) * (bw - 0.015), by + r * bh + 0.004, bz - 0.2, 0.2, 60); } }
  boards(kit, (u, v, n) => V(x1 - u, y0 + v, z0 - 0.012 - n), w, h, { m: wood, tint }); straw(kit, x, y0 + 0.004, z1 - 0.45, 0.85, 520, 0.45);
  const D = { u0: 0.42, u1: 0.86, v0: 0.5, v1: 1.0 }; // flight hole in the landing side
  for (const s of [1, -1]) { const map = s > 0 ? (u, v, n) => V(x1 + 0.012 + n, y0 + v, z1 - u) : (u, v, n) => V(x0 - 0.012 - n, y0 + v, z0 + u); boards(kit, map, d, h + 0.08, { m: wood, tint, hole: s === side ? (s > 0 ? D : { ...D, u0: d - D.u1, u1: d - D.u0 }) : undefined }); }
  const lx = side > 0 ? x1 : x0, lz0 = z1 - D.u1 - 0.12, lz1 = z1 - D.u0 + 0.12, ly = y0 + D.v0; // landing board
  for (let i = 0; i < 4; i++) { const a = lerp(lz0, lz1, i / 4), b = lerp(lz0, lz1, (i + 1) / 4) - 0.006; kit.box(Math.min(lx, lx + side * 0.62), ly - 0.026, a, Math.max(lx, lx + side * 0.62), ly, b, { m: 'plankgrey', tint: kit.shade([0.56, 0.54, 0.5], 0.14), bevel: 0.004, flag: FLAG.flat }); }
  for (const b of [lz0 + 0.04, lz1 - 0.05]) kit.bar(V(lx, ly - 0.42, b), V(lx + side * 0.5, ly - 0.03, b), 0.017, 6, W);
  const ro = 0.22, rf = V(x0 - ro, y1 + 0.3, z1 + 0.3), S = V(0, -0.2, -(d + 0.5)), sl = S.length(); S.normalize(); // corrugated lid
  const cor = []; for (let i = 0; i <= 150; i++) cor.push([(i / 150) * (w + ro * 2), Math.sin((i / 150) * (w + ro * 2) * 82) * 0.009]); const Nr = V(0, 1, -0.09).normalize();
  const rm = roof === 'corrugated' ? 'rust' : roof; kit.sweep(cor, rf, S, sl, V(1, 0, 0), Nr, { m: rm, tint: roofTint, flag: FLAG.flat, flip: true, dirt: 0.6 }); kit.sweep([...cor].reverse(), rf.clone().addScaledVector(Nr, -0.003), S, sl, V(1, 0, 0), Nr, { m: rm, tint: roofTint.map((v) => v * 0.42), flag: FLAG.flat, flip: true, occ: 0.5 });
  kit.bar(V(x0 - 0.5, y1 + 0.42, -0.2), V(x1 + 0.5, y1 + 0.42, -0.2), 0.018, 7, { ...W, m: 'plankpale' }); for (const a of [x0 + 0.1, x1 - 0.1]) kit.bar(V(a, y1 + 0.2, -0.2), V(a, y1 + 0.42, -0.2), 0.014, 5, { m: 'rust' });
  return { board: { x: lx + side * 0.36, y: ly }, boardX: [Math.min(lx, lx + side * 0.62), Math.max(lx, lx + side * 0.62)], boardZ: [lz0, lz1], door: V(lx, ly + 0.15, (lz0 + lz1) / 2), lamp: V(x + 0.3, y1 - 0.12, z1 - 0.75), solid: [x0 - 0.05, y, x1 + 0.05, y1 + 0.28], ridge: { x0: x0 - 0.5, x1: x1 + 0.5, y: y1 + 0.44 }, nests: Array.from({ length: 4 }, (_, c) => V(x0 + 0.05 + (c + 0.5) * (bw - 0.015), by + bh + 0.03, bz - 0.17)), inside: V(x, y0, z1 - 0.5) };
}

export function straw(kit, x, y, z, r, n, rz = r) {
  for (let i = 0; i < n; i++) { const a = kit.R() * 2 * PI, q = Math.sqrt(kit.R()), p = V(x + Math.cos(a) * q * r, y + kit.R() * 0.022, z + Math.sin(a) * q * rz), b = kit.R() * PI, l = kit.rand(0.03, 0.09), t = kit.rand(-0.25, 0.25), d = V(Math.cos(b) * l, t * l, Math.sin(b) * l), s = V(-Math.sin(b), 0, Math.cos(b)).multiplyScalar(kit.rand(0.0011, 0.002)); kit.poly([p.clone().sub(s), p.clone().add(s), p.clone().add(d).add(s), p.clone().add(d).sub(s)].reverse(), { m: 'plankpale', tint: kit.shade([0.72, 0.74, 0.58], 0.25), flag: FLAG.flat }); }
}

/** Registers a loft with the level: body, landing board, ridge pole, warm lamp and residents. */
export function coopLevel(L, c, { lamp = [2.2, 1.15, 0.45], nests = 3, goal = false } = {}) {
  L.box(...c.solid); L.perch(c.boardX[0] - 0.02, c.boardX[1] + 0.05, c.board.y, { grip: 0 }); L.perch(c.ridge.x0, c.ridge.x1, c.ridge.y); L.light(c.lamp.x, c.lamp.y, c.lamp.z, lamp, 7, { flick: 1 }); c.nests.slice(0, nests).forEach((n, i) => L.roost(n.x, n.y, n.z, { tame: 1, sleep: i % 2, grip: 0, yaw: -1.2 + i * 0.35, face: 1 })); if (goal) L.goal = { x0: c.boardX[0] - 0.1, x1: c.boardX[1] + 0.1, y: c.board.y };
}

/** The loft as start and finish: where the flock gathers and where landing counts. */
export function home(L, m, c) {
  const r = c.ridge, b = c.board, sp = [{ x: r.x0 + 0.35, y: r.y, z: -0.2 }, { x: r.x0 + 1.05, y: r.y, z: -0.2 }, { x: r.x0 + 1.6, y: r.y, z: -0.2 }, { x: r.x1 - 1.1, y: r.y, z: -0.2 }, { x: r.x1 - 0.5, y: r.y, z: -0.2 }, { x: c.solid[2] + 1.6, y: c.solid[1], z: 0.45, grip: 0 }];
  L.way(r.x1 - 0.8, r.y, { home: true, spots: sp, leg: m.leg }); L.tag((L.homes ??= []), { x0: c.solid[0] - 0.6, x1: c.boardX[1] + 0.2, y0: c.solid[1] + 0.3, y1: r.y + 0.3, start: { x: b.x, y: b.y }, leg: m.leg }); L.feed(b.x + 0.1, b.y, { home: true, loose: true, on: [...c.boardX, ...c.boardZ] });
}

export const six = (x, y, dx = 0.42, z = -0.35, dz = 0.7) => [0, 1, 2, 3, 4, 5].map((i) => ({ x: x + i * dx, y, z: z + (i % 2) * dz }));
export const across = (x, y, z = 0.6, dz = -0.3) => [0, 1, 2, 3, 4, 5].map((i) => ({ x, y, z: z + i * dz }));

/** Terracotta pot with leaves. */
export function plant(kit, x, y, z, r = 0.2, h = 0.6) {
  kit.lathe([[r * 0.7, 0], [r * 0.95, r * 1.4], [r * 1.08, r * 1.42], [r * 1.08, r * 1.7], [r * 0.9, r * 1.7], [r * 0.8, r * 1.4]], x, y, z, 14, { m: 'clay', tint: kit.shade([0.52, 0.5, 0.48], 0.15), flag: FLAG.flat, dirt: 0.5 });
  kit.lathe([[r * 0.9, r * 1.5], [r * 0.5, r * 1.54], [0.001, r * 1.55]], x, y, z, 14, { m: 'gravel', tint: [0.3, 0.22, 0.17], flag: FLAG.flat });
  // stems rise from the soil and lean outwards; leaves sit on them in turn, folded along the midrib
  const n = Math.round(6 + r * 14), green = kit.shade([0.72, 0.98, 0.42], 0.15);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + kit.rand(-0.4, 0.4), k = kit.rand(0.15, 1), l = h * kit.rand(0.6, 1) * (1.12 - k * 0.35), out = V(Math.cos(a), 0, Math.sin(a)), at = (t) => V(x, y + r * 1.5 + l * (t - 0.22 * k * t * t), z).addScaledVector(out, r * 0.45 * k + (r * 0.55 + l * 0.34) * k * t * t);
    kit.tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.0032, 4, { m: 'greenmetal', tint: [green[0] * 0.8, green[1] * 0.62, green[2] * 0.6], flag: FLAG.flat });
    const m = Math.max(4, Math.round(l / 0.045));
    for (let j = 0; j <= m; j++) {
      const t = 0.16 + (0.84 * j) / m, p = at(t), q = j * 2.4 + a, d = V(Math.cos(q), kit.rand(0.05, 0.75) - k * 0.2, Math.sin(q)).addScaledVector(out, j === m ? 0.8 : 0.25).normalize(), side = V().crossVectors(d, V(0, 1, 0)).normalize(), up = V().crossVectors(side, d), L = kit.rand(0.05, 0.095) * (1.15 - t * 0.35), w = L * 0.3, o = { m: 'greenmetal', tint: kit.shade(green, 0.3), flag: FLAG.flat }, tip = p.clone().addScaledVector(d, L).addScaledVector(up, -L * 0.14);
      for (const s of [-1, 1]) { const e = (u, v) => p.clone().addScaledVector(d, L * u).addScaledVector(side, s * w * v).addScaledVector(up, w * v * 0.38 - L * 0.14 * u * u), P = [p, e(0.28, 0.92), e(0.58, 0.8), tip]; kit.poly(P, o); kit.poly([...P].reverse(), o); }
    }
  }
}

/** Leafless tree seen from above: recursive limbs. */
export function tree(kit, x, y, z, h, { tint = [0.3, 0.29, 0.29], depth = 6 } = {}) {
  const grow = (p, d, l, r, k) => { const e = p.clone().addScaledVector(d, l), m = p.clone().lerp(e, 0.5).add(V(kit.rand(-1, 1), kit.rand(-0.4, 0.6), kit.rand(-1, 1)).multiplyScalar(l * 0.07)); kit.tube([p, m, e], (t) => r * (1 - t * 0.38), k > 3 ? 7 : k > 1 ? 4 : 3, { m: 'roughwood', tint, rot: 1, flag: FLAG.flat }); if (!k) return; const n = k > 4 ? 3 : 2 + (kit.R() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI + kit.rand(-0.7, 0.7), s = kit.rand(0.32, 0.72), q = V(Math.cos(a), 0, Math.sin(a)).addScaledVector(d, -d.x * Math.cos(a) - d.z * Math.sin(a)).normalize(); grow(e, d.clone().multiplyScalar(Math.cos(s)).addScaledVector(q, Math.sin(s)).add(V(0, 0.12, 0)).normalize(), l * kit.rand(0.62, 0.82), r * 0.6, k - 1); } };
  grow(V(x, y, z), V(0.04, 1, 0.02).normalize(), h * 0.3, h * 0.022, depth);
}

/** Steel tube scaffold bay with plank decks. */
export function scaffold(kit, x0, x1, y0, y1, z0, z1, { lift = 2, bay = 2.4, decks = true } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / bay)), o = { m: 'zinc', tint: [0.8, 0.82, 0.9], flag: FLAG.flat }, bw = (x1 - x0) / n, rows = Math.round((y1 - y0) / lift);
  for (let i = 0; i <= n; i++) for (const z of [z0, z1]) { kit.bar(V(x0 + i * bw, y0, z), V(x0 + i * bw, y1 + 1, z), 0.024, 8, o); for (let r = 0; r <= rows; r++) kit.lathe([[0.03, -0.03], [0.038, -0.02], [0.038, 0.02], [0.03, 0.03]], x0 + i * bw, y0 + r * lift, z, 8, { ...o, tint: [0.4, 0.38, 0.36] }); }
  for (let r = 0; r <= rows; r++) { const y = y0 + r * lift; for (const z of [z0, z1]) { kit.bar(V(x0, y, z), V(x1, y, z), 0.022, 7, o); if (r < rows) { kit.bar(V(x0, y + 1, z), V(x1, y + 1, z), 0.02, 7, o); kit.bar(V(x0, y + 0.5, z), V(x1, y + 0.5, z), 0.02, 7, o); } } for (let i = 0; i <= n; i++) kit.bar(V(x0 + i * bw, y, z0), V(x0 + i * bw, y, z1), 0.022, 7, o); if (decks && r > 0) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = lerp(z0 + 0.05, z1 - 0.05, k / 4), b = lerp(z0 + 0.05, z1 - 0.05, (k + 1) / 4) - 0.012; kit.box(x0 + i * bw + 0.03, y + 0.025, a, x0 + (i + 1) * bw - 0.03, y + 0.07, b, { m: 'plankpale', tint: kit.shade([0.5, 0.47, 0.42], 0.18), flag: FLAG.flat, bevel: 0.004 }); } }
  for (let i = 0; i < n; i += 2) for (let r = 0; r < rows; r++) kit.bar(V(x0 + (i + (r % 2)) * bw, y0 + r * lift, z1 + 0.05), V(x0 + (i + 1 - (r % 2)) * bw, y0 + (r + 1) * lift, z1 + 0.05), 0.02, 7, o);
}
export { UP };
