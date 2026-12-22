import * as THREE from 'three';
import { Pipeline } from '../src/core/pipeline.js';
import { Env } from '../src/core/env.js';
import { LIGHT_UNIFORMS, shared } from '../src/core/shared.js';
import { LOOKS, applyLook } from '../src/cities/looks.js';
import { BirdKit, Pigeon } from '../src/birds/pigeon.js';
import { COMMON, NOISE, LIGHT, OUT } from '../src/shaders/chunks.js';

const q = new URLSearchParams(location.search), num = (k, d) => +(q.get(k) ?? d), vec = (k, d) => (q.get(k) || d).split(',').map(Number);
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
r.debug.onShaderError = (gl, p, v, f) => { window.err = (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + gl.getProgramInfoLog(p); console.error(window.err); };
const blue = await new THREE.TextureLoader().loadAsync('../textures/blue.png'); blue.minFilter = blue.magFilter = THREE.NearestFilter; blue.wrapS = blue.wrapT = THREE.RepeatWrapping; blue.generateMipmaps = false; shared.uBlue.value = blue;
const pipe = new Pipeline(r, { samples: 4 }), env = new Env(r), scene = new THREE.Scene(), sh = new THREE.Scene();
const city = q.get('city') || 'venice', L = LOOKS[city]; const L0 = THREE.TextureLoader.prototype.loadAsync; THREE.TextureLoader.prototype.loadAsync = function (u, p) { return L0.call(this, u.startsWith('sky') ? '../' + u : u, p); };
await env.load(city, L); applyLook(pipe, L); shared.uCanyon.value.set(-5, 14, .3, 0); pipe.fog.x *= .1; pipe.fog.z = -20; pipe.haze.w = -20;
if (q.has('sun')) shared.uSunCol.value.multiplyScalar(num('sun', 1)); if (q.has('saz')) { const a = num('saz', 0) * Math.PI / 180, e = num('sel', 30) * Math.PI / 180; shared.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
scene.add(env.sky);
const wall = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...LIGHT_UNIFORMS(), uC: { value: new THREE.Color(q.get('bg') || 0x6a4a38) } }, vertexShader: 'out vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `precision highp float;${COMMON}${NOISE}${LIGHT}${OUT} in vec3 vP,vN; uniform vec3 uC; void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float f=fbm(vP*vec3(9.,9.,60.)); vec3 a=uC*(.6+.7*f); emit(a*uSunCol*sat(dot(N,uSunDir))*sunVis(vP,N,gl_FragCoord.xy,0.), a*ambient(vP,N), 1.); }` });
const slab = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 1.2).translate(0, -.5, 0), wall); scene.add(slab); const slabS = slab.clone(); slabS.material = new THREE.MeshBasicMaterial(); sh.add(slabS);
const kit = new BirdKit(r); window.kit = kit;
const birds = (q.get('morph') || 'bluebar').split(',').map((m, i, a) => { const b = new Pigeon(kit, scene, sh, m, i + 3); b.rig.pose.pos.x = (i - (a.length - 1) / 2) * 0.34; b.rig.pose.yaw = num('yaw', 90) * Math.PI / 180; return b; });
const cam = new THREE.PerspectiveCamera(num('fov', 24), 1, 0.05, 900), tgt = vec('t', '0,0.125,0'), dist = num('d', 0.95);
const place = (a, el = num('el', 6)) => { const A = a * Math.PI / 180, E = el * Math.PI / 180; cam.position.set(tgt[0] + Math.sin(A) * Math.cos(E) * dist, tgt[1] + Math.sin(E) * dist, tgt[2] + Math.cos(A) * Math.cos(E) * dist); cam.lookAt(...tgt); }; place(num('az', 0));
pipe.dof.on = !q.has('nodof'); pipe.dof.focus = dist; pipe.dof.aperture = num('ap', 5); pipe.dof.max = 26; pipe.grade.exposure *= num('ev', 1);
const size = () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); pipe.setSize(innerWidth, innerHeight, devicePixelRatio); }; size(); addEventListener('resize', size);
Object.assign(window, { birds, shared, pipe, THREE, place, cam });
if (q.get('pose')) await import('./poses.js').then((m) => m[q.get('pose')](birds));
if (q.has('fly')) { // ?fly=cruise|slow|climb|glide|dive|land|leave & c=0..1 (position in the wingbeat, omit to run)
  const { Actor } = await import('../src/birds/actor.js'), S = { cruise: [6.6, 0, 1, 0.95], slow: [2, 0.2, 1, 1], climb: [5.6, 3.4, 1, 1.25], glide: [6.6, -0.9, 0, 0.8], dive: [6, -6, 0, 0.8], land: [1.2, -0.7, 1, 1], leave: [2.2, 1.4, 1, 1.35] }[q.get('fly')], a = new Actor(birds[0]); birds.length = 1; window.actor = a;
  a.pos.set(0, 0, 0); a.vel.set(S[0], S[1], 0); a.air = 1; a.flapping = S[2]; a.effort = S[3]; a.dive = q.get('fly') === 'dive' ? 1 : 0; a.flare = q.get('fly') === 'land' ? 1 : 0; a.aloft = q.get('fly') === 'leave' ? -1.2 : 9; a.t = 3; a.bank = num('bank', 0); for (let i = 0; i < 90; i++) { a.look.yaw = 0; a.lookT = 1; a.update(1 / 60); }
  const run = !q.has('c'); window.setC = (c) => { a.look.yaw = 0; a.phase = c * 2 * Math.PI; for (let i = 0; i < 24; i++) { a.phase = c * 2 * Math.PI - 1e-6; a.update(1e-5); } }; if (run) window.tick = (t, dt) => a.update(dt * num('slow', 1)); else window.setC(num('c', 0));
}
// paints the bird's silhouette black on white, to lay it over a photograph; call again to go back
window.mask = (on = true) => { let c = document.getElementById('m'); if (!on) { c?.remove(); return; } const t = pipe.main, b = new Uint16Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b, undefined, 1); if (!c) { c = document.createElement('canvas'); c.id = 'm'; c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh'; document.body.append(c); } c.width = t.width; c.height = t.height; const g = c.getContext('2d'), d = g.createImageData(t.width, t.height); for (let i = 0; i < t.width * t.height; i++) { const h = b[i * 4 + 3], k = ((t.height - 1 - Math.floor(i / t.width)) * t.width + (i % t.width)) * 4, v = (h & 0x8000) && ((h >> 10) & 31) > 13 ? 0 : 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; } g.putImageData(d, 0, 0); };
let n = 0, last = performance.now(); const o = new THREE.Vector3(0, 0.1, 0);
const loop = (t) => { const dt = Math.min(.05, (t - last) / 1000); last = t; shared.uTime.value += dt; if (window.tick) window.tick(shared.uTime.value, dt); for (const b of birds) { b.setDetail(num('lod', dist * .5)); b.update(); }
  pipe.fitSun(pipe.near, shared.uSunDir.value, o, .7, .6, 6, 2); pipe.drawShadow(pipe.near, sh); if (n < 2) { pipe.fitSun(pipe.far, shared.uSunDir.value, o, 8, 8, 20, 20); pipe.drawShadow(pipe.far, sh); }
  pipe.render(scene, cam, null, dt); if (++n === 40) window.ready = true; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
