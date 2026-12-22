import { rng } from './plumage.js';

const lin = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? lin(v) : v]));

const BLUE = {
  head: '#48515c', neck: '#2f3942', breast: '#605f6d', belly: '#79818b', back: '#707984', shield: '#7c858f', bar: '#15171b',
  primary: '#55565a', ptip: '#2d2e31', rump: '#a3aab1', tail: '#6d757e', band: '#141518', under: '#c9cdd1', irid: 1, iris: '#a83a17', irisIn: '#c26a1f', beak: '#2e2c2e', foot: '#9c4640',
};

/** Real pigeon colour morphs, weighted towards the natural grey and blue-slate birds. */
export const MORPHS = {
  bluebar: P(BLUE),
  slate: P({ ...BLUE, head: '#414b58', neck: '#2b3843', breast: '#565d6d', belly: '#707a88', back: '#737e8b', shield: '#77828f', rump: '#8b95a0', tail: '#5b6572', irid: 1.25, iris: '#c8421a' }),
  checker: P({ ...BLUE, shield: '#7a838d', spot: '#24272c', check: 0.86, irid: 1.1 }),
  velvet: P({ ...BLUE, head: '#343b43', breast: '#4a4d57', belly: '#5d646d', back: '#3b4047', shield: '#4c525a', spot: '#1b1d21', check: 1, irid: 1.2, iris: '#b9481c' }),
  redbar: P({ ...BLUE, head: '#8b6256', neck: '#754a40', breast: '#94695c', belly: '#c3b5ab', back: '#b9a79b', shield: '#c6b8ac', bar: '#7f3a2a', primary: '#b3a59b', ptip: '#9d8d83', rump: '#d5cdc6', tail: '#c0b5ac', band: '#b3a79d', under: '#dcd6d0', irid: 0.65, beak: '#6d5850' }),
  grizzle: P({ ...BLUE, grizzle: 0.55, shield: '#9aa1a8', irid: 0.8 }),
  pied: P({ ...BLUE, pied: 0.42, iris: '#c4531c' }),
  white: P({ ...BLUE, head: '#e4e1da', neck: '#dedbd4', breast: '#e2dfd9', belly: '#e6e3dd', back: '#e3e0da', shield: '#e6e3dd', bar: '#dedbd5', primary: '#dfdcd6', ptip: '#d6d2cb', rump: '#e8e5e0', tail: '#dfdcd6', band: '#d9d5cf', under: '#eceae5', irid: 0.1, iris: '#3a1a10', irisIn: '#4a2414', beak: '#b79a8e' }),
};
const WHITE = lin('#e2dfd8');

function noise3(p, k, o) {
  const f = (x) => Math.sin(x * k + o) * 0.5 + Math.sin(x * k * 2.3 + o * 1.7) * 0.3;
  return f(p[0] + p[1] * 0.7) + f(p[2] * 0.9 - p[1] * 0.5 + 3.1) + f(p[1] + p[0] * 0.3 + 7.7);
}

