import { bell, impulse, noise } from './synth.js';

const R = (a = 0, b = 1) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** What each city sounds like. `air` is always there, `street` rises over open streets and squares. */
const CITY = {
  berlin: { air: ['berlin', 0.55], street: ['berlin_street', 0.42], room: [0.9, 0.2, [0.09, 0.17]] },
  venice: { air: ['venice', 0.6], street: ['venice_street', 0.4], bells: ['venice_bells', 0.5], room: [2.4, 0.34, [0.07, 0.13, 0.21]] },
  newyork: { air: ['newyork', 0.62], street: ['newyork_street', 0.42], siren: ['newyork_siren', 0.85], room: [1.7, 0.26, [0.14, 0.24, 0.33]] },
};
const OPEN = { strasse: 1, campo: 1, avenue: 1, canal: 0.7, bridge: 0.45, calle: 0.35, yard: 0.3 };

/** Everything you hear. Recorded air, wings and voices; mechanics and weather are synthesised. Starts on the first gesture. */
export class Sound {
  constructor(base = 'audio/') { this.base = base; this.cache = new Map(); this.beds = {}; this.ready = false; this.muted = false; this.live = 0; this.budget = 0; this.t = 0; this.swell = 0; this.next = 14; this.x = 0; this.y = 0; this.half = 6; }

