/** Plays the game with the same three inputs a person has. Proves each block can be crossed and logs how long it took. */
const land0 = (l) => !!l;
export function makePilot() {
  let mod = null, gi = 0, t0 = 0, best = 0, stuck = 0, lost = 0, block = 0, jam = 0, jamY = 0, retreat = 0, tired = false; const log = [], K = new Set();
  const press = (I, k, on) => { if (on) I.keys.add(k); else I.keys.delete(k); };
  const pilot = (g, dt) => {
    const h = g.hero, L = g.L, I = g.input; if (g.state === 'loft' || g.state === 'home') { for (const k of ['l', 'r', 'u', 'd']) I.keys.delete(k); return; }
    const m = g.stream.module(h.x), next = g.stream.plan[g.stream.plan.indexOf(m) + 1];
    if (m !== mod && m) { if (mod && !(mod.guide && gi < mod.guide.length)) log.push(`${mod.name} ${(g.time - t0).toFixed(1)}s`); if (!(mod?.guide && gi < mod.guide.length && m.x0 < mod.x0)) { mod = m; gi = 0; t0 = g.time; } }
    let tx, ty, land = false, G = mod?.guide; const nextG = !G && next?.guide && next.x0 - h.x < 3 ? next : null; if (nextG) { mod = nextG; G = mod.guide; gi = 0; }
    if (G && gi < G.length) { const val = (q) => (typeof q === 'function' ? q() : q), far = Math.abs(val(G[gi][0]) - h.x); lost = far > 7.5 ? lost + dt : 0; if (lost > 2.5) { lost = 0; let b = 1e9; G.forEach(([gx, gy], i) => { const d = Math.hypot(val(gx) - h.x, val(gy) - h.y); if (i <= gi && d < b) { b = d; gi = i; } }); } const past = () => { const [ax, ay] = [val(G[gi][0]), val(G[gi][1])], [bx, by] = [val(G[gi + 1][0]), val(G[gi + 1][1])], ux = bx - ax, uy = by - ay, l = Math.hypot(ux, uy) || 1, px = h.x - ax, py = h.y - ay; return (px * ux + py * uy) / l > 0.1 && Math.abs(px * uy - py * ux) / l < 1.3; }; while (gi < G.length - 1 && !G[gi][3] && past()) gi++; const [x, y, until, l] = [val(G[gi][0]), val(G[gi][1]), G[gi][3], G[gi][2]]; tx = x; ty = land0(l) || Math.abs(x - h.x) < 0.9 ? y : Math.max(y, L.hurdle(Math.min(h.x, x) - 0.2, Math.min(Math.max(h.x, x), h.x + 2.6), h.y) + 0.65); land = !!l; if (until === 'rest' ? !h.air && h.breath > 0.95 && Math.abs(h.x - x) < 1 && Math.abs(h.y - y) < 0.6 : until ? until() : Math.hypot(h.x - x, h.y - y) < 0.75) gi++; }
    else { const home = L.homes.find((q) => q.leg > g.leg && q.x0 - h.x < 16); if (home) { tx = home.start.x; land = Math.abs(h.x - tx) < 1.2; ty = land ? home.start.y : Math.max(home.start.y + 0.9, L.hurdle(h.x - 0.3, Math.min(tx - 0.6, h.x + 3.2), h.y) + 0.8); } else { tx = h.x + 5; ty = Math.min(Math.max(L.hurdle(h.x - 0.3, h.x + 3.6, h.y) + 0.7, L.base(h.x) + 1.1), L.ceiling(h.x + 0.6) - 0.35); } }
    if (h.fed < 0.45) pilot.hungry = true; if (h.fed > 0.9) pilot.hungry = false; const dish = pilot.hungry && !pilot.fast && !(G && gi < G.length) ? L.feeds.find((f) => f.left > 0 && !f.home && !(f.tries > 8) && f.x > h.x - 1.2 && f.x < h.x + 7) : null; if (dish) { dish.tries = (dish.tries ?? 0) + dt; tx = dish.x - 0.3; land = Math.abs(h.x - tx) < 1.3; ty = land ? dish.y : Math.max(dish.y + 0.9, L.hurdle(h.x - 0.3, Math.max(h.x, tx), h.y) + 0.7); if (!h.air && Math.abs(h.y - dish.y) < 0.3 && Math.abs(h.x - dish.x) < 0.9) { for (const k of ['l', 'r', 'u', 'd']) I.keys.delete(k); best = Math.max(best, h.x); stuck = 0; pilot.stuck = 0; pilot.at = 'eating'; return; } }
    const dx = tx - h.x, dy = ty - h.y; const wall = L.solids.some((s) => s.on && s.x0 < h.x + Math.sign(dx) * 1.5 && s.x1 > h.x + Math.sign(dx) * 0.2 && s.y1 > h.y - 0.05 && s.y0 < h.y + 0.45 && !(G && gi < G.length));
    const brake = Math.abs(dx) < 0.25 + Math.abs(h.vx) * 0.28 && Math.sign(h.vx) === Math.sign(dx); let r = dx > 0.12, l = dx < -0.12; if (brake || (land && Math.abs(dx) < 0.3)) r = l = false; if (wall && dy > 0.2) r = l = false;
    press(I, 'r', r); press(I, 'l', l); press(I, 'd', false); const up = land && Math.abs(dx) < 0.45 ? false : dy > (h.vy > 0 ? 0.25 : -0.15); block = !h.air && (r || l) && Math.abs(h.vx) < 0.12 ? block + dt : Math.max(0, block - dt * 0.4); if (block > 1.5) { block = 0; retreat = 0.9; } if (land && !h.air && dy > 0.5 && Math.abs(dx) < 0.6 && retreat < -0.5) { press(I, 'u', false); retreat = 0.9; } if (!jam || Math.abs(h.y - jamY) > 0.7) { jam = 0; jamY = h.y; } jam = h.air && (r || l) && Math.abs(h.vx) < 0.2 ? jam + dt : 0; if (jam > 2.6) { jam = 0; retreat = 1; if (G) gi = Math.max(0, gi - 1); } retreat -= dt; if (retreat > 0) { press(I, 'l', r || dy > 0.5); press(I, 'r', false); } if (h.breath < 0.03) tired = true; if (h.breath > 0.55) tired = false; press(I, 'u', (up || block > 0.4) && !tired && !(I.keys.has('u') && !h.air && h.held));
    if (h.x > best + 0.5) { best = h.x; stuck = 0; } else stuck += dt; pilot.stuck = stuck; pilot.at = `${mod?.name} gi=${gi} h=(${h.x.toFixed(1)},${h.y.toFixed(1)}) t=(${tx.toFixed(1)},${ty.toFixed(1)}) air=${h.air} br=${h.breath.toFixed(2)}`; pilot.log = log; pilot.keys = K;
  };
  return pilot;
}

