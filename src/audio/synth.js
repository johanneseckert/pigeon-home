/** White noise with a little less top, as raw material for wind, steam and cloth. */
export function noise(C, seconds) { const n = Math.floor(C.sampleRate * seconds), b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * 0.35 + w * 0.65; d[i] = l; } const f = Math.floor(C.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } return b; }

/** Room for a city: a few hard slaps from facades, then a darkening tail. */
export function impulse(C, seconds, _wet, slaps) {
  const sr = C.sampleRate, n = Math.floor(sr * seconds), b = C.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.75 - t * 0.62; l += ((Math.random() * 2 - 1) - l) * k; d[i] = l * (1 - t) ** 3.4 * 0.32 * Math.min(1, i / (sr * 0.012)); } slaps.forEach((s, j) => { const at = Math.floor(sr * (s + (c ? 0.007 : 0) * (j + 1))); for (let i = 0; i < sr * 0.012 && at + i < n; i++) d[at + i] += (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.0028)) * (0.8 / (j + 1.4)); }); }
  return b;
}

const PARTIALS = [[0.5, 0.55, 1], [1, 0.8, 0.72], [1.19, 0.6, 0.5], [1.5, 0.28, 0.42], [2, 0.7, 0.36], [2.52, 0.24, 0.22], [2.67, 0.2, 0.2], [3.01, 0.28, 0.16], [4.17, 0.2, 0.1], [5.43, 0.12, 0.07], [6.8, 0.08, 0.05]];
/** A cast bell: hum, prime, minor third, fifth and nominal, each dying at its own pace, with slow beating. */
export function bell(C, to, f, seconds, wait = 0) {
  if (!to) return; const t = C.currentTime + wait;
  for (const [m, a, l] of PARTIALS) for (const e of [-0.6, 0.6]) { const o = C.createOscillator(), g = C.createGain(), T = seconds * l; o.frequency.value = f * m + e * (0.3 + m * 0.25); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.16, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, T / 4.2); o.connect(g).connect(to); o.start(t); o.stop(t + T * 1.3); }
}
