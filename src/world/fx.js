import * as THREE from 'three';
import { shared, pick } from '../core/shared.js';
import { COMMON } from '../shaders/chunks.js';

const N = 900;
export const FX = { smoke: 0, feather: 1, mote: 2, steam: 3, bird: 4, splash: 5, glow: 6 };

const VERT = /* glsl */ `
in vec4 iA, iB, iC; uniform sampler2D uSunMap; uniform mat4 uSunMat; out vec2 vUv; out vec4 vCol; out vec3 vW; flat out vec4 vC; out float vZ; flat out float vS;
void main() {
  float a = iC.x, c = cos(a), s = sin(a); vec2 q = position.xy; if (iC.y > .5 && iC.y < 1.5) q.x *= .16 + .3 * abs(cos(iC.w * 6. + iC.z * 9.)); if (iC.y < .5 || (iC.y > 2.5 && iC.y < 3.5)) q *= 1.4; q = mat2(c, s, -s, c) * q * iA.w; vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iA.xyz + R * q.x + U * q.y; vUv = position.xy; vCol = iB; vC = iC; vec4 v = viewMatrix * vec4(vW, 1.); vZ = -v.z; gl_Position = projectionMatrix * v;
  vec3 m = (uSunMat * vec4(iA.xyz, 1.)).xyz; vS = 1.; if (all(lessThan(abs(m.xy - .5), vec2(.49))) && m.z < 1.) { vS = 0.; for (int i = 0; i < 4; i++) vS += .25 * step(m.z - .0008, textureLod(uSunMap, m.xy + (vec2(i & 1, i >> 1) - .5) * .012, 0.).r); }
}`;
const FRAG = /* glsl */ `precision highp float; ${COMMON}
layout(location = 0) out vec4 o; uniform sampler2D tDepth; uniform vec4 uScr; uniform vec3 uSunCol, uGlowDir, uAmb; uniform float uTime; in vec2 vUv; in vec4 vCol; in vec3 vW; flat in vec4 vC; in float vZ; flat in float vS;
void main() {
  int t = int(vC.y + .5); float zs = uScr.z * uScr.w / (uScr.w - texture(tDepth, gl_FragCoord.xy * uScr.xy).r * (uScr.w - uScr.z)), soft = t == 0 || t == 3 ? .55 : t == 6 ? .9 : .03, k = sat((zs - vZ) / soft); if (k <= 0.) discard;
  vec3 V = normalize(vW - cameraPosition), c = vCol.rgb; float r = length(vUv), a = vCol.a, f = pow(sat(dot(V, uGlowDir)), 5.);
  if (t == 0 || t == 3) { vec3 q = vec3(vUv * 1.05 + vC.z * 17., vC.w * .5 + vC.z * 5.); float w = fbm(q), n = w * .4 + fbm(q * 1.9 + vec3(w * 2.6, -w * 2.1, 3.1)) * .8, body = smoothstep(1., 0., r), d = smoothstep(.13, .98, body * (n * 2.5 - .42)); a *= d * 1.5; c = c * (uAmb * 1.1 + uSunCol * vS * (.22 + 1.05 * f * (1. - d * .55) + .25 * sat(-vUv.y * .5 + vUv.x * .4 + .3))); }
  else if (t == 1) { float w = .62 * sqrt(sat(1. - pow(abs(vUv.y), 2.2))), e = smoothstep(w, w - .25, abs(vUv.x)); float b = .8 + .2 * sin((vUv.y * 40. - abs(vUv.x) * 26.)); a *= e * b; c = c * (uAmb + uSunCol * vS * (.6 + 1.6 * f)); }
  else if (t == 2) { a *= smoothstep(1., 0., r); a *= a; c = uSunCol * vS * (.25 + 5. * f) + uAmb * .12; }
  else if (t == 4) { float fl = sin(uTime * (9. + vC.z * 3.) + vC.z * 40.), x = abs(vUv.x), y = vUv.y - x * fl * .55 + x * x * fl * .3, w = mix(.17, .02, x); a *= smoothstep(w, w * .4, abs(y)) * step(x, .96); a = max(a, vCol.a * smoothstep(.16, .1, length(vUv * vec2(1.4, 1.)))); c = vCol.rgb; }
  else { a *= smoothstep(1., .6, r) * smoothstep(.3, .75, r); c = c * (uAmb + uSunCol * vS * (.4 + 2. * f)); }
  if (t == 6) { float e = sat(1. - r), g = (exp(-r * r * 22.) + .16 * e * e) * e; o = vec4(c * g * a * k, 0.); return; }
  a *= k; if (a < .002) discard; o = vec4(c * a, a);
}`;