/** Tries to skip the game: forward and up, always, landing only when it has no breath left. */
export function makeCheat() {
  let best = 0, stuck = 0, rest = 0; const log = [];
  const pilot = (g, dt) => {
    const h = g.hero, K = g.input.keys; K.clear(); if (g.state === 'loft' || g.state === 'home') return;
    K.add('r'); if (h.breath < 0.03) rest = 0.9; rest -= dt; if (rest <= 0 && !(h.held && !h.air)) K.add('u');
    if (h.x > best + 0.5) { best = h.x; stuck = 0; } else stuck += dt; pilot.stuck = stuck; pilot.at = `${g.stream.module(h.x)?.name} x=${h.x.toFixed(1)}`; pilot.log = log;
  };
  return pilot;
}

/** People who do not play like the autopilot: `idle` never moves, `slow` dawdles, `wild` mashes keys, `tap` holds right and taps flap: a first try. */
export function makePerson(kind) {
  let t = 0, next = 0; const good = makePilot(), p = (g, dt) => {
    const K = g.input.keys; t += dt; if (kind === 'idle') { K.clear(); return; }
    if (kind === 'slow') { if (t % 7 < 3.2) good(g, dt); else K.clear(); p.at = good.at; p.stuck = good.stuck; return; }
    if (kind === 'tap') { K.clear(); if (g.state !== 'chase') return; K.add('r'); if (t % 0.95 < 0.52) K.add('u'); const x = g.hero.x; if (x > (p.best ?? 0) + 0.5) { p.best = x; p.stuck = 0; } else p.stuck += dt; p.at = `${g.stream.module(x)?.name} +${(x - (g.stream.module(x)?.x0 ?? 0)).toFixed(1)} y=${g.hero.y.toFixed(1)} breath=${g.hero.breath.toFixed(2)}`; return; }
    if (t > next) { next = t + 0.1 + Math.random() * 0.9; K.clear(); const r = Math.random(); if (r < 0.62) K.add('r'); else if (r < 0.8) K.add('l'); if (Math.random() < 0.6) K.add('u'); else if (Math.random() < 0.3) K.add('d'); }
  };
  p.stuck = 0; p.at = kind; p.log = []; return p;
}

