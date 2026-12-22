import './ui/fonts.css';
import './ui/style.css';
import { Game } from './game/game.js';
import { Input } from './game/input.js';
import { Sound } from './audio/sound.js';

const $ = (id) => document.getElementById(id), body = document.body, menu = $('menu'), note = $('note'), bar = $('bar'), fly = $('fly'), fed = $('fed'), loadBar = $('load'), signs = [...document.querySelectorAll('input[name=city]')];
const CITIES = ['berlin', 'venice', 'newyork'], NAMES = { berlin: 'Berlin', venice: 'Venice', newyork: 'New York' }, calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse) and (hover: none)');
const memory = { get: (k) => { try { return localStorage.getItem(`pigeon-${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`pigeon-${k}`, v); } catch { /* private window */ } } };

const input = new Input($('view')), sound = new Sound(`${import.meta.env.BASE_URL}audio/`);
let game = null, city = null, loading = null, wanted = null, last = 0, started = false, noteT = 0, idleT = 0, shown = -1;
// one plump grain with its crease, leaning like it fell there
const HULL = 'M10 2.2c3.7 2.3 5.6 5.9 5.6 9.9 0 4.6-2.2 7.6-5.6 7.6s-5.6-3-5.6-7.6c0-4 1.9-7.6 5.6-9.9Z', SEAM = 'M10.3 7.2c-.9 2.9-.9 6.3-.1 9.6';
fed.innerHTML = Array.from({ length: 6 }, () => `<svg viewBox="0 0 20 22" aria-hidden="true"><g transform="rotate(20 10 11)"><path class="hull" d="${HULL}"/><g class="fill"><path class="corn" d="${HULL}"/><path class="seam" d="${SEAM}"/></g></g></svg>`).join('');

function say(text, seconds = 4) { note.textContent = text; note.classList.add('on'); clearTimeout(noteT); if (seconds) noteT = setTimeout(() => note.classList.remove('on'), seconds * 1000); }
function fail(text) { menu.hidden = bar.hidden = true; loadBar.classList.remove('on'); note.classList.add('error'); note.textContent = text; }

/** Six grains, emptied from the right as the bird burns them. */
function meter(v) {
  const n = Math.round(v * 120); if (n === shown) return; shown = n; const k = v * 6;
  [...fed.children].forEach((g, i) => g.style.setProperty('--left', Math.min(1, Math.max(0, k - i)).toFixed(2))); fed.classList.toggle('full', v > 0.93); fed.classList.toggle('low', v < 0.36);
  const whole = String(Math.ceil(k - 0.05)); if (fed.getAttribute('aria-valuenow') !== whole) { fed.setAttribute('aria-valuenow', whole); fed.setAttribute('aria-valuetext', `${whole} of 6 grains${v < 0.36 ? ', tired' : ''}`); }
  if (v < 0.5 && started && !memory.get('ate') && !onGame.told) { onGame.told = true; say('Getting tired. Land next to some seeds and stay to eat.', 6); }
}

function onGame(e, d) {
  if (e === 'stuck') say('Look where the others are sitting. That is the way.', 5);
  sound.event(e, d); if (e === 'seed') memory.set('ate', '1');
  if (e === 'home') say(`Loft ${d.leg}. ${d.metres.toLocaleString('en')} metres flown.`, 4.5);
  if (e === 'startle' && !memory.get('flown')) { say(touch.matches ? 'Drag on the left to steer, hold on the right to flap.' : 'Hold → to fly after them. Space to flap, ↓ to land.', 7); memory.set('flown', '1'); }
}

/** Loads a city behind a short fade. Choosing again while one is loading queues the newest choice. */
async function go(name) {
  wanted = name; for (const s of signs) s.checked = s.value === name; if (loading) return loading;
  loading = (async () => {
    fly.disabled = true; while (wanted !== city) {
      const next = wanted; if (city) { game.fadeTo = 0; await new Promise((r) => setTimeout(r, 420)); }
      loadBar.classList.add('on'); sound.city(next); city = next; await game.load(next, (p) => { loadBar.firstElementChild.style.scale = `${p} 1`; loadBar.setAttribute('aria-valuenow', Math.round(p * 100)); }); game.fade = 0; game.fadeTo = 1; loadBar.classList.remove('on'); setTimeout(() => { if (!loading) loadBar.firstElementChild.style.scale = '0 1'; }, 500);
    }
    memory.set('city', city); document.title = `Pigeon Home: ${NAMES[city]}`; fly.disabled = false;
  })();
  try { await loading; } finally { loading = null; }
}

function open(kind, focus = true) { body.dataset.menu = kind; menu.hidden = false; menu.classList.remove('away'); $('title').textContent = kind === 'pause' ? 'Paused' : 'Pigeon Home'; $('line').textContent = kind === 'pause' ? 'The flock will wait. Pick another city to start from its first loft.' : 'The flock is about to leave. Follow them over the rooftops to the next loft, and stop for seeds when you tire.'; fly.textContent = kind === 'pause' ? 'Continue' : 'Fly'; note.classList.remove('on'); input.keys.clear(); if (focus) fly.focus({ preventScroll: true }); }
function pause() { if (!started || body.dataset.menu) return; open('pause'); sound.pause(true); }
function play() { if (loading || fly.disabled) return; started = true; delete body.dataset.menu; menu.classList.add('away'); sound.start(); sound.pause(false); game.mode = 'play'; last = 0; $('view').focus({ preventScroll: true }); wake(); }
function mute() { const off = sound.mute(); $('sound').setAttribute('aria-pressed', String(!off)); memory.set('mute', off ? '1' : ''); }
function wake() { bar.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => bar.classList.add('idle'), 2600); }

function frame(t) {
  requestAnimationFrame(frame); const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t; if (body.dataset.menu === 'pause' && !loading) return;
  game.update(dt); sound.update(dt, game); meter(game.hero.fed);
}

fly.addEventListener('click', play);
$('pause').addEventListener('click', pause);
$('sound').addEventListener('click', (e) => { sound.start(); mute(); if (e.detail && !body.dataset.menu) $('view').focus({ preventScroll: true }); });
for (const s of signs) s.addEventListener('change', async () => { if (body.dataset.menu === 'pause') { game.mode = 'menu'; open('start', false); s.focus({ preventScroll: true }); } sound.start(); sound.pause(false); await go(s.value).catch(crash); });
input.on('pause', () => (body.dataset.menu === 'pause' ? play() : pause()));
input.on('mute', mute);
addEventListener('keydown', (e) => { if (body.dataset.menu && !e.repeat && document.activeElement === body && ['Enter', 'Space'].includes(e.code)) { e.preventDefault(); play(); } });
addEventListener('pointermove', wake, { passive: true });
addEventListener('pointerdown', () => sound.start(), { once: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (started) pause(); sound.pause(true); } else if (body.dataset.menu !== 'pause') sound.pause(false); });
addEventListener('resize', () => { if (!game?.ready) return; game.resize(); if (body.dataset.menu === 'pause') game.step(1 / 240, true); });
calm.addEventListener('change', () => { if (game) game.calm = calm.matches; });
$('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The graphics card was reset. Reload the page to fly on.'); });

function crash(e) { console.error(e); fail(`Something went wrong while loading ${NAMES[city] ?? 'the city'}. Reload the page to try again.`); }

async function begin() {
  if (memory.get('mute')) { sound.mute(true); $('sound').setAttribute('aria-pressed', 'false'); }
  if (!document.createElement('canvas').getContext('webgl2')) { fail('Pigeon Home needs WebGL 2. Open it in a current version of Chrome, Edge, Safari or Firefox.'); return; }
  const hash = location.hash.slice(1), first = CITIES.includes(hash) ? hash : CITIES.includes(memory.get('city')) ? memory.get('city') : 'berlin'; loadBar.classList.add('on');
  game = new Game($('view'), input, onGame); game.calm = calm.matches; await game.init(); await go(first); menu.hidden = false; bar.hidden = false; open('start', false); requestAnimationFrame(frame);
}
begin().catch(crash);
if (import.meta.env.DEV) Object.assign(window, { pigeon: () => ({ game, sound, input }) });