/** Smoke, steam, down feathers, sunlit dust and distant birds; lit by the same sun and soft against geometry. */
export class Fx {
  constructor(W) {
    this.W = W; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.p = []; this.carry = new Map();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['iA', 'iB', 'iC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    this.u = { ...pick('uSunMap', 'uSunMat', 'uSunCol', 'uGlowDir', 'uTime'), tDepth: { value: null }, uScr: { value: new THREE.Vector4() }, uAmb: { value: new THREE.Vector3(0.4, 0.4, 0.5) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.g = g; this.scene.add(this.mesh);
  }
  /** Lens glow around a lamp, for this frame only. */
  glow(x, y, z, s, c, a = 1) { const G = (this.g1 ??= []); if (G.length < N * 6) G.push(x, y, z, s, c, a); }

  clear() { this.p.length = 0; this.carry.clear(); }

  emit(o) { if (this.p.length < N) this.p.push({ t: FX.smoke, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.2, grow: 0, life: 2, age: 0, c: [1, 1, 1], a: 0.4, rot: Math.random() * 6.3, spin: 0, seed: Math.random(), drag: 0, g: 0, in: 0.15, ...o }); }

  puff(x, y, n = 5, c = [0.62, 0.64, 0.68]) { for (let i = 0; i < n; i++) this.emit({ t: FX.feather, x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.25, z: (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5) * 1.8, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.4, s: 0.022 + Math.random() * 0.026, life: 3.5 + Math.random() * 2.5, c, a: 0.95, spin: (Math.random() - 0.5) * 3, drag: 2.2, g: 0.85, in: 0.02 }); }

  update(dt, cam, focus, sources, t) {
    const wind = shared.uWind.value, r = Math.random;
    for (const s of sources) {
      if (Math.abs(s.p.x - focus.x) > 30) continue; const on = s.pulse ? s.pulse(t) : 1; if (s.on === false || on < 0.05) continue;
      let q = (this.carry.get(s) ?? r()) + dt * (s.rate ?? 13) * on; const st = s.t === FX.steam;
      while (q > 1) { q--; this.emit({ t: s.t ?? FX.smoke, x: s.p.x + (r() - 0.5) * (s.w ?? 0.12), y: s.p.y, z: s.p.z + (r() - 0.5) * (s.w ?? 0.12), vx: (s.vx ?? 0) + (r() - 0.5) * 0.25, vy: (s.vy ?? 1.1) * (0.8 + r() * 0.4) * (st ? on : 1), vz: (r() - 0.5) * 0.2, s: (s.s ?? 0.14) * (0.7 + r() * 0.7), grow: (s.grow ?? 0.46) * (0.7 + r() * 0.6), life: (s.life ?? 4.5) * (0.75 + r() * 0.5), c: s.c ?? [0.5, 0.5, 0.52], a: (s.a ?? 0.13) * (s.k ?? 1), spin: (r() - 0.5) * 0.9, drag: s.drag ?? 0.35, wind: s.wind ?? 0.45 }); }
      this.carry.set(s, q);
    }
    const m = this.p.length < N * 0.8 ? dt * 26 : 0; for (let i = 0; i < 3; i++) if (r() < m / 3) this.emit({ t: FX.mote, x: focus.x + (r() - 0.5) * 11, y: focus.y + (r() - 0.45) * 6, z: r() * 5 - 2, vx: (r() - 0.5) * 0.15, vy: (r() - 0.4) * 0.12, vz: (r() - 0.5) * 0.1, s: 0.006 + r() * 0.009, life: 5 + r() * 4, a: 0.75, wind: 0.12, in: 1.2 });
    const P = this.p; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt; if (p.age > p.life) { P[i] = P[P.length - 1]; P.pop(); continue; } const k = Math.exp(-p.drag * dt); p.vx = (p.vx - wind.x * (p.wind ?? 0.3)) * k + wind.x * (p.wind ?? 0.3); p.vy = p.vy * k - p.g * dt; if (p.t === FX.feather) { p.vy = Math.max(p.vy, -0.42); p.x += Math.sin(p.age * 3 + p.seed * 9) * dt * 0.35; } p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.grow * dt * (1 / (1 + p.age * 0.5)); p.rot += p.spin * dt; if (p.fly) p.fly(p, dt); }
    P.sort((a, b) => a.z - b.z); const [A, B, C] = this.at; P.forEach((p, i) => { const f = Math.min(1, p.age / p.in) * Math.min(1, (p.life - p.age) / Math.max(0.3, p.life * 0.45)); A.setXYZW(i, p.x, p.y, p.z, p.s); B.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a * f); C.setXYZW(i, p.rot, p.t, p.seed, p.age); }); let n = P.length; const G = this.g1 ?? []; for (let i = 0; i < G.length && n < N; i += 6, n++) { A.setXYZW(n, G[i], G[i + 1], G[i + 2], G[i + 3]); B.setXYZW(n, ...G[i + 4], G[i + 5]); C.setXYZW(n, 0, FX.glow, 0, 0); } G.length = 0; for (const a of this.at) a.needsUpdate = true; this.g.instanceCount = n;
    const pipe = this.W.pipe; this.u.tDepth.value = pipe.main.depthTexture; this.u.uScr.value.set(1 / pipe.w, 1 / pipe.h, cam.near, cam.far); const s = shared.uSH.value[0]; this.u.uAmb.value.set(s.x, s.y, s.z);
  }
}