/** Counts the hero's own pixels in the tag buffer: tells when something in the foreground hides the bird. */
function watcher(g) {
  const V = g.T.constructor, seen = [], half = (h) => { const e = (h >> 10) & 31, f = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : (f / 1024) * 2 ** -14); };
  return { seen, look() {
    const h = g.hero, rt = g.pipe.main, v = new V(h.x, h.y + 0.2, 0).project(g.cam), px = (rt.height / 2) * g.cam.projectionMatrix.elements[5] / g.cam.position.distanceTo(h.a.pos), R = Math.ceil(px * 0.62), cx = (v.x * 0.5 + 0.5) * rt.width, cy = (v.y * 0.5 + 0.5) * rt.height, x = Math.max(0, Math.round(cx - R)), y = Math.max(0, Math.round(cy - R)), w = Math.min(rt.width - x, 2 * R), t = Math.min(rt.height - y, 2 * R); if (w < 4 || t < 4) return;
    const b = new Uint16Array(w * t * 4); g.r.readRenderTargetPixels(rt, x, y, w, t, b, undefined, 1); let n = 0; for (let i = 3; i < b.length; i += 4) { const q = half(b[i]); if (q < -0.6 && q > -1.55) n++; } const m = g.stream.module(h.x); seen.push([n / (px * px), `${m?.name}${h.air ? '' : ' ground'}`, +(h.x - (m?.x0 ?? 0)).toFixed(1), g.time, h.x]);
  }, report() {
    const med = (air) => { const a = seen.filter((s) => s[1].endsWith('ground') !== air).map((s) => s[0]).sort((p, q) => p - q); return a[Math.floor(a.length * 0.6)] ?? 1; }, A = med(true), B = med(false), per = {}; let run = 0, from = 0, worst = [0]; for (const s of seen) { const vis = s[0] / (s[1].endsWith('ground') ? B : A), bad = vis < 0.22; const p = (per[s[1]] ??= [0, 0, []]); p[1]++; if (bad) { p[0]++; p[2].push(s[2]); if (!run) from = s[3]; run++; if (s[3] - from > worst[0]) worst = [+(s[3] - from).toFixed(1), s[1], s[2], +s[4].toFixed(1)]; } else run = 0; }
    return { samples: seen.length, hidden: `${((100 * seen.filter((s) => s[0] / (s[1].endsWith('ground') ? B : A) < 0.22).length) / Math.max(1, seen.length)).toFixed(1)}%`, longest: worst, where: Object.fromEntries(Object.entries(per).filter(([, p]) => p[0]).map(([k, p]) => [k, `${Math.round((100 * p[0]) / p[1])}% at ${[...new Set(p[2].map((q) => Math.round(q)))].slice(0, 9).join(',')} m`])) };
  } };
}

/** Follows every meal: who joined, when, and whether the dish only ever lost what the player took. */
function host(g, S) {
  const M = new Map(), at = (x, y) => g.L.feeds.filter((f) => Math.abs(f.y - y) < 0.7).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0], meal = (f) => { if (!M.has(f)) M.set(f, { block: g.stream.module(f.x)?.name, loose: !!f.loose, home: !!f.home, left: f.left, bites: 0, first: 0, last: 0, friends: new Set(), locals: new Set(), picks: [], close: 9 }); return M.get(f); };
  return {
    hear(e, d) { if (e === 'seed') { const m = meal(at(d.x, d.y)); if (!m.bites) m.left = Math.max(m.left, d.left + 1); m.bites++; m.first ||= S.game; m.last = S.game; } if (e === 'share') meal(at(d.x, d.y)).picks.push(S.game); },
    look() { const G = g.company.guests; for (const o of G) { const m = meal(o.guest.f), p = o.a.pos; (o.st === undefined ? m.locals : m.friends).add(o); if (o.guest.there) for (const q of [g.hero.a, ...G.filter((r) => r !== o && r.guest.there).map((r) => r.a)]) if (q.air < 0.2) { const c = Math.hypot(p.x - q.pos.x, p.z - q.pos.z); if (c < m.close) { m.close = c; m.who = `${o.st === undefined ? 'local' : 'friend'}-${q === g.hero.a ? 'hero' : 'guest'}${m.loose ? ' loose' : ''}`; } } } },
    report() { const all = [...M].filter(([, m]) => m.bites && !m.home), list = all.filter(([, m]) => m.bites > 2), avg = (f) => +(list.reduce((s, q) => s + f(q[1]), 0) / Math.max(1, list.length)).toFixed(1), during = (m) => m.picks.filter((t) => t > m.first - 0.5 && t < m.last + 0.5).length, n = (m) => m.friends.size + m.locals.size; return { meals: list.length, alone: list.filter(([, m]) => !m.picks.length).map(([f, m]) => `${m.block} ${f.x.toFixed(0)}`), guests: [0, 1, 2, 3].map((k) => list.filter(([, m]) => n(m) === k).length), flewIn: avg((m) => m.friends.size), wereThere: avg((m) => m.locals.size), mealSeconds: avg((m) => m.last - m.first), firstPick: avg((m) => (m.picks[0] ?? m.last) - m.first), picksWhileEating: avg(during), picksAfter: avg((m) => m.picks.length - during(m)), closest: list.map(([f, m]) => [+m.close.toFixed(2), m.who, `${m.block} ${f.x.toFixed(0)}`]).sort((a, b) => a[0] - b[0]).slice(0, 3), taken: all.reduce((s, [f, m]) => s + m.left - f.left - m.bites, 0) }; },
  };
}

