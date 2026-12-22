import { clamp, damp, lerp, ss } from '../birds/actor.js';

const R = 0.17, CY = 0.19;

/**
 * The player's bird. Lift comes in short breaths: flapping spends it, gliding, warm air and perches give it back.
 * `fed` is the long game: flying burns seeds. Below a third the bird tires: slower, less climb, longer to catch its breath, but never too weak to cross what is in the way.
 */
export class Flight {
  constructor(actor, level, say) { this.a = actor; this.L = level; this.say = say; this.vx = 0; this.vy = 0; this.x = 0; this.y = 0; this.air = false; this.breath = 1; this.g = null; this.safe = { x: 0, y: 0 }; this.lock = 0; this.held = false; this.t = 0; this.fed = 1; this.weary = 0; this.seat = null; this.light = false; this.easy = true; this.caught = 0; }

  place(x, y, face = 1) { this.x = x; this.y = y; this.vx = this.vy = 0; this.air = false; this.a.face = face; this.a.yaw = face * 1.5; this.g = this.L.ground(x, y - 0.3, y + 0.05); if (this.g) { this.y = this.g.y; this.safe = { x, y: this.y }; } else this.air = true; this.a.air = this.air ? 1 : 0; this.sync(0.016); }

  leave(vy) { this.air = true; this.vy = vy; if (this.g?.ref) { this.vx += this.g.ref.vx ?? 0; if (this.g.ref.load !== undefined) this.g.ref.load = 0; } this.g = null; this.lock = 0.16; }

  land(g) { const v = -this.vy; this.air = false; this.g = g; this.y = g.y; this.vy = 0; this.vx = clamp((this.vx - (g.ref.vx ?? 0)) * 0.35, -1.6, 1.6); this.a.squash = clamp(v / 3, 0.35, 1.3); this.say('land', { v, thin: g.grip > 0, ref: g.ref }); g.ref.landed?.(); }