  /** Must run inside a click, key or touch handler. */
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.held) this.ctx.resume(); return; } const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()), G = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const lim = C.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 14; lim.ratio.value = 5; lim.attack.value = 0.004; lim.release.value = 0.22; lim.connect(C.destination); this.out = G(0, lim); this.out.gain.setTargetAtTime(this.muted ? 0 : 1, C.currentTime, 0.6);
    this.wall = C.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 18000; this.wall.connect(this.out); this.bed = G(1, this.wall); this.fx = G(1, this.out); this.verb = C.createConvolver(); this.wet = G(0.25, this.out); this.verb.connect(this.wet); this.send = G(1, this.verb);
    this.hiss = noise(C, 2.6); this.wind = this.hum(this.hiss, 'bandpass', 420, 0.55); this.gale = this.hum(this.hiss, 'lowpass', 260, 0.4, 0.62); this.fan = this.motor(47, 240); this.winch = this.motor(96, 900); this.ready = true; this.shots(); if (this.name) this.city(this.name);
  }

  hum(buffer, type, f, q, rate = 1) { const C = this.ctx, s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(0, R(0, 2)); return { g, b }; }
  motor(f, cut) { const C = this.ctx, g = C.createGain(), b = C.createBiquadFilter(), O = [1, 2.01, 3.98].map((m, i) => { const o = C.createOscillator(), a = C.createGain(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = f * m; a.gain.value = 0.5 / (i + 1); o.connect(a).connect(b); o.start(); return [o, m]; }); b.type = 'lowpass'; b.frequency.value = cut; g.gain.value = 0; b.connect(g).connect(this.fx); g.connect(this.send); return { g, b, f, tune: (v) => O.forEach(([o, m]) => o.frequency.setTargetAtTime(f * m * v, C.currentTime, 0.12)) }; }

  async load(file) { if (!this.cache.has(file)) this.cache.set(file, fetch(this.base + file).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).catch((e) => { console.warn('Sound missing:', e.message); return null; })); return this.cache.get(file); }
  async shots() { this.meta = await (await fetch(this.base + 'meta.json')).json(); this.sprite = await this.load('shots.flac'); if (this.pending) { const q = this.pending; this.pending = null; this.city(q); } }

  /** Crossfades to another city's air. */
  async city(name) {
    this.name = name; if (!this.ready) return; if (!this.meta) { this.pending = name; return; } const C = this.ctx, K = CITY[name], old = this.beds, now = C.currentTime; this.K = K; this.beds = {}; for (const k in old) { old[k].g.gain.cancelScheduledValues(now); old[k].g.gain.setTargetAtTime(0, now, 0.8); old[k].s.stop(now + 5); }
    this.verb.buffer = impulse(C, ...K.room); this.wet.gain.value = K.room[1]; this.swell = 0; this.next = name === 'venice' ? 5 : 1e9;
    await Promise.all([...['air', 'street', 'bells', 'siren'].filter((k) => K[k]).map((k) => this.loop(k, K[k][0], name)), this.loop('train', 'train', name)]);
  }
  async loop(slot, file, name) { const b = await this.load(file + '.m4a'), m = this.meta.loops[file]; if (!b || !m || this.name !== name || this.beds[slot]) return; const C = this.ctx, s = C.createBufferSource(), f = C.createBiquadFilter(), p = C.createStereoPanner(), g = C.createGain(); s.buffer = b; s.loop = true; s.loopStart = m.start; s.loopEnd = m.end; f.type = 'lowpass'; f.frequency.value = 18000; g.gain.value = 0; s.connect(f).connect(p).connect(g).connect(this.bed); if (slot !== 'air') g.connect(this.send); s.start(0, m.start + (slot === 'siren' || slot === 'train' ? 0 : R(0, m.end - m.start - 1))); this.beds[slot] = { s, f, p, g }; }

  /** Where a sound sits: quieter, duller and to the side the further away it is. */
  place(d, gain, { far = 5, wet = 0.3, cut = 17000 } = {}) {
    const C = this.ctx, g = C.createGain(), f = C.createBiquadFilter(), p = C.createStereoPanner(), dx = d?.x === undefined ? 0 : d.x - this.x, r = Math.hypot(dx * 0.8, (d?.y ?? this.y) - this.y, d?.z ?? 0), k = gain / (1 + (r / far) ** 2); p.pan.value = clamp((dx / (this.half + 1)) * 0.8, -0.85, 0.85); f.type = 'lowpass'; f.frequency.value = Math.max(900, cut / (1 + r * 0.09)); g.gain.value = k; f.connect(p).connect(g).connect(this.fx); if (wet) { const w = C.createGain(); w.gain.value = wet; g.connect(w).connect(this.send); } return k < 0.004 ? null : f;
  }

  shot(kind, d, gain, o = {}) { const S = this.meta?.shots?.[kind]; if (!this.sprite || !S || this.live > 22) return; const to = this.place(d, gain, o); if (!to) return; const [a, l] = o.i === undefined ? pick(S) : S[o.i % S.length], s = this.ctx.createBufferSource(); s.buffer = this.sprite; s.playbackRate.value = (o.rate ?? 1) * R(0.94, 1.07); s.connect(to); this.live++; s.onended = () => this.live--; s.start(this.ctx.currentTime + (o.wait ?? 0), a, l); }

  /** Shaped noise: attack, decay, filter sweep. */
  puff(d, gain, { type = 'bandpass', f0 = 800, f1 = f0, q = 0.8, a = 0.005, l = 0.12, wait = 0, ...o } = {}) { if (this.live > 26) return; const to = this.place(d, gain, o); if (!to) return; const C = this.ctx, t = C.currentTime + wait, s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.hiss; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + a + l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + a); g.gain.setTargetAtTime(0, t + a, l / 3.2); s.connect(b).connect(g).connect(to); this.live++; s.onended = () => this.live--; s.start(t, R(0, 2)); s.stop(t + a + l * 1.6); }
  /** Struck or blown tone. */
  tone(d, gain, f, l, { type = 'sine', to: f1 = f, a = 0.004, wait = 0, ...o } = {}) { const to = this.place(d, gain, o); if (!to) return; const C = this.ctx, t = C.currentTime + wait, s = C.createOscillator(), g = C.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(f1, t + l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + a); g.gain.setTargetAtTime(0, t + a, l / 4); s.connect(g).connect(to); s.start(t); s.stop(t + a + l * 1.5); }

  event(e, d = {}) {
    if (!this.ready || this.held) return; const h = this.hero ?? { x: this.x, y: this.y, z: 0 };
    switch (e) {
      case 'startle': this.alarm(d); for (let i = 0; i < 3; i++) this.shot('burst', { x: d.x - R(0, 3), y: d.y + 2, z: 1 }, 0.62, { wait: 0.12 + i * 0.16 + R(0, 0.08), far: 9 }); break;
      case 'takeoff': this.shot('burst', h, 0.5, { far: 9, rate: 1.05 }); break;
      case 'wing': this.shot('burst', d, d.burst ? 0.5 : 0.34, { far: 6 }); break;
      case 'flush': this.shot('burst', d, 0.55, { far: 7 }); break;
      case 'flap': if (d.who === 'hero') this.shot('flap', d, (d.easy ? 0.15 : 0.3) + 0.08 * (d.weary ?? 0), { far: 9, wet: 0.15, ...(d.weary > 0.1 ? { rate: 1 - 0.13 * d.weary } : {}) }); else if (this.budget > 0) { this.budget--; this.shot('flap', d, 0.2, { far: 4, wet: 0.15 }); } break;
      case 'coo': this.shot(Math.random() < 0.6 ? 'coo' : 'coo2', d, d.who === 'hero' ? 0.5 : 0.34, { far: 5, rate: R(0.92, 1.06) }); break;
      case 'ruffle': this.puff(d, 0.09, { f0: 2600, f1: 1500, q: 0.5, a: 0.06, l: 0.34 }); this.puff(d, 0.06, { f0: 3400, f1: 1800, q: 0.6, a: 0.04, l: 0.2, wait: 0.17 }); break;
      case 'step': this.puff(h, 0.035, { f0: 4200, q: 1.4, a: 0.001, l: 0.022, wet: 0.1 }); break;
      case 'peck': this.puff(d.x === undefined ? h : d, 0.075, { f0: 2300, q: 2.4, a: 0.001, l: 0.026, wet: 0.12 }); break;
      case 'perch': if (Math.random() < 0.7) { this.puff(d, 0.08, { f0: 1500, f1: 700, a: 0.004, l: 0.07 }); this.shot('flap', d, 0.24, { far: 4 }); } break;
      case 'land': { const v = clamp((d.v ?? 2) / 5, 0.25, 1); if (d.thin) this.tone(h, 0.035 * v, 210, 0.5, { type: 'triangle', to: 196, far: 9 }); else this.puff(h, 0.34 * v, { type: 'lowpass', f0: 420, f1: 120, a: 0.002, l: 0.11 }); this.puff(h, 0.05, { f0: 3800, q: 1.2, a: 0.001, l: 0.03 }); this.shot('flap', h, 0.3 * v, { far: 9 }); break; }
      case 'bump': this.puff(h, 0.5, { type: 'lowpass', f0: 340, f1: 90, a: 0.002, l: 0.16 }); this.shot('burst', h, 0.36, { far: 9, rate: 1.12 }); break;
      case 'cloth': { const v = clamp((d.v ?? 4) / 7, 0.35, 1); this.puff(h, 0.75 * v, { type: 'lowpass', f0: 900, f1: 130, a: 0.012, l: 0.34 }); this.puff(h, 0.16 * v, { f0: 2400, f1: 900, q: 0.4, a: 0.02, l: 0.5, wait: 0.05 }); break; }
      case 'rope': for (let i = 0; i < 4; i++) this.tone(h, 0.05, R(260, 420), 0.09, { type: 'sawtooth', to: R(200, 300), wait: i * R(0.05, 0.09), cut: 1800 }); break;
      case 'latch': this.puff(h, 0.4, { f0: 1700, q: 5, a: 0.001, l: 0.05 }); this.tone(h, 0.16, 640, 0.12, { type: 'triangle', to: 520 }); this.puff(h, 0.42, { type: 'lowpass', f0: 700, f1: 200, a: 0.002, l: 0.12, wait: 0.11 }); break;
      case 'breaker': this.puff(d, 0.7, { type: 'lowpass', f0: 1400, f1: 180, a: 0.001, l: 0.14 }); this.tone(d, 0.3, 118, 0.3, { type: 'square', to: 52, cut: 900 }); break;
      case 'winch': this.puff(d, 0.5, { type: 'lowpass', f0: 900, f1: 220, a: 0.002, l: 0.12, far: 9 }); break;
      case 'steam': this.puff(d, 0.32, { type: 'highpass', f0: 1500, f1: 2600, q: 0.3, a: 0.12, l: 1.5, far: 6 }); this.puff(d, 0.25, { type: 'lowpass', f0: 500, f1: 220, a: 0.08, l: 1.1, far: 6 }); break;
      case 'bell': bell(this.ctx, this.place(d, 0.5, { far: 11, wet: 0.8 }), 233, 7); break;
      case 'beep': for (let i = 0; i < 6; i++) this.tone(h, 0.05, 1480, 0.09, { type: 'triangle', wait: i * 0.2, cut: 5000 }); break;
      case 'depart': this.puff(h, 0.3, { type: 'highpass', f0: 1800, f1: 900, a: 0.02, l: 0.5 }); break;
      case 'arrive': [659, 523].forEach((f, i) => this.tone(h, 0.08, f, 1.1, { wait: 0.3 + i * 0.42, far: 12 })); this.puff(h, 0.26, { type: 'highpass', f0: 1200, f1: 2400, a: 0.03, l: 0.5 }); break;
      case 'gust': this.puff(h, 0.42, { type: 'lowpass', f0: 300, f1: 760, q: 0.6, a: 0.5, l: 1.7 }); break;
      case 'return': this.shot('burst', { x: h.x + 5, y: h.y + 1, z: 0 }, 0.4, { far: 8 }); break;
      case 'seed': { // grains rattle on the plate: enamel and tin ring, terracotta knocks
        for (let i = 0; i < 3; i++) this.puff(h, 0.075, { f0: R(2600, 4200), q: 4, a: 0.001, l: 0.018, wait: 0.015 + i * R(0.03, 0.06) }); if (d.loose) break;
        if (d.city === 'venice') this.tone(h, 0.05, R(760, 840), 0.05, { type: 'triangle', to: 610 }); else this.tone(h, d.city === 'berlin' ? 0.03 : 0.022, (d.city === 'berlin' ? 2350 : 3300) * R(0.97, 1.03), 0.16, { type: 'sine', to: d.city === 'berlin' ? 2320 : 3240 }); break; }
      case 'share': for (let i = 0; i < 2; i++) this.puff(d, 0.045, { f0: R(2600, 4200), q: 4, a: 0.001, l: 0.018, wait: 0.015 + i * R(0.03, 0.06) }); break;
      case 'stuck': for (let i = 0; i < 3; i++) this.shot(i % 2 ? 'coo2' : 'coo', d, 0.5, { wait: i * R(0.7, 1), far: 12 }); break;
      case 'home': for (let i = 0; i < 4; i++) this.shot(i % 2 ? 'coo2' : 'coo', { x: h.x + R(-4, 2), y: h.y + R(0, 2), z: R(-1, 1) }, 0.42, { wait: 0.5 + i * R(0.6, 1), far: 7 }); break;
    }
  }

  /** What sends the flock up: a tram bell in Berlin, the campanile in Venice, a siren in New York. */
  alarm(d) {
    const p = { x: d.x - 3, y: d.y, z: 0 }; if (this.name === 'berlin') this.shot('tram', p, 0.8, { wet: 0.6, far: 30, rate: 1 });
    if (this.name === 'venice') { for (let i = 0; i < 3; i++) bell(this.ctx, this.place({ x: d.x + 5, y: d.y + 4, z: 0 }, 0.26, { far: 20, wet: 1.2 }), i % 2 ? 196 : 220, 6, i * 1.35); this.swell = 1; this.next = 46; } if (this.name === 'newyork') this.shot('whoop', p, 0.7, { wet: 0.7, far: 30, rate: 1 });
  }

  update(dt, g) {
    if (!this.ready || !g?.ready || this.held) return; const C = this.ctx, now = C.currentTime, h = g.hero, L = g.L, set = (p, v, k = 0.18) => p.setTargetAtTime(v, now, k); this.t += dt; this.hero = { x: h.x, y: h.y, z: 0 }; this.x = g.T.x; this.y = g.T.y; this.half = g.view.half; this.budget = Math.min(3, this.budget + dt * 11);
    const m = g.stream.module(h.x), sp = h.air ? Math.hypot(h.vx, h.vy) : 0, up = clamp((h.y - L.base(h.x)) / 6, 0, 1), open = OPEN[m?.name] ? OPEN[m.name] * ss(m.x0 - 7, m.x0 + 3, h.x) * ss(m.x1 + 7, m.x1 - 3, h.x) : 0, inside = m?.room ? ss(m.room[0] - 0.6, m.room[0] + 0.6, h.x) * ss(m.room[1] + 0.6, m.room[1] - 0.6, h.x) : 0, K = this.K, B = this.beds; this.open = (this.open ?? 0) + (open - (this.open ?? 0)) * Math.min(1, dt * 1.6);
    set(this.wall.frequency, inside > 0.5 ? 900 : 18000, 0.25); set(this.wind.g.gain, (0.012 + (sp / 9) ** 2 * 0.17 + (h.thin ?? 0) * 0.16) * (1 - inside * 0.6), 0.12); set(this.wind.b.frequency, 300 + sp * 95 + (h.thin ?? 0) * 500); set(this.gale.g.gain, (0.03 + up * 0.05 + (L.gust ?? 0) * 0.5) * (1 - inside), 0.2);
    if (K && B.air) set(B.air.g.gain, K.air[1] * (0.85 - this.open * 0.2 + up * 0.15), 0.7); if (K && B.street) { set(B.street.g.gain, K.street[1] * (0.3 + this.open * 1.15) * (1 - up * 0.3), 0.6); set(B.street.f.frequency, 1500 + this.open * 9000, 0.6); }
    if (B.bells) { this.next -= dt; if (this.next < 0) { this.swell = this.swell ? 0 : 1; this.next = this.swell ? R(26, 40) : R(18, 34); } set(B.bells.g.gain, K.bells[1] * (this.swell ? 1 : 0.12), this.swell ? 3 : 5); }
    if (B.siren) { const s = L.siren, r = s ? Math.hypot((s.x - this.x) * 0.75, 12) : 1e3; set(B.siren.g.gain, s ? (K.siren[1] * 1.5) / (1 + (r / 21) ** 2.2) : 0, s ? 0.25 : 0.9); if (s) { B.siren.p.pan.setTargetAtTime(clamp((s.x - this.x) / 24, -0.9, 0.9), now, 0.1); set(B.siren.f.frequency, 9000 / (1 + (r / 26) ** 2)); B.siren.s.playbackRate.setTargetAtTime(1 + clamp(((this.x - s.x) * s.d) / 40, -1, 1) * 0.035, now, 0.3); } }
    if (B.train) { const q = L.train, v = q ? Math.abs(q.v) : 0; set(B.train.g.gain, q ? Math.min(1, v / 5) * 0.75 : 0, 0.3); if (q) { set(B.train.s.playbackRate, 0.62 + v * 0.055, 0.3); B.train.p.pan.setTargetAtTime(clamp((q.x - this.x) / 16, -0.7, 0.7), now, 0.2); } }
    const f = L.fan ?? 0, w = L.winch ?? 0; set(this.fan.g.gain, f * 0.2); if (f) this.fan.tune(0.35 + f * 0.65); set(this.winch.g.gain, Math.min(1, w) * 0.075); if (w) this.winch.tune(0.7 + w * 0.12); L.fan = 0; L.winch = 0;
  }

  /** Hold everything while paused or in the background. */
  pause(v) { this.held = v; if (!this.ctx) return; if (v) this.ctx.suspend(); else this.ctx.resume(); }
  mute(v = !this.muted) { this.muted = v; if (this.ctx) this.out.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, 0.12); return v; }
}