/** Paints each feather: base colour, second colour, where on the vane it sits, and iridescence. */
export function paint(name, feathers, flight, seed) {
  const M = MORPHS[name], R = rng(seed * 77 + 5), off = R() * 40;
  const vary = (c, k = 0.1) => { const g = 1 + (R() - 0.5) * k, w = (R() - 0.5) * 0.05; return [c[0] * g * (1 + w), c[1] * g, c[2] * g * (1 - w)]; };
  const whiteAt = (p, s) => (M.pied ? ss(0.35, 0.5, noise3(p, 34, off) * 0.5 + M.pied + (s > 43.5 ? 0.12 : 0) - 0.05) : M.grizzle ? (R() < M.grizzle ? 0.35 + R() * 0.65 : 0) : 0);

  const out = (list, fn) => {
    const c1 = new Float32Array(list.length * 4), c2 = new Float32Array(list.length * 4), bd = new Float32Array(list.length * 4);
    list.forEach((f, i) => { const o = fn(f); c1.set([...o.a, o.irid ?? 0], i * 4); c2.set([...o.b, o.hue ?? 0], i * 4); bd.set([o.b0 ?? 2, o.b1 ?? 3, o.check ?? 0, o.thin ?? 0], i * 4); });
    return { c1, c2, bd };
  };

  const body = out(feathers, (f) => {
    const { s } = f, t = Math.abs(f.d) / 180;
    let c = mix(M.back, M.belly, ss(0.42, 0.66, t));
    c = mix(c, mix(M.rump, M.belly, ss(0.45, 0.7, t)), ss(22.5, 18.5, s));
    c = mix(c, mix(mix(M.tail, M.rump, 0.3), mix(M.belly, M.tail, 0.45), ss(0.5, 0.75, t)), ss(15.5, 11.6, s));
    const front = mix(mix(M.back, M.neck, 0.25), M.breast, ss(0.3, 0.55, t));
    c = mix(c, front, ss(24, 30, s + t * 3));
    c = mix(c, M.neck, ss(30.5, 35, s + (t - 0.5) * 2.2));
    c = mix(c, M.head, ss(38.6, 41.4, s));
    let irid = M.irid * ss(29.6, 33.4, s + (t - 0.4) * 1.6) * ss(42.2, 39.6, s);
    const hue = ss(39, 35.4, s + (f.r - 0.5) * 2 + (t - 0.5) * 1.2);
    if (f.scap !== undefined) { c = mix(M.back, M.shield, 0.25 + 0.6 * f.scap); if (M.check && R() < M.check) c = mix(c, M.spot, 0.55 + 0.4 * R()); irid *= 0.4; }
    const w = whiteAt(f.root, s);
    c = mix(vary(c), vary(WHITE, 0.06), w);
    return { a: c, b: mix(c, [1, 1, 1], 0.03).map((v) => v * 1.05), b0: 0.8, b1: 1.6, irid: irid * (1 - w), hue, thin: s > 38 ? 0.15 : 0.3 };
  });

  const wing = out(flight, (f) => {
    const w = M.pied || M.grizzle ? whiteAt(f.B.root, 20) * (f.kind === 'tail' ? 0.3 : 1) : 0;
    const o = { a: M.shield, b: M.shield, thin: 0.35 };
    if (f.kind === 'primary') { o.a = mix(M.primary, M.shield, 0.12); o.b = M.ptip; o.b0 = 0.58; o.b1 = 2; o.thin = 0.75; }
    else if (f.kind === 'secondary') { o.a = mix(M.shield, M.primary, 0.42 - 0.3 * f.u); o.b = M.bar; o.b0 = 0.775 - 0.02 * f.u; o.b1 = 0.985; o.thin = 0.65; }
    else if (f.kind === 'tertial') { o.a = M.shield; o.b = M.bar; o.b0 = [0.74, 0.76, 0.8, 0.9][f.i]; o.b1 = 0.985; o.thin = 0.5; }
    else if (f.kind === 'greater') { o.a = M.shield; o.b = M.bar; o.b0 = 0.6 + 0.05 * f.u; o.b1 = 0.985; }
    else if (f.kind === 'handcovert') o.a = mix(M.shield, M.primary, 0.6);
    else if (f.kind === 'under') { o.a = M.under; o.b = M.under; o.thin = 0.6; }
    else if (f.kind === 'tail') { o.a = f.i === 5 ? mix(M.tail, WHITE, 0.12) : M.tail; o.b = M.band; o.b0 = 0.745; o.b1 = 0.94; o.thin = 0.6; }
    if (f.kind === 'covert') {
      o.a = mix(M.shield, M.back, ss(0.7, 1, f.u) * 0.5 + ss(4, 8, f.row) * 0.25);
      if (M.check && R() < M.check) { o.b = M.spot; o.b0 = 0.3; o.b1 = 0.9; o.check = 1; } else { o.b = mix(o.a, [1, 1, 1], 0.05).map((v) => v * 1.07); o.b0 = 0.86; o.b1 = 1.5; }
    }
    if (M.check === 1 && (f.kind === 'secondary' || f.kind === 'greater' || f.kind === 'tertial')) o.b0 -= 0.2;
    o.a = mix(vary(o.a, f.kind === 'covert' || f.kind === 'greater' ? 0.2 : 0.12), vary(WHITE, 0.05), w);
    o.b = mix(vary(o.b, 0.1), vary(WHITE, 0.05), w);
    return o;
  });
  return { body, wing, morph: M };
}
