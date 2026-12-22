/** Keyboard, touch, gamepad and pointer, reduced to one intent: x, up, down, peck. */
export class Input {
  constructor(el) {
    this.keys = new Set(); this.x = 0; this.up = false; this.down = false; this.act = false; this.mx = 0; this.my = 0; this.touch = null; this.any = false; this.listeners = {};
    const map = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', Space: 'u', ArrowDown: 'd', KeyS: 'd', KeyE: 'e', Enter: 'e' };
    const live = () => !document.body.dataset.menu;
    addEventListener('keydown', (e) => { if (map[e.code] && live() && !e.target.closest?.('button')) { if (!e.repeat) { this.keys.add(map[e.code]); this.any = true; if (map[e.code] === 'e') this.tap = true; } e.preventDefault(); } if (e.code === 'Escape' && !e.repeat) this.listeners.pause?.(); if (e.code === 'KeyM' && !e.repeat) this.listeners.mute?.(); });
    addEventListener('keyup', (e) => { if (map[e.code]) this.keys.delete(map[e.code]); });
    addEventListener('blur', () => { this.keys.clear(); this.touch = null; });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { this.mx = (e.clientX / innerWidth) * 2 - 1; this.my = (e.clientY / innerHeight) * 2 - 1; } });
    const t = (e) => { if (e.pointerType === 'mouse' || !live()) return; this.any = true; e.preventDefault(); const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; if (e.clientX < innerWidth * 0.45) this.touch = { ...this.touch, stick: p }; else this.touch = { ...this.touch, wing: p, t: performance.now() }; };
    const m = (e) => { for (const k of ['stick', 'wing']) if (this.touch?.[k]?.id === e.pointerId) { this.touch[k].x = e.clientX; this.touch[k].y = e.clientY; } };
    const u = (e) => { for (const k of ['stick', 'wing']) if (this.touch?.[k]?.id === e.pointerId) { if (k === 'wing' && performance.now() - this.touch.t < 180) this.tap = true; this.touch[k] = null; } };
    el.addEventListener('pointerdown', t, { passive: false }); addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
  }

  on(k, f) { this.listeners[k] = f; }

  poll() {
    const K = this.keys; let x = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), up = K.has('u'), down = K.has('d'), act = K.has('e');
    const s = this.touch?.stick; if (s) { const dx = (s.x - s.x0) / 46, dy = (s.y - s.y0) / 46; if (Math.abs(dx) > 0.25) x = Math.max(-1, Math.min(1, dx)); if (dy > 0.7) down = true; } if (this.touch?.wing) up = true;
    for (const g of navigator.getGamepads?.() ?? []) { if (!g) continue; const a = g.axes[0] ?? 0, b = g.axes[1] ?? 0, B = (i) => g.buttons[i]?.pressed; if (Math.abs(a) > 0.2) x = a; if (B(14)) x = -1; if (B(15)) x = 1; if (B(0) || b < -0.6 || B(12)) up = true; if (b > 0.6 || B(13)) down = true; if (B(2) || B(1)) act = true; if (Math.abs(a) > 0.2 || B(0)) this.any = true; }
    this.x = x; this.up = up; this.down = down; this.act = act || !!this.tap; this.tap = false;
  }
}
