import * as THREE from 'three';
import { COMMON, NOISE, LIGHT, OUT } from '../shaders/chunks.js';

const VERT = 'in vec4 aWin; in vec2 aSize; out vec3 vP, vN; out vec2 vUv; flat out vec4 vWin; flat out vec2 vSize; void main() { vP = position; vN = normal; vUv = uv; vWin = aWin; vSize = aSize; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';

/** LED wall: slow programme of adverts, visible diodes up close, darker off axis. Never flashes. */
const FRAG = /* glsl */ `precision highp float;
${COMMON}${NOISE}${LIGHT}${OUT}
uniform sampler2D tAds; uniform float uTime, uPower; in vec3 vP, vN; in vec2 vUv; flat in vec4 vWin; flat in vec2 vSize;
vec3 ad(float n, vec2 uv, float t) { bool tall = vWin.y > .5; n = mod(n, 4.); uv = (uv - .5) * (.94 + .05 * sin(t * .11 + n)) + .5; vec2 c = tall ? vec2(n * .25, .5) + uv * vec2(.25, .5) : vec2(mod(n, 2.) * .5, floor(n * .5) * .25) + uv * vec2(.5, .25); return pow(textureLod(tAds, c, max(0., log2(max(length(dFdx(vUv * vSize)), length(dFdy(vUv * vSize))) * (tall ? 512. : 1024.) / vSize.x))).rgb, vec3(2.2)); }
void main() {
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); float t = uTime, per = 11., k = floor(t / per), f = fract(t / per) * per, s = per - 3.2 + vWin.x * 2., p = hash1(k + vWin.x) > .5 ? vUv.x : vUv.y, w = smoothstep(p, p + .06, (f - s) / 1.2 * 1.08);
  vec3 c = mix(ad(k + vWin.z, vUv, t), ad(k + 1. + vWin.z, vUv, t), w); vec2 px = vUv * vSize / .045; float d = max(length(fwidth(px)), 1e-3), dots = mix(smoothstep(.52, .2, length(fract(px) - .5)) * 2.6, 1., smoothstep(.25, .7, d));
  float edge = smoothstep(0., .06, min(min(vUv.x, 1. - vUv.x) * vSize.x, min(vUv.y, 1. - vUv.y) * vSize.y)), F = .04 + .6 * pow(1. - sat(dot(N, V)), 5.);
  emitTag(c * dots * edge * uPower * mix(.35, 1., sat(dot(N, V) * 1.6)) + textureLod(uEnv, reflect(-V, N), 2.).rgb * uEnvInfo.y * F * .4, vec3(.01) * ambient(vP, N), 1., 0.);
}`;

const image = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

