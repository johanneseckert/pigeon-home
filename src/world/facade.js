import * as THREE from 'three';
import { COMMON, NOISE, LIGHT, OUT } from '../shaders/chunks.js';
import { ROOM } from './material.js';

const VERT = /* glsl */ `in vec4 aF, aG, aTint; out vec3 vP, vN; out vec2 vUv; out vec4 vTint; flat out vec4 vF, vG;
void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vTint = aTint; vF = aF; vG = aG; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

/** Whole facades from a pattern: parallax-recessed windows with rooms, stucco bands, sills, stains. Resolves to a flat average far away. */
const FRAG = /* glsl */ `precision highp float; precision highp sampler2DArray;
#define SUN_BLOCK 3
#define SUN_TAPS 5
${COMMON}${NOISE}${LIGHT}${OUT}${ROOM}
uniform sampler2DArray tA, tB; uniform vec4 uMat[32]; uniform float uGlow, uTime; in vec3 vP, vN; in vec2 vUv; in vec4 vTint; flat in vec4 vF, vG;
float box(vec2 p, vec2 h, vec2 px) { vec2 e = smoothstep(-px, px, h - abs(p)); return e.x * e.y; }
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 U = normalize(cross(vec3(0, 1, 0), N)); vec3 vt = vec3(dot(V, U), V.y, max(dot(V, N), .08));
  vec2 pitch = vF.yx, cell = vUv / pitch, id = floor(cell), px = fwidth(vUv) * .75 + .002; vec2 p = (fract(cell) - .5) * pitch - vec2(0., .06 * pitch.y), hw = vF.zw * .5; int l = int(vG.z + .5), st = int(vG.w + .5);
  float seed = hash2(id + vG.x * 17.3), far = smoothstep(.22, .75, max(px.x / vF.z, px.y / vF.w)); vec4 A = texture(tA, vec3(vUv * uMat[l].x + vG.x, l)), Bt = texture(tB, vec3(vUv * uMat[l].x + vG.x, l));
  vec3 col = A.rgb * vTint.rgb * 2.; float top = vTint.a * 12.; col *= mix(.76, 1.18, vnoise(vP * .21 + vG.x) * .6 + vnoise(vP * .9) * .4);
  float streak = fbm2(vec2(vUv.x * 1.7 + vG.x * 9., vUv.y * .17)), below = smoothstep(1.7, 0., abs(p.x) - hw.x + .5) * smoothstep(0., -1.4, p.y + hw.y) * step(p.y, -hw.y); col *= mix(1., .42, sat((below * .5 + smoothstep(2.6, 0., top) * .8) * (streak * 1.7 - .25)));
  float occ = Bt.a, tr = 0., sh = 0.; vec3 trim = mix(vec3(.42, .39, .35), col * 1.35, .35);
  if (st == 0) { tr = box(p, hw + .15, px); float band = smoothstep(.1 + px.y, .1, abs(abs(p.y + .06 * pitch.y) - pitch.y * .5)); tr = max(tr, band * .8); sh = smoothstep(.0, -.3, p.y + pitch.y * .44 + .1) * .3 + box(p + vec2(0., hw.y + .28), vec2(hw.x + .2, .13), px) * .5; }
  if (st == 1) { tr = box(p, hw + .13, px); float sx = abs(p.x) - hw.x, sw = hw.x * .96; float s = step(.14, sx) * step(sx, .14 + sw) * smoothstep(px.y, -px.y, abs(p.y) - hw.y) * step(.3, hash1(seed * 7.)); vec3 g = mix(vec3(.05, .085, .06), vec3(.12, .075, .045), step(.7, hash1(vG.x * 5.))); col = mix(col, g * (.6 + .5 * step(.5, fract(p.y * 9.))), s * (1. - far * .4)); }
  if (st == 2) { tr = max(box(p + vec2(0., hw.y + .07), vec2(hw.x + .1, .08), px), box(p - vec2(0., hw.y + .1), vec2(hw.x + .12, .12), px)); }
  if (st == 3) { float m = smoothstep(.07 + px.x, .07, abs(abs(p.x) - pitch.x * .5)); tr = max(m, smoothstep(.12 + px.y, .12, abs(p.y - pitch.y * .44))) * .9; trim = col * 1.5; }
  col = mix(col, trim * vTint.rgb * 2., tr * .85); occ *= 1. - sh * .6;
  vec2 q = p - vt.xy / vt.z * .19; float open = box(p, hw, px), glass = box(q, hw - .055, px) * open, inner = box(q, hw, px) * open; float reveal = open * (1. - inner);
  float mull = max(smoothstep(.026 + px.x, .02, abs(q.x)), smoothstep(.024 + px.y, .018, abs(q.y - hw.y * .38))); glass *= 1. - mull * (st == 3 ? 0. : .95);
  col = mix(col, trim * .55, reveal); occ *= mix(1., .55, reveal); col = mix(col, vec3(.36, .35, .33), (inner - glass) * step(.5, inner) * .9);
  vec3 L = uSunDir, Nm = N; if (dist < 90.) { vec2 nm = Bt.xy * 2. - 1.; Nm = normalize(U * nm.x + vec3(0, 1, 0) * nm.y + N * 1.1); }
  float nl = sat(dot(Nm, L)), sv = nl > 0. ? sunVis(vP, N, gl_FragCoord.xy, 0.) : 0.; vec3 amb = ambient(vP, N), d = uSunCol * sv * col * nl, ind = col * ambient(vP, Nm) * occ;
  for (int i = 0; i < uLn; i++) { vec3 Lp, E = lampAt(i, vP, Lp); d += E * col * sat(dot(Nm, Lp)); }
  float lit = step(hash1(seed * 3.7 + .1), vG.y) * mix(.35, 1.15, hash1(seed * 9.1)) * uGlow; vec3 c; float cu = 0.;
  if (dist < 70.) c = room((q + hw) / (2. * hw), 2. * hw, vt, seed * 97., lit, amb, cu);
  else { vec3 warm = mix(vec3(1., .56, .24), vec3(1., .78, .56), hash1(seed * 3.)); warm = mix(warm, vec3(.5, .72, 1.), step(.93, hash1(seed * 29.)) * .8); c = amb * .05 + lit * warm * (.5 + .5 * smoothstep(-hw.y, hw.y, q.y + hw.y * .5)) * 1.25; }
  vec3 Ng = normalize(N + U * (hash1(seed * 5.) - .5) * .05 + vec3(0, 1, 0) * (hash1(seed * 6.) - .5) * .04); float F = .05 + .9 * pow(1. - sat(dot(Ng, V)), 5.); if (st == 3) F = mix(F, 1., .22); vec3 R = reflect(-V, Ng); vec3 refl = textureLod(uEnv, R, 1.).rgb * uEnvInfo.y * mix(.3, 1., skyVis(vP)) * mix(.5, 1., smoothstep(-.2, .15, R.y));
  vec3 gc = c * (1. - F) + refl * F + uSunCol * PI * sv * specLobe(Ng, V, L, .12, vec3(.05));
  float cover = mix(glass, (vF.z * vF.w) / (pitch.x * pitch.y) * .8, far); if (far > .99) gc = amb * .06 + refl * F + vec3(1., .6, .3) * vG.y * uGlow * .55;
  emitTag(mix(d, gc, cover), ind * (1. - cover), 1., 0.);
}`;

export function facadeMaterial(lib) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: lib.lit({}), vertexShader: VERT, fragmentShader: FRAG }); }