/** Plays at several times real speed (rendering only the last sub-step) and reports what a tester would want to know. */
export function soak(g, { speed = 4, draw = true, cheat = false, person = '', starve = false, hungry = false, watch = false } = {}) {
  const pilot = cheat ? makeCheat() : person ? makePerson(person) : makePilot(), step = g.step.bind(g), V = g.T.constructor, S = { checked: 0, blocked: new Set(), per: {}, near: [], game: 0, chase: 0, seen: 0, leadSum: 0, falls: 0, high: 0, highSum: 0, capped: 0, air: 0, stuckMax: 0, stuckAt: '', sheets: {}, legs: 0, events: {}, slow: 0, frames: 0 }, on = g.on; let falling = false;
  const T = host(g, S); g.on = (e, d) => { S.events[e] = (S.events[e] ?? 0) + 1; T.hear(e, d); on(e, d); };
  const px = (x, y, z) => { const v = new V(x, y, z).project(g.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
  // where the player's own bird sits in the picture, every single frame: -1..1, beyond that it is out of view
  const F = { n: 0, out: 0, edge: 0, x: [], y: [], worst: 0, at: '', run: 0, longest: 0 };
  const W = watch && draw ? watcher(g) : null, E = { low: 0, n: 0, sum: 0, min: 1 }; const frame = (h) => { g.cam.updateMatrixWorld(); g.cam.updateProjectionMatrix(); const v = new V(h.x, h.y + 0.22, 0).project(g.cam), m = Math.max(Math.abs(v.x), Math.abs(v.y)); if (g.falling || g.fade < 0.5) return; F.n++; if (m > 1) { F.out++; F.run++; F.longest = Math.max(F.longest, F.run); } else F.run = 0; if (m > 0.8) F.edge++; if (m > F.worst) { F.worst = m; F.at = `${g.stream.module(h.x)?.name} ${g.state} x=${v.x.toFixed(2)} y=${v.y.toFixed(2)}`; } if (F.n % 20 === 0) { F.x.push(v.x); F.y.push(v.y); } };
  const tick = (dt) => {
    for (let i = 0; i < speed; i++) { g.step = draw && i === speed - 1 ? step : () => {}; if (starve) g.hero.fed = 0; if (hungry && g.hero.air) g.hero.fed = Math.min(0.42, g.hero.fed); g.update(1 / 60); pilot(g, 1 / 60); E.n++; E.sum += g.hero.fed; E.min = Math.min(E.min, g.hero.fed); if (g.hero.fed < 0.3) E.low++; S.game += 1 / 60; const q = g.hero; frame(q); T.look(); if (q.air && g.state === 'chase') { const u = q.y - g.L.base(q.x); S.air++; S.highSum += u; S.high = Math.max(S.high, q.y - g.L.cap); if (q.thin > 0.5) S.capped++; } }
    g.cam.updateMatrixWorld(); if (W && S.frames % 2 === 0 && g.fade > 0.9) W.look(); S.frames++; if (dt > 0.034) S.slow++; const h = g.hero;
    if (g.falling && !falling) S.falls++; falling = g.falling; S.legs = g.leg; if (S.frames % 30 === 0) for (const s of g.L.solids) if (s.on && !s.wall && s.y1 > g.L.base(s.x0) + 0.5 && s.y1 < g.L.base(s.x0) + 6.5) { S.checked++; for (const x of [s.x0 - 0.4, (s.x0 + s.x1) / 2]) if (g.L.ceiling(x) < s.y1 + 0.5) S.blocked.add(`${g.stream.module(x)?.name}@${s.x0.toFixed(0)}`); } if (pilot.stuck > S.stuckMax) { S.stuckMax = pilot.stuck; S.stuckAt = pilot.at; }
    if (g.state === 'chase') { S.chase++; S.leadSum += g.chase.lead ?? 0; const M = (S.per[g.stream.module(h.x)?.name] ??= [0, 0]); M[1]++; S.near.push(g.chase.near); if (g.chase.b.some((o) => { const p = px(o.a.pos.x, o.a.pos.y + 0.3, o.a.pos.z); return p[0] > 0 && p[0] < innerWidth && p[1] > 0 && p[1] < innerHeight; })) { S.seen++; M[0]++; } }
    for (const c of g.L.cloths) { const d = c.x - h.x; if (d > 1.4 && d < 3.6) { const D = c.dir ?? [-0.387, -0.922], a = px(c.x - D[0] * 1.2, c.y1, -D[1] * 1.2), b = px(c.x + D[0] * 1.2, c.y1, D[1] * 1.2), k = c.x.toFixed(0), w = Math.abs(a[0] - b[0]); const q = (S.sheets[k] ??= { min: 1e9, max: 0 }); q.min = Math.min(q.min, Math.round(w)); q.max = Math.max(q.max, Math.round(w)); } }
  };
  const pc = (a, f) => +([...a].sort((p, q) => p - q)[Math.floor(f * (a.length - 1))] ?? 0).toFixed(2);
  return { tick, S, F, pilot, watch: W, meals: T.report, food: () => ({ mean: +(E.sum / Math.max(1, E.n)).toFixed(2), min: +E.min.toFixed(2), tired: `${Math.round((100 * E.low) / Math.max(1, E.n))}%`, bites: S.events.seed ?? 0, metresPerLegSecond: +((g.hero.x - g.origin) / Math.max(1, S.game)).toFixed(2) }), framing: () => ({ window: `${innerWidth}x${innerHeight}`, outOfFrame: `${((100 * F.out) / Math.max(1, F.n)).toFixed(1)}%`, longestSec: +(F.longest / 60).toFixed(1), nearEdge: `${((100 * F.edge) / Math.max(1, F.n)).toFixed(1)}%`, worst: `${F.worst.toFixed(2)} ${F.at}`, x: [pc(F.x, 0.02), pc(F.x, 0.5), pc(F.x, 0.98)], y: [pc(F.y, 0.02), pc(F.y, 0.5), pc(F.y, 0.98)] }), report: () => ({ gameSeconds: Math.round(S.game), legs: S.legs, x: Math.round(g.hero.x), falls: S.falls, ceilingChecks: S.checked, blockedByCeiling: [...S.blocked], overCeilingMax: +S.high.toFixed(2), meanHeight: +(S.highSum / Math.max(1, S.air)).toFixed(1), atCeiling: `${Math.round((100 * S.capped) / Math.max(1, S.air))}%`, bumps: S.events.bump ?? 0, cloths: S.events.cloth ?? 0, stuckMax: +S.stuckMax.toFixed(1), stuckAt: S.stuckMax > 12 ? S.stuckAt : '', flockOnScreen: `${Math.round((100 * S.seen) / Math.max(1, S.chase))}%`, seenIn: Object.fromEntries(Object.entries(S.per).map(([k, [a, b]]) => [k, Math.round((100 * a) / b)])), returns: S.events.return ?? 0, nearest: (() => { const n = [...S.near].sort((a, b) => a - b), q = (f) => +(n[Math.floor(f * (n.length - 1))] ?? 0).toFixed(1); return [q(0.1), q(0.5), q(0.9)]; })(), meanLead: +(S.leadSum / Math.max(1, S.chase)).toFixed(1), slowFrames: `${S.slow}/${S.frames}`, solved: pilot.log, sheets: Object.values(S.sheets), geometries: g.r.info.memory.geometries, textures: g.r.info.memory.textures, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), liveBlocks: g.stream.plan.filter((m) => m.state === 'live').length }) };
}

/** Fast-forwards the game logic (no drawing) until the bird is `dx` metres into the next block of that name, then hands over to real time. */
export async function jump(g, name, dx = 4, limit = 240) {
  const pilot = (g.devPilot ??= makePilot()), step = g.step; g.step = () => {}; let i = 0, ok = false; g.mode = 'play'; const from = g.hero.x;
  for (; i < limit * 60; i++) { g.update(1 / 60); pilot(g, 1 / 60); const m = g.stream.module(g.hero.x); if (m?.name === name && m.leg > 0 && g.hero.x > m.x0 + dx && g.hero.x > from - 1) { ok = true; break; } if (i % 90 === 0) await new Promise((r) => setTimeout(r)); }
  g.step = step; g.pipe.resetFrames = 3; g.farX = 1e9; window.pilot = pilot; return ok;
}
