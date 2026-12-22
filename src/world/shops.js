import { V } from './kit.js';
import { FLAG } from './material.js';

const NEON = [[1, 0.1, 0.04], [1, 0.42, 0.06], [0.05, 0.7, 0.9], [0.95, 0.9, 0.75], [0.12, 0.8, 0.28], [0.95, 0.08, 0.4], [0.2, 0.3, 1]], PAINT = [[0.05, 0.14, 0.1], [0.36, 0.05, 0.05], [0.07, 0.1, 0.2], [0.55, 0.5, 0.4], [0.06, 0.06, 0.065], [0.5, 0.3, 0.04]], FRAME = { m: 'greenmetal', tint: [0.22, 0.17, 0.26] };

/** Shopfronts along a side wall. s = 1 faces right, -1 faces left. By night the signs and windows light the pavement. */
export function shops(k, st, x, s, z0, z1, { night = true, y = 0.46, awning = 0.4, stripes = [[0.3, 0.04, 0.04], [0.04, 0.12, 0.07], [0.05, 0.06, 0.16]] } = {}) {
  const n = Math.max(1, Math.round((z1 - z0) / 5)), d = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const a = z0 + i * d + 0.22, b = a + d - 0.44, X = x + s * 0.05, zm = (a + b) / 2, col = k.pick(night ? NEON : PAINT), bx = (o0, y0, za, o1, y1, zb, q) => k.box(Math.min(X + s * o0, X + s * o1), y + y0, za, Math.max(X + s * o0, X + s * o1), y + y1, zb, q);
    const G = (za, zb, y0, y1) => { const [p, q] = s > 0 ? [zb, za] : [za, zb], w = X + s * 0.05; k.pane(V(w, y + y0, p), V(w, y + y0, q), V(w, y + y1, q), V(w, y + y1, p), { lit: k.rand(0.8, 1.5) }); };
    bx(0, 0, a, 0.1, 4, a + 0.12, FRAME); bx(0, 0, b - 0.12, 0.1, 4, b, FRAME); bx(0, 0, a, 0.08, 0.5, b, { ...FRAME, tint: [0.3, 0.26, 0.28] }); G(a + 0.15, zm - 0.05, 0.5, 2.94); G(zm + 0.05, b - 0.15, 0.5, 2.94); bx(0, 3, a, 0.2, 3.8, b, { m: 'enamel', tint: night ? [0.05, 0.05, 0.06] : col, bevel: 0.02 });
    if (night) { bx(0.2, 3.16, a + 0.5, 0.24, 3.6, b - 0.5, { m: 'enamel', tint: col, glow: 0.5, flag: FLAG.flat }); st.pool(X + s * 1.5, y + 0.03, zm, 2.9, [0.5 + col[0] * 0.3, 0.36 + col[1] * 0.3, 0.2 + col[2] * 0.3]); st.lamp(X + s * 0.6, y + 2.85, zm, 1.6, col.map((v) => v * 0.3 + 0.06)); } else for (let q = a + 0.9; q < b - 0.8; q += 0.42) bx(0.2, 3.28, q, 0.225, 3.54, q + k.rand(0.16, 0.34), { m: 'enamel', tint: [0.7, 0.68, 0.6], flag: FLAG.flat });
    if (k.R() < awning) { const c = k.pick(stripes), m = Math.round((b - a) / 0.5); for (let j = 0; j < m; j++) { const p = a + ((b - a) * j) / m, q = a + ((b - a) * (j + 1)) / m, o = { m: 'enamel', tint: j % 2 && !night ? [0.68, 0.65, 0.58] : c, flag: FLAG.flat, dirt: 0.2 }, P = [V(X, y + 3.05, q), V(X + s * 1.5, y + 2.35, q), V(X + s * 1.5, y + 2.35, p), V(X, y + 3.05, p)], F = [V(X + s * 1.5, y + 2.13, q), V(X + s * 1.5, y + 2.13, p), V(X + s * 1.5, y + 2.35, p), V(X + s * 1.5, y + 2.35, q)]; k.quad(...(s > 0 ? P : P.reverse()), o); k.quad(...(s > 0 ? F : F.reverse()), o); } }
  }
}