/** Programme for the LED walls. All brands are invented; two of the adverts sell flights to the other cities. */
async function programme() {
  await Promise.all(['800 100px Overpass', '500 100px Jost', '700 100px "Stardos Stencil"'].map((f) => document.fonts.load(f).catch(() => 0)));
  const [berlin, venice] = await Promise.all(['sky/berlin.jpg', 'sky/venice.jpg'].map(image)), c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'), sans = 'Jost, Futura, "Avenir Next", sans-serif', grot = 'Overpass, "Helvetica Neue", Arial, sans-serif', serif = 'Didot, "Bodoni 72", "Playfair Display", Georgia, serif';
  const T = (s, px, py, size, font, fill, { w = 500, a = 'left', sp = 0, max } = {}) => { x.font = `${w} ${size}px ${font}`; x.textAlign = a; x.letterSpacing = `${sp}px`; x.fillStyle = fill; x.textBaseline = 'alphabetic'; x.fillText(s, px, py, max); x.letterSpacing = '0px'; }, G = (x0, y0, x1, y1, st) => { const g = x.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, q]) => g.addColorStop(o, q)); return g; }, R = (cx, cy, r, st) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); st.forEach(([o, q]) => g.addColorStop(o, q)); return g; };
  const tile = (px, py, w, h, draw) => { x.save(); x.beginPath(); x.rect(px, py, w, h); x.clip(); x.translate(px, py); draw(w, h); x.restore(); };
  const photo = (im, w, h, sx, sy, sw, sh, k) => { if (!im) return; x.filter = `brightness(${k}) saturate(1.5) contrast(1.15)`; x.drawImage(im, im.width * sx, im.height * sy, im.width * sw, im.height * sh, 0, 0, w, h); x.filter = 'none'; };
  // four upright posters
  tile(0, 0, 512, 1024, (w, h) => { x.fillStyle = G(0, 0, 0, h, [[0, '#1f6fd0'], [1, '#bfe0f6']]); x.fillRect(0, 0, w, h); photo(berlin, w, h, 0.3, 0, 0.13, 0.86, 1.25); x.fillStyle = '#fff'; x.fillRect(44, 60, 3, 150); T('BERLIN', 64, 134, 88, sans, '#fff', { w: 500, sp: 2 }); T('non-stop, every morning', 66, 186, 31, sans, '#fff'); x.fillStyle = '#ffd21a'; x.fillRect(0, h - 120, w, 120); T('homeward air', 44, h - 46, 46, sans, '#111', { w: 500 }); });
  tile(512, 0, 512, 1024, (w, h) => { x.fillStyle = G(0, 0, 0, h, [[0, '#6b5a86'], [0.6, '#f08a4a'], [1, '#ffd58a']]); x.fillRect(0, 0, w, h); photo(venice, w, h, 0.56, 0.1, 0.2, 0.9, 1.35); T('Venezia', w / 2, 210, 124, serif, '#fff6e6', { w: 400, a: 'center' }); T('stay for the bells', w / 2, 268, 34, serif, '#fff6e6', { w: 400, a: 'center' }); T('homeward air', w / 2, h - 60, 40, sans, '#fff', { a: 'center' }); });
  tile(1024, 0, 512, 1024, (w, h) => { x.fillStyle = '#0a0610'; x.fillRect(0, 0, w, h); x.fillStyle = R(w / 2, 520, 430, [[0, '#ff7a2a'], [0.47, '#ff3d1c'], [0.5, '#5a0d12'], [1, '#0a0610']]); x.fillRect(0, 0, w, h); x.strokeStyle = '#0a0610'; x.lineWidth = 7; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, 560 + i * 30); x.quadraticCurveTo(w / 2, 600 + i * 34, w, 552 + i * 30); x.stroke(); } T('THE LONG', w / 2, 150, 76, serif, '#ffe9d2', { w: 400, a: 'center', sp: 6 }); T('WAY HOME', w / 2, 232, 76, serif, '#ffe9d2', { w: 400, a: 'center', sp: 6 }); T('eight shows a week', w / 2, h - 96, 34, serif, '#ffe9d2', { w: 400, a: 'center' }); });
  tile(1536, 0, 512, 1024, (w, h) => { x.fillStyle = G(0, 0, w, h, [[0, '#ff2f7d'], [0.5, '#8a3cff'], [1, '#13c8ff']]); x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(255,255,255,${0.04 + i * 0.012})`; x.beginPath(); x.ellipse(w * 0.6, h * 0.55, 330 - i * 32, 460 - i * 44, 0.5, 0, 7); x.fill(); } T('nuit', 40, h - 210, 190, sans, '#fff', { w: 500, sp: -6 }); T('the scent of 3 a.m.', 48, h - 140, 36, sans, '#fff'); });
  // four landscape boards
  tile(0, 1024, 1024, 512, (w, h) => { x.fillStyle = '#c4122a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (let i = 0; i < 22; i++) { x.beginPath(); x.arc(38 + i * 45, 30, 7, 0, 7); x.arc(38 + i * 45, h - 30, 7, 0, 7); x.fill(); } T('OPEN ALL NIGHT', w / 2, 262, 122, grot, '#fff', { w: 800, a: 'center', max: w - 90 }); T('breakfast at any hour', w / 2, 356, 54, serif, '#ffe3c4', { w: 400, a: 'center' }); });
  tile(1024, 1024, 1024, 512, (w, h) => { x.fillStyle = '#04070c'; x.fillRect(0, 0, w, h); T('3:07', 60, 330, 330, grot, '#ffb21f', { w: 800, sp: -8 }); T('AM', 704, 208, 96, grot, '#ffb21f', { w: 800 }); T('41°F', 704, 330, 96, grot, '#3ad1ff', { w: 800 }); x.fillStyle = '#ffb21f'; x.fillRect(0, h - 104, w, 104); T('CLEAR OVER THE ROOFTOPS   \u2022   WIND SW 6', 40, h - 34, 50, grot, '#04070c', { w: 800 }); });
  tile(0, 1536, 1024, 512, (w, h) => { x.fillStyle = G(0, 0, w, 0, [[0, '#04246b'], [1, '#0a56d6']]); x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.beginPath(); x.arc(810, 250, 150, 0, 7); x.fill(); x.fillStyle = '#0a49bd'; x.beginPath(); x.arc(866, 214, 132, 0, 7); x.fill(); T('Seed', 64, 230, 170, sans, '#fff', { w: 500, sp: -4 }); T('Capital', 64, 372, 170, sans, '#fff', { w: 500, sp: -4 }); T('start small', 72, 446, 44, sans, '#9cc6ff'); });
  tile(1024, 1536, 1024, 512, (w, h) => { x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, w, h); const q = ['#ff3b1f', '#ff9a1f', '#ffe04a', '#29d17c', '#1fa7ff', '#7a4bff']; for (let i = 0; i < 6; i++) { x.fillStyle = q[i]; x.beginPath(); x.moveTo(420 + i * 100, h); x.lineTo(620 + i * 100, 0); x.lineTo(700 + i * 100, 0); x.lineTo(500 + i * 100, h); x.fill(); } T('live', 52, 220, 150, sans, '#fff', { w: 500, sp: -4 }); T('tonight', 52, 350, 150, sans, '#fff', { w: 500, sp: -4 }); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.flipY = true; return t;
}

export async function screenMaterial(lib, power = 5) {
  const ads = await programme(); return lib.mk({ uniforms: lib.lit({ tAds: { value: ads }, uPower: { value: power } }), vertexShader: VERT, fragmentShader: FRAG });
}
