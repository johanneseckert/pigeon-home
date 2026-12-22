import { V } from './kit.js';
import { FLAG } from './material.js';

/** A complete background building: patterned facades, modelled roof, chimneys, clutter. Detail is chosen by depth. */
export function block(kit, { x0, x1, z0, z1, y0 = 0, y, roof = 'flat', h = 3, face = {}, tile = {}, detail = 1, chim = 2, chimTint, rim = 0.5, back = false, clutter = true, cm = 'brickdark', pots, led, mast }) {
  const F = { ...face, seed: kit.R() * 50 }, w = x1 - x0, d = z1 - z0, zm = (z0 + z1) / 2, xm = (x0 + x1) / 2, T = { m: 'biber', tint: [0.5, 0.42, 0.42], flag: FLAG.lichen, dirt: 0.2, ...tile }, wm = { m: F.m ?? 'stucco', tint: F.tint ?? [0.5, 0.5, 0.5], flag: FLAG.flat };
  kit.facade(x0, z1, x1, z1, y0, y, F); kit.facade(x1, z1, x1, z0, y0, y, { ...F, lit: (F.lit ?? 0.2) * 0.8 }); kit.facade(x0, z0, x0, z1, y0, y, { ...F, lit: (F.lit ?? 0.2) * 0.8 }); if (back) kit.facade(x1, z0, x0, z0, y0, y, F);
  const o = 0.32, top = [];
  if (roof === 'flat') {
    kit.quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), { m: tile.m ?? 'bitumen', tint: tile.tint ?? [0.4, 0.4, 0.42], flag: FLAG.puddle, seed: kit.R() });
    if (rim) { const q = { ...wm, dirt: 0.8 }; kit.box(x0, y, z1 - 0.25, x1, y + rim, z1, { ...q, skip: 'b' }); kit.box(x0, y, z0, x1, y + rim, z0 + 0.25, { ...q, skip: 'b' }); kit.box(x0, y, z0 + 0.25, x0 + 0.25, y + rim, z1 - 0.25, { ...q, skip: 'bkf' }); kit.box(x1 - 0.25, y, z0 + 0.25, x1, y + rim, z1 - 0.25, { ...q, skip: 'bkf' }); if (detail > 0) kit.box(x0 - 0.05, y + rim, z1 - 0.3, x1 + 0.05, y + rim + 0.07, z1 + 0.06, { m: 'concrete', tint: [0.45, 0.45, 0.45], dirt: 0.5 }); }
    top.push(y);
  } else if (roof === 'gableX') {
    kit.quad(V(x0 - 0.1, y - 0.12, z1 + o), V(x1 + 0.1, y - 0.12, z1 + o), V(x1 + 0.1, y + h, zm), V(x0 - 0.1, y + h, zm), T); kit.quad(V(x1 + 0.1, y - 0.12, z0 - o), V(x0 - 0.1, y - 0.12, z0 - o), V(x0 - 0.1, y + h, zm), V(x1 + 0.1, y + h, zm), T);
    kit.poly([V(x1, y, z1), V(x1, y, z0), V(x1, y + h - 0.1, zm)], wm); kit.poly([V(x0, y, z0), V(x0, y, z1), V(x0, y + h - 0.1, zm)], wm); if (detail > 0) kit.sweep([[-0.14, -0.06], [-0.1, 0.07], [0, 0.12], [0.1, 0.07], [0.14, -0.06]], V(x0 - 0.1, y + h, zm), V(1, 0, 0), w + 0.2, V(0, 0, -1), V(0, 1, 0), { ...T, m: 'clay' });
  } else if (roof === 'gableZ') {
    kit.quad(V(x0 - o, y - 0.12, z0 - 0.1), V(x0 - o, y - 0.12, z1 + 0.15), V(xm, y + h, z1 + 0.15), V(xm, y + h, z0 - 0.1), T); kit.quad(V(x1 + o, y - 0.12, z1 + 0.15), V(x1 + o, y - 0.12, z0 - 0.1), V(xm, y + h, z0 - 0.1), V(xm, y + h, z1 + 0.15), T); kit.poly([V(x0, y, z1), V(x1, y, z1), V(xm, y + h - 0.1, z1)], wm);
  } else if (roof === 'hip') {
    const k = Math.min(w, d) / 2, a = V(x0 + k, y + h, zm), b = V(x1 - k, y + h, zm), c = [V(x0 - o, y - 0.1, z1 + o), V(x1 + o, y - 0.1, z1 + o), V(x1 + o, y - 0.1, z0 - o), V(x0 - o, y - 0.1, z0 - o)]; kit.quad(c[0], c[1], b, a, T); kit.quad(c[2], c[3], a, b, T); kit.poly([c[1], c[2], b], T); kit.poly([c[3], c[0], a], T);
  } else if (roof === 'mansard') {
    const m = 1.5, h1 = h * 0.8; kit.quad(V(x0, y, z1 + 0.15), V(x1, y, z1 + 0.15), V(x1, y + h1, z1 - m), V(x0, y + h1, z1 - m), T); kit.quad(V(x0, y + h1, z1 - m), V(x1, y + h1, z1 - m), V(x1, y + h, z0), V(x0, y + h, z0), { m: 'bitumen', tint: [0.4, 0.4, 0.42], flag: FLAG.puddle, seed: kit.R() });
    const sd = { m: 'brickdark', tint: [0.45, 0.42, 0.42], dirt: 0.5 }; for (const [x, s] of [[x0, -1], [x1, 1]]) { const P = [V(x, y, z1), V(x, y, z0), V(x, y + h + 0.5, z0), V(x, y + h1 + 0.6, z1 - m)]; kit.poly(s > 0 ? P : P.reverse(), sd); kit.box(x - 0.18, y + h1, z0, x + 0.18, y + h + 0.55, z1 - m + 0.1, sd); }
    for (let x = x0 + 1.3; x < x1 - 1.2; x += 2.6) { if (kit.R() < 0.25) continue; kit.box(x - 0.55, y + 0.5, z1 - m, x + 0.55, y + h1 * 0.9, z1 - 0.2, { ...wm, skip: 'bk' }); kit.box(x - 0.68, y + h1 * 0.9, z1 - m, x + 0.68, y + h1 * 0.9 + 0.09, z1 - 0.06, { m: 'zinc', tint: [0.5, 0.54, 0.66], flag: FLAG.flat }); kit.pane(V(x - 0.38, y + 0.75, z1 - 0.19), V(x + 0.38, y + 0.75, z1 - 0.19), V(x + 0.38, y + h1 * 0.82, z1 - 0.19), V(x - 0.38, y + h1 * 0.82, z1 - 0.19), { lit: kit.R() < (F.lit ?? 0.2) ? 0.9 : 0 }); }
  }
  if (detail > 0 && roof !== 'flat') kit.box(x0 - 0.1, y - 0.34, z1, x1 + 0.1, y - 0.1, z1 + 0.28, { m: 'stucco', tint: [0.5, 0.5, 0.52], flag: FLAG.flat, dirt: 0.6 });
  const base = roof === 'flat' ? y : roof === 'mansard' ? y + h : y + h * 0.55;
  for (let i = 0; i < chim; i++) {
    const cx = kit.rand(x0 + 0.6, x1 - 0.6), cz = roof === 'gableX' ? zm + kit.rand(-1, 0.4) * d * 0.2 : kit.rand(z0 + 0.6, zm + 0.5), cw = kit.rand(0.3, 0.75), ch = kit.rand(1, 2.1) + (roof === 'flat' ? 0 : h * 0.4), q = { m: cm, tint: chimTint ?? kit.shade([0.48, 0.45, 0.45], 0.2), dirt: 0.9 };
    if (pots === 'camino') { const r = kit.rand(0.2, 0.27), t = { m: cm, tint: q.tint, flag: FLAG.flat, dirt: 0.6 }; kit.lathe([[r, -0.8], [r, ch * 0.8], [r * 2.1, ch * 0.8 + 0.62], [r * 2.15, ch * 0.8 + 0.76], [r * 1.2, ch * 0.8 + 0.8], [0.02, ch * 0.8 + 1.0]], cx, base, cz, 9, t); continue; }
    kit.box(cx - cw, base - 0.6, cz - 0.3, cx + cw, base + ch, cz + 0.3, { ...q, skip: 'b' }); kit.box(cx - cw - 0.06, base + ch, cz - 0.36, cx + cw + 0.06, base + ch + 0.12, cz + 0.36, { m: 'concrete', tint: [0.3, 0.29, 0.28] });
    if (detail > 0) for (let k = -cw + 0.18; k < cw; k += 0.34) kit.lathe([[0.1, 0], [0.085, 0.3], [0.1, 0.32]], cx + k, base + ch + 0.12, cz, 7, { m: 'clay', tint: kit.shade([0.5, 0.46, 0.44], 0.2), flag: FLAG.flat });
  }
  if (led) { // advertising: LED wall on a steel frame over the parapet, or hung on the facade
    const lw = Math.min(w - 1.4, kit.rand(6.5, 10)), lh = led === 'roof' ? lw * kit.rand(0.44, 0.52) : Math.min(lw * 1.7, y * 0.5), W2 = led === 'roof' ? lw : Math.min(lw * 0.62, 5), cx = kit.rand(x0 + W2 / 2 + 0.5, x1 - W2 / 2 - 0.5), by = led === 'roof' ? y + 2 : y - lh - 1.4, z = led === 'roof' ? z1 - 1.4 : z1 + 0.35, S = { m: 'rust', tint: [0.3, 0.29, 0.31] };
    kit.box(cx - W2 / 2 - 0.16, by - 0.16, z - 0.34, cx + W2 / 2 + 0.16, by + lh + 0.16, z, { m: 'greenmetal', tint: [0.2, 0.16, 0.22], bevel: 0.04 }); kit.screen(V(cx - W2 / 2, by, z + 0.02), V(cx + W2 / 2, by, z + 0.02), V(cx + W2 / 2, by + lh, z + 0.02), V(cx - W2 / 2, by + lh, z + 0.02));
    if (led === 'roof') for (let e = -0.42; e < 0.5; e += 0.28) { kit.beam(V(cx + e * W2, y, z - 0.2), V(cx + e * W2, by + lh, z - 0.2), 0.12, 0.12, S); kit.beam(V(cx + e * W2, y, z - 2.6), V(cx + e * W2, by + lh * 0.8, z - 0.25), 0.09, 0.09, S); }
  }
  if (mast) for (const [mx, mz] of [[x0 + 0.6, z1 - 0.6], [x1 - 0.6, z1 - 0.6]]) { kit.bar(V(mx, y, mz), V(mx, y + 3, mz), 0.05, 4, { m: 'zinc' }); kit.lathe([[0.02, 0], [0.22, 0.1], [0.2, 0.4], [0.02, 0.5]], mx, y + 3, mz, 7, { m: 'enamel', tint: [1, 0.05, 0.02], glow: 1, flag: FLAG.flat }); }
  if (clutter && detail > 0) {
    const n = Math.floor(w / 4); for (let i = 0; i < n; i++) { const cx = kit.rand(x0 + 0.5, x1 - 0.5), cz = kit.rand(z0 + 0.5, z1 - 1), t = kit.R(), s = { m: 'zinc', tint: [0.6, 0.63, 0.75], flag: FLAG.flat }; if (t < 0.4) { kit.bar(V(cx, base - 0.3, cz), V(cx, base + kit.rand(1.2, 2.6), cz), 0.022, 4, s); const ay = base + kit.rand(1.1, 2.4); for (let k = 0; k < 4; k++) kit.bar(V(cx - 0.4 + k * 0.05, ay + k * 0.09, cz - 0.1), V(cx + 0.4 - k * 0.05, ay + k * 0.09, cz + 0.1), 0.012, 3, s); } else if (roof === 'flat' || roof === 'mansard') { if (t < 0.7) kit.lathe([[0.12, 0], [0.12, 0.6], [0.24, 0.62], [0.2, 0.74], [0.02, 0.82]], cx, base, cz, 9, s); else kit.box(cx - 0.6, base, cz - 0.45, cx + 0.6, base + 0.4, cz + 0.45, { ...s, m: 'greenmetal', tint: [0.4, 0.38, 0.5] }); } }
  }
  return base;
}