  update(dt, I) {
    const L = this.L, A = this.a; this.t += dt; this.lock -= dt; const f = L.flow(this.x, this.y + CY, this.t); this.lift = f.lift; this.push = f.push; let flap = 0, dive = 0, flare = 0; const w = (this.weary = ss(0.36, 0.04, this.fed));
    if (Math.abs(I.x) > 0.15) A.face = Math.sign(I.x);
    if (this.air) {
      const quick = I.down ? 9.2 : 6.6 - 1.2 * w, want = I.x * quick; this.vx = damp(this.vx, want, Math.abs(I.x) > 0.1 ? (Math.sign(want) === Math.sign(this.vx) ? 2.6 : 4.2) : 1.55, dt); this.vx += f.push * dt * (I.down ? 1.1 : 2.3);
      const gl = ss(0.6, 5.2, Math.abs(this.vx)), tired = this.breath <= 0.001; const over = this.y - (L.cap ?? 1e9), thin = (this.thin = ss(-0.95, 0.3, over)); let vyT = lerp(-3.7, this.light ? -0.7 : -1.05, gl) - thin * 0.9, k = 2.9;
      // scrambling up a sheet is slow, but it does not wear the bird out
      if (I.up) { flap = tired ? 0.75 : 1; vyT = tired ? -0.55 - thin : lerp(3.75 - 0.8 * w, -0.5, thin); k = 6.2; this.breath = Math.max(0, this.breath - dt * (f.lift > 1 ? 0 : 0.44 * (1 + thin) * (this.caught ? 0.3 : 1))); if (!this.held && !tired) this.vy = Math.max(this.vy, 0.4) + 1.15 * (1 - thin); } else if (I.down) { dive = 1; vyT = -9; k = 2.5; } else this.breath = Math.min(1, this.breath + dt * (0.3 - 0.11 * w));
      if (f.lift > 0.5) { vyT = Math.max(vyT, I.down ? -3 : -1) + f.lift * (I.down ? 0.4 : 1); k = 4; this.breath = Math.min(1, this.breath + dt * 1.2); }
      if (over > 0) this.vy -= Math.min(9, over * 11) * dt; this.vy = damp(this.vy, vyT, k, dt); const y0 = this.y, px = this.x; this.x += this.vx * dt; this.y += this.vy * dt; const caught = (this.caught = this.drape(dt, px, I.up && !tired)); if (caught) { flap = 1; A.effort = 1.4; }
      const q = { x: this.x, y: this.y + CY }, h = L.collide(q, R), slow = Math.abs(this.vx) < 3.9 || I.down;
      if (h) {
        this.x = q.x; this.y = q.y - CY; const vn = this.vx * h.nx + this.vy * h.ny;
        if (h.ny > 0.6 && this.vy <= 0.6) { const g = L.ground(this.x, this.y - 0.35, this.y + 0.35, false); if (g && this.lock < 0) this.land(g); }
        else if (vn < 0) { this.vx -= vn * h.nx * (vn < -2.6 ? 1.45 : 1); this.vy -= vn * h.ny * (vn < -2.6 ? 1.3 : 1); if (vn < -2.6) { A.bump = 1; this.vy += 1.1; this.say('bump', { v: -vn }); } }
      }
      if (this.air && this.vy <= 0.2 && slow && this.lock < 0 && !(I.up && !tired)) { const g = L.ground(this.x, this.y - 0.03, Math.max(y0, this.y) + 0.06); if (g) this.land(g); }
      const near = !dive && this.vy < 0.6 && slow ? L.ground(this.x + this.vx * 0.16, this.y - 0.85, this.y + 0.1) : null; if (near) flare = ss(0.85, 0.1, this.y - near.y);
      if (this.vy < 0.2 && f.lift > 1 && !I.up) flap = 0; else if (!I.up && !dive && gl < 0.35 && !near) flap = 0.55; if (flare > 0.3) flap = Math.max(flap, 0.75);
      // pigeons hardly ever just glide: easy wingbeats in bursts while under way, a short glide in between
      const easy = !I.up && !dive && !near && f.lift < 1 && gl > 0.35 && Math.abs(I.x) > 0.3 && this.vy > -2.4; this.easy = easy || !I.up; this.light = easy && Math.sin(this.t * 2.1) > -0.4; if (this.light) flap = Math.max(flap, 0.74);
      if (f.lift < 1) this.fed = Math.max(0, this.fed - dt * (0.005 + flap * (I.up && !caught ? 0.024 : 0.007))); // a full bird lasts about one run from loft to loft
    } else {
      this.thin = 0; const g = this.g, vx0 = g.ref.vx ?? 0, vy0 = g.ref.vy ?? 0; this.breath = Math.min(1, this.breath + dt * 2.2); if (this.fed < 0.18) this.fed += dt * 0.012; const go = !I.x && this.seat !== null ? clamp((this.seat - this.x) * 6, -0.8, 0.8) : 0, tgt = (I.x * 1.35 + go) * (A.act === 'peck' ? 0 : 1); if (Math.abs(go) > 0.25) A.face = Math.sign(go); this.vx = damp(this.vx, tgt, 11, dt); if (Math.abs(I.x) > 0.1 && A.act !== 'peck') A.act = 'idle';
      this.drape(dt, this.x, false); const push = Math.abs(f.push) > 6 && !g.ref.sheltered && !(g.grip > 0) ? f.push * 0.12 : 0; let nx = this.x + (this.vx + vx0 + push) * dt; this.y += vy0 * dt; const q = { x: nx, y: this.y + CY + 0.04 }; L.collide(q, R - 0.02); nx = q.x;
      const n = L.ground(nx, this.y - 0.16, this.y + 0.2); if (n) { if (this.g.ref !== n.ref && this.g.ref.load !== undefined) this.g.ref.load = 0; this.g = n; this.x = nx; this.y = n.y; if (n.ref.load !== undefined) n.ref.load = 1; if (!n.ref.vx && !n.ref.vy && !n.ref.unsafe) this.safe = { x: this.x, y: this.y }; } else { this.x = nx; this.leave(-0.2); }
      if (I.up && !this.held && this.g) { this.leave(3.1); this.vx += I.x * 1.2; this.breath = 1; this.say('takeoff'); flap = 1; }
      else if (f.lift > 2.5 && this.g) { this.leave(1.5); }
      if ((I.act || I.down) && this.g && A.act !== 'peck') A.play('peck');
    }
    this.held = I.up;
    A.air = damp(A.air, this.air ? 1 : 0, this.air ? 16 : 12, dt); A.flapping = damp(A.flapping, flap, 12, dt); A.dive = damp(A.dive, dive * ss(-1, -4, this.vy), 7, dt); A.flare = damp(A.flare, this.air ? flare : 0, 13, dt); A.weary = damp(A.weary, w, 1.6, dt); A.effort = damp(A.effort, 0.75 + (I.up ? 0.5 : 0) - (this.breath < 0.15 ? 0.25 : 0), 5, dt); A.bank = this.vx * 0.022 + f.push * 0.02;
    this.sync(dt);
  }

  /** Flying into washing: the sheet gives, holds you for a beat, then throws you back. Flap and you climb over the top. */
  drape(dt, x0, up) {
    let caught = 0;
    for (const c of this.L.cloths) {
      if (Math.abs(this.x - c.x) > 1.6 || this.y + 0.36 < c.y0 || this.y + 0.04 > c.y1) { c.held = false; c.side = 0; continue; }
      const side = c.side || Math.sign(x0 - c.x) || -1, depth = R + 0.1 - (this.x - c.x) * side; if (depth <= 0) { c.held = false; c.side = 0; continue; }
      const v = -this.vx * side; if (!c.held) { c.held = true; c.side = side; if (v > 1.5) { this.a.bump = 1; this.say('cloth', { v, x: c.x, y: this.y }); } }
      const d = Math.min(depth, 0.85); c.press = -side * d; c.v = clamp((c.y1 - this.y - 0.2) / (c.y1 - c.y0), 0.06, 0.96); this.vx = damp(this.vx, side * (0.5 + d * 4.6), 5.5, dt); if (depth > 0.85) { this.x = c.x + side * (R + 0.1 - 0.85); if (this.vx * side < 0) this.vx = 0; } if (this.air) this.vy = damp(this.vy, up ? 2.9 : -1.2, 6, dt); caught = d;
    }
    return caught;
  }

  sync(dt) { const A = this.a; A.pos.set(this.x, this.y, 0); A.vel.set(this.air ? this.vx : this.vx, this.air ? this.vy : 0, 0); A.slope = Math.atan(this.g?.m ?? 0); A.perch = this.g?.grip ?? 0; A.busy = Math.abs(this.vx) > 0.1; A.update(dt); }
}
