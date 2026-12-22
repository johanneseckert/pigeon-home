import * as THREE from 'three';
import { Kit } from './kit.js';
import { shared } from '../core/shared.js';
import { COMMON, NOISE, LIGHT, OUT } from '../shaders/chunks.js';

const e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();

/** A rigid part with its own transform: trains, hatches, fans, bells, cradles. Build it around its pivot at the origin. */
export class Mover {
  constructor(W, make, seed = 3) {
    const k = new Kit(W.lib, { chunk: 1e6, seed }); make(k); this.meshes = k.build(W); this.M = new THREE.Matrix4();
    for (const m of this.meshes) { m.frustumCulled = false; m.matrixWorld = this.M; }
  }
  set(x, y, z = 0, rx = 0, ry = 0, rz = 0) { this.M.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one); return this; }
  set visible(v) { for (const m of this.meshes) m.visible = v; }
}

const CLOTH_VERT = /* glsl */ `${COMMON}
uniform float uTime, uSeed, uFall; uniform vec4 uWind; uniform vec3 uO, uU; uniform vec2 uWH; uniform vec3 uOff; uniform vec2 uSag; uniform vec4 uHit; out vec3 vP, vN; out vec2 vUv;
vec3 at(vec2 q) {
  float u = q.x, v = q.y, W = uWH.x, H = uWH.y, s = u * W, g = uWind.z * (.55 + .8 * vnoise(vec3(uTime * .55, uSeed, 0.))), A = v * v * (.35 + .65 * v) * g; vec3 S = normalize(cross(uU, vec3(0, 1, 0))); float wn = dot(uWind.xy, S.xz), wt = dot(uWind.xy, uU.xz);
  float w = sin(s * 3.1 - uTime * 4.3 + v * 1.7 + uSeed) * .11 + sin(s * 6.7 - uTime * 7.1 - v * 3.1 + uSeed * 2.) * .042 + sin(uTime * 1.7 + uSeed * 3. + v * 2.) * .16 + (vnoise(vec3(s * 1.7 - uTime * 1.9, v * 2.3, uSeed)) - .5) * .28;
  float fold = sin(s * 17. + uSeed * 5.) * .012 * (1. - v * .5) + sin(s * 31. + uSeed) * .004; float line = -uSag.x * 4. * ((uSag.y + s) * 0. + u * (1. - u)) ;
  vec3 p = uO + uOff + uU * (s + wt * A * .16 * H) + vec3(0, line - v * H * (1. - .06 * A), 0) + S * ((w * A * 2.1 + fold) * min(H, 1.8)) + S * wn * A * .55;
  if (abs(uHit.z) > .001) { vec2 d = vec2(u - uHit.x, v - uHit.y) * uWH; float r = dot(d, d) / (uHit.w * uHit.w); p += S * uHit.z * (exp(-r) * .62 + exp(-r * .16) * .38) * smoothstep(0., .16, v); p.y += abs(uHit.z) * exp(-r * .3) * .12 * v; }
  if (uFall > 0.) { float f = uFall; p.y -= f * f * 4.5; p += S * sin(f * 5. + v * 3.) * .5 * min(f, 1.) + uU * uWind.x * f * f * 1.2; p.y += (1. - v) * -H * .45 * min(f * 1.4, 1.); }
  return p;
}
void main() { vec2 q = uv; vP = at(q); vec3 a = at(q + vec2(.012, 0.)) - at(q - vec2(.012, 0.)), b = at(q + vec2(0., .012)) - at(q - vec2(0., .012)); vN = normalize(cross(a, -b)); vUv = q; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const SHAPE = /* glsl */ `uniform float uShape; uniform vec2 uWH;
float shape(vec2 q) { float x = abs(q.x - .5) * 2.; if (uShape < .5) return 1.; if (uShape < 1.5) { float body = step(x, .56), sl = step(q.y, .34 + x * .16) * step(x * .28 - .12, q.y); return max(body, sl) * step(.1 * (1. - x / .26), q.y); } return step(q.y, .2) + step(.2, q.y) * step(abs(x - .5 - q.y * .12), .37); }`;
const CLOTH_FRAG = /* glsl */ `precision highp float;
#define SUN_BLOCK 4
#define SUN_TAPS 6
${COMMON}${NOISE}${LIGHT}${OUT}${SHAPE}
uniform vec3 uC1, uC2; uniform vec4 uPat; uniform float uThick; in vec3 vP, vN; in vec2 vUv;
void main() {
  if (shape(vUv) < .5) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec2 m = vUv * uWH; float s = 0.;
  if (uPat.x > .5) s = smoothstep(.46, .54, abs(fract(m.x * uPat.y) - .5) * 2.); if (uPat.x > 1.5) s = .5 * s + .5 * smoothstep(.46, .54, abs(fract(m.y * uPat.y) - .5) * 2.); if (uPat.x > 2.5) { vec2 r = fract(m * uPat.y) - .5; s = smoothstep(.24, .2, length(r)); }
  float wv = .93 + .07 * sin(m.x * 900.) * sin(m.y * 900.) + (fbm(vec3(m * 3., 1.)) - .5) * .12; vec3 a = mix(uC1, uC2, s) * wv; float hem = max(smoothstep(.028, .02, min(m.x, uWH.x - m.x)), smoothstep(.034, .026, min(m.y, uWH.y - m.y))), st = hem * .45;
  float gl = dot(N, uSunDir), sv = sunVis(vP, N * sign(gl), gl_FragCoord.xy, .01); vec3 tr = a * mix(vec3(1.), a, .5) * (1. - uThick) * (1. - st) * (.55 + .5 * pow(sat(dot(-V, uSunDir)), 3.));
  vec3 d = uSunCol * sv * (gl > 0. ? a * gl : tr * (-gl) * 1.15 + tr * .16); vec3 ind = a * (ambient(vP, N) + ambient(vP, -N) * .42 * (1. - uThick)) * (1. - .12 * hem);
  for (int i = 0; i < uLn; i++) { vec3 Lp, E = lampAt(i, vP, Lp); float n = dot(N, Lp); d += E * (n > 0. ? a * n : tr * -n); }
  emit(d, ind, 1.);
}`;

/** Fabric on a line: wind in the vertex stage, sunlight through the weave, thicker hems. */
export class Cloth {
  constructor(W, { x, y, z = 0, w, h, dir = [1, 0, 0], sag = 0, c1 = [0.78, 0.76, 0.72], c2 = c1, pat = [0, 4], thick = 0.25, shape = 0, seed = 1, nu = 40, nv = 28 }) {
    const g = new THREE.PlaneGeometry(1, 1, nu, nv), u = (value) => ({ value }); this.off = new THREE.Vector3(); this.fall = u(0); this.hit = new THREE.Vector4(0.5, 0.5, 0, 0.4);
    const U = { ...W.lib.lit({}), uSeed: u(seed * 7.3), uFall: this.fall, uHit: u(this.hit), uO: u(new THREE.Vector3(x, y, z)), uU: u(new THREE.Vector3(...dir)), uWH: u(new THREE.Vector2(w, h)), uOff: u(this.off), uSag: u(new THREE.Vector2(sag, 0)), uC1: u(new THREE.Vector3(...c1)), uC2: u(new THREE.Vector3(...c2)), uPat: u(new THREE.Vector4(...pat, 0, 0)), uThick: u(thick), uShape: u(shape) };
    const mat = W.lib.mk({ uniforms: U, vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG, side: THREE.DoubleSide }), dep = W.lib.mk({ uniforms: U, vertexShader: CLOTH_VERT, fragmentShader: `precision highp float; ${SHAPE} in vec2 vUv; layout(location = 0) out vec4 o; void main() { if (shape(vUv) < .5) discard; o = vec4(1.); }`, side: THREE.DoubleSide });
    this.meshes = [[W.scene, mat], [W.near, dep]].map(([s, m]) => { const o = new THREE.Mesh(g, m); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(x + dir[0] * w / 2, y - h / 2, z + dir[2] * w / 2), Math.hypot(w, h) * 0.9 + 3); o.matrixAutoUpdate = false; o.userData.ownMaterial = true; s.add(o); return o; }); W.sink?.push(...this.meshes);
  }
  set visible(v) { for (const m of this.meshes) m.visible = v; }
}
export { shared };
