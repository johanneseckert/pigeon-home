// Void-and-cluster blue noise, 128x128, written as an 8-bit greyscale PGM then converted to PNG by the caller.
import { writeFileSync } from 'node:fs';
const S = 128, N = S * S, sig = 1.9, R = 7;
const K = new Float64Array(S * S);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const dx = Math.min(x, S - x), dy = Math.min(y, S - y);
  K[y * S + x] = dx <= R && dy <= R ? Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig)) : 0;
}
const E = new Float64Array(N), on = new Uint8Array(N), rank = new Int32Array(N);
const add = (p, s) => {
  const px = p % S, py = (p / S) | 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const q = ((py + j + S) % S) * S + ((px + i + S) % S);
    E[q] += s * K[((j + S) % S) * S + ((i + S) % S)];
  }
};
const cluster = () => { let b = -1, v = -1e9; for (let i = 0; i < N; i++) if (on[i] && E[i] > v) { v = E[i]; b = i; } return b; };
const hole = () => { let b = -1, v = 1e9; for (let i = 0; i < N; i++) if (!on[i] && E[i] < v) { v = E[i]; b = i; } return b; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const n0 = Math.floor(N / 10);
for (let c = 0; c < n0;) { const p = Math.floor(rnd() * N); if (!on[p]) { on[p] = 1; add(p, 1); c++; } }
for (;;) { const a = cluster(); on[a] = 0; add(a, -1); const b = hole(); on[b] = 1; add(b, 1); if (a === b) break; }
const on0 = on.slice(), E0 = E.slice();
for (let r = n0 - 1; r >= 0; r--) { const a = cluster(); on[a] = 0; add(a, -1); rank[a] = r; }
on.set(on0); E.set(E0);
for (let r = n0; r < N; r++) { const b = hole(); on[b] = 1; add(b, 1); rank[b] = r; }
const out = Buffer.alloc(N);
for (let i = 0; i < N; i++) out[i] = Math.floor((rank[i] * 256) / N);
writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P5\n${S} ${S}\n255\n`), out]));
