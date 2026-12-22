import * as THREE from 'three';
import { LIGHT_UNIFORMS } from '../core/shared.js';
import { COMMON, NOISE, LIGHT, OUT, WATER } from '../shaders/chunks.js';

export const FLAG = { puddle: 1, flat: 2, lichen: 4, metal: 8, soot: 16 };

const VERT = /* glsl */ `
in vec4 aA, aB, aTint; out vec3 vP, vN; out vec2 vUv; out vec4 vTint, vVar; flat out vec4 vA;
#ifdef INST
in vec4 iPos, iQuat, iTint; uniform vec4 uInst;
vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#endif
void main() {
#ifdef INST
  float r = fract(iTint.a * 7.13 + iPos.x * 3.7), r2 = fract(iTint.a * 17.7 + iPos.y * 5.3); vec3 p = position * vec3(iPos.w, 1., 1.);
  vP = iPos.xyz + rot(iQuat, p); vN = rot(iQuat, normal); vUv = uv * vec2(iPos.w, 1.) + vec2(r, r2) * 3.; vTint = vec4(iTint.rgb, 1.); vVar = aB; vA = vec4(uInst.x, uInst.y, iTint.a * 255., 0.);
#else
  vP = (modelMatrix * vec4(position, 1.)).xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vTint = aTint; vVar = aB; vA = aA;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const FRAG = /* glsl */ `
precision highp float; precision highp sampler2DArray;
#define SUN_BLOCK 6
#define SUN_TAPS 10
${COMMON}${NOISE}${LIGHT}${OUT}
uniform sampler2DArray tA, tB; uniform vec4 uMat[32]; uniform vec4 uWet; uniform float uTime, uGlow;
in vec3 vP, vN; in vec2 vUv; in vec4 vTint, vVar; flat in vec4 vA;
void main() {
  int l = int(vA.x + .5), fl = int(vA.y + .5); vec4 M = uMat[l]; float seed = vA.z / 255.;
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N;
  vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(vUv), d2 = dFdy(vUv);
  vec3 q2 = cross(dp2, N), q1 = cross(N, dp1), T = q2 * d1.x + q1 * d2.x, B = q2 * d1.y + q1 * d2.y; float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); T *= im; B *= im;
  vec2 uv = vUv * M.x, gx = d1 * M.x, gy = d2 * M.x; float relief = M.y, psh = 1., h; vec3 L = uSunDir;
#ifdef POM
  // parallax occlusion: march the scanned height field, then march again towards the sun for self-shadowing
  float fade = (1. - smoothstep(15., 30., dist)) * ((fl & 2) > 0 ? 0. : 1.);
  if (fade > 0. && relief > .0015) {
    vec3 vt = vec3(dot(V, T), dot(V, B), max(dot(V, N), .14)); float n = mix(20., 8., vt.z), st = 1. / n, d = 0.; vec2 st2 = -vt.xy / vt.z * relief * M.x * fade * st, u = uv; float hp = 1. - textureGrad(tB, vec3(u, l), gx, gy).b, hc = hp;
    for (float i = 0.; i < 20.; i++) { if (d >= hc || i >= n) break; hp = hc; u += st2; d += st; hc = 1. - textureGrad(tB, vec3(u, l), gx, gy).b; }
    float a = hc - d, b = hp - (d - st), w = clamp(a / min(a - b, -1e-4), 0., 1.); u -= st2 * w; uv = u;
    vec3 lt = vec3(dot(L, T), dot(L, B), dot(L, N));
    if (lt.z > .02) { float h0 = textureGrad(tB, vec3(uv, l), gx, gy).b, k = 0.; vec2 ls = lt.xy / max(lt.z, .16) * relief * M.x / 6.; float jt = blue(gl_FragCoord.xy, 4.); for (float i = 0.; i < 5.; i++) { float s = (i + jt + .3) / 5.; k = max(k, (textureGrad(tB, vec3(uv + ls * s * 5., l), gx, gy).b - h0 - (1. - h0) * s) * (1.2 - s)); } psh = mix(1., 1. - sat(k * 3.6), fade); }
  }
#endif
  vec4 A = textureGrad(tA, vec3(uv, l), gx, gy), Bt = textureGrad(tB, vec3(uv, l), gx, gy); h = Bt.b;
  vec3 col = A.rgb * vTint.rgb * 2.; float rough = clamp(A.a + M.w, .06, 1.), metal = M.z; vec2 nm = Bt.xy * 2. - 1.;
  float up = N.y, macro = vnoise(vP * .37 + seed * 9.) * .55 + vnoise(vP * 1.4) * .45; col *= mix(.74, 1.2, macro);
  // weather: run-off streaks, soot, lichen in the joints
  float streak = fbm2(vec2(vUv.x * 2.3 + seed * 31., vUv.y * .2)), dirt = vVar.x, grime = sat(dirt * 1.55 - .75 + streak * .95) * step(.01, dirt);
  col = mix(col, col * vec3(.27, .25, .235), grime * .85); rough = mix(rough, .92, grime * .6);
  if ((fl & 4) > 0) { float li = smoothstep(.52, .74, fbm(vP * 2.6 + 3.)) * smoothstep(.1, .6, up + .35), y = vnoise(vP * 11.); col = mix(col, mix(vec3(.085, .095, .052), vec3(.24, .22, .13), y * y), li * .62 * smoothstep(.75, .2, h * .6 + y * .4)); }
  vec3 Nm = normalize(T * nm.x + B * nm.y + N * sqrt(max(.05, 1. - dot(nm, nm))));
  float occ = vVar.y * mix(1., Bt.a, .85), tag = 0.;
  if (uWet.x > 0.) {
    float film = uWet.x * mix(.35, 1., smoothstep(-.1, .7, up)) * mix(.6, 1., occ) * smoothstep(.15, .5, macro + up * .4);
    col *= mix(1., .5, film * smoothstep(.3, .8, rough) * (1. - metal)); rough = mix(rough, mix(.2, .42, rough), film); Nm = normalize(mix(Nm, N, film * .25));
    if ((fl & 1) > 0 && up > .85) {
      float p = fbm2(vP.xz * vec2(.34, .8) + seed * 13.) * .72 + vnoise2(vP.xz * 2.6) * .14 + (.5 - h) * .07 + vVar.z * .5, lv = mix(.72, .3, uWet.y), pud = smoothstep(lv, lv + .035, p); float ndv = sat(dot(V, vec3(0, 1, 0)));
      col *= mix(1., .42, pud); rough = mix(rough, .05, pud); Nm = normalize(mix(Nm, vec3(0, 1, 0), pud)); tag = pud * (.022 + .978 * pow(1. - ndv, 5.)); occ = mix(occ, 1., pud);
    }
  }
  vec3 F0 = mix(vec3(.038), col, metal); col *= 1. - metal;
  float gl = dot(N, L), nl = sat(dot(Nm, L)) * smoothstep(-.02, .06, gl), sv = nl > 0. ? sunVis(vP, N, gl_FragCoord.xy, 0.) * psh : 0.;
  vec3 d = uSunCol * sv * (col * nl + (1. - tag) * PI * specLobe(Nm, V, L, rough, F0));
  for (int i = 0; i < uLn; i++) { vec3 Lp, E = lampAt(i, vP, Lp); d += E * (col * sat(dot(Nm, Lp)) + PI * specLobe(Nm, V, Lp, rough, F0)) * mix(.5, 1., occ); }
  d += envSpec(vP, Nm, V, rough, F0, occ * occ) * (1. - sat(tag * 40.)) * mix(1., smoothstep(.25, .85, h) * .5 + .12, step(metal, .1) * smoothstep(.12, .4, rough));
  d += A.rgb * vTint.rgb * (vA.w * vA.w * .0025) * uGlow;
  emitTag(d, col * ambient(vP, Nm) * occ, 1., tag);
}`;

const DEPTH = 'precision highp float; layout(location = 0) out vec4 o; void main() { o = vec4(1.); }';

const GLASS_VERT = /* glsl */ `in vec4 aWin; in vec2 aSize; out vec3 vP, vN; out vec2 vUv; flat out vec4 vWin; flat out vec2 vSize;
void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vWin = aWin; vSize = aSize; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

export const ROOM = /* glsl */ `
/** One room behind a pane: box interior by ray-plane intersection, curtains, furniture-ish shapes, a lamp. */
vec3 room(vec2 uv, vec2 size, vec3 vt, float seed, float lit, vec3 amb, out float curtain) {
  vec3 ro = vec3(uv * size, 0.), rd = -vt; float depth = 2.2 + 1.8 * hash1(seed * 91.), ox = (hash1(seed * 37.) - .5) * 1.2; vec2 lo = vec2(-1.1 + ox, -.95), hi = vec2(size.x + 1.1 + ox, size.y + .55);
  vec3 iv = 1. / (rd + vec3(1e-5)); vec2 tx = (mix(lo, hi, step(vec2(0.), rd.xy)) - ro.xy) * iv.xy; float tz = -depth * iv.z, t = min(min(tx.x, tx.y), tz); vec3 p = ro + rd * t;
  vec3 wall = mix(vec3(.55, .42, .28), vec3(.42, .47, .42), hash1(seed * 13.)); wall = mix(wall, vec3(.6, .3, .2), step(.8, hash1(seed * 5.)) * .6);
  vec3 c = wall; if (t == tx.y) c = rd.y > 0. ? vec3(.62) : vec3(.2, .12, .07);
  if (t == tz) { vec2 q = p.xy; float pic = step(abs(q.x - size.x * .5 - ox), .38) * step(abs(q.y - size.y * .55), .3); c = mix(c, c * .35 + vec3(.05, .06, .08), pic); c = mix(c, vec3(.09, .06, .04), step(q.y, -.05) * step(hash1(floor(q.x * 1.3) + seed), .7)); }
  vec3 lamp = vec3(size.x * .5 + ox * .6, size.y * .72, -depth * .5); float d2 = dot(p - lamp, p - lamp); vec3 warm = mix(vec3(1., .56, .24), vec3(1., .75, .5), hash1(seed * 3.)); vec3 col = c * (amb * .10 * exp(t * -.25) + lit * warm * 2.6 / (d2 + .35));
  vec3 lr = lamp - ro; float along = dot(lr, rd); if (along > 0. && along < t) { float m = length(lr - rd * along); col += lit * warm * (smoothstep(.13, .09, m) * 5. + .05 / (m * m + .02)); }
  float cw = .12 + .3 * hash1(seed * 7.), side = min(uv.x, 1. - uv.x), fold = .5 + .5 * sin(uv.x * size.x * 58. + sin(uv.y * 5. + seed * 9.) * .8); curtain = smoothstep(cw + .012, cw - .012, side + .02 * sin(uv.y * 7.)) * step(.35, hash1(seed * 23.)); float blind = step(hash1(seed * 61.), .22); curtain = max(curtain, blind * step(1. - .75 * hash1(seed * 43.), uv.y));
  vec3 cl = mix(vec3(.62, .58, .52), vec3(.48, .3, .2), step(.7, hash1(seed * 19.))) * (.55 + .45 * fold); col = mix(col, cl * (amb * .42 + lit * warm * .9), curtain * .93);
  return col;
}`;

const GLASS_FRAG = /* glsl */ `precision highp float;
#define SUN_BLOCK 4
#define SUN_TAPS 5
${COMMON}${NOISE}${LIGHT}${OUT}${ROOM}
uniform float uGlow, uTime; uniform vec4 uWet; in vec3 vP, vN; in vec2 vUv; flat in vec4 vWin; flat in vec2 vSize;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), U = normalize(cross(vec3(0, 1, 0), N)); if (abs(N.y) > .9) U = vec3(1, 0, 0); vec3 W = cross(N, U);
  float seed = vWin.x, lit = vWin.y * uGlow; vec3 vt = vec3(dot(V, U), dot(V, W), dot(V, N)), amb = ambient(vP, N); float cu; vec3 c = room(vUv, vSize, vt, seed, lit, amb, cu);
  vec2 wob = (vec2(vnoise(vP * 1.7 + seed), vnoise(vP * 1.9 + 7. + seed)) - .5) * .05 + (vec2(hash1(seed * 3.3), hash1(seed * 8.1)) - .5) * .035; vec3 Ng = normalize(N + U * wob.x + W * wob.y); float ndv = sat(dot(Ng, V)), F = .045 + .9 * pow(1. - ndv, 5.);
  float dust = smoothstep(.35, .8, fbm(vP * 3.)) * .05 + smoothstep(.12, 0., min(min(vUv.x, 1. - vUv.x) * vSize.x, vUv.y * vSize.y)) * .12;
  vec3 R = reflect(-V, Ng), refl = textureLod(uEnv, R, .4).rgb * uEnvInfo.y * mix(.25, 1., skyVis(vP)) * mix(.5, 1., smoothstep(-.2, .15, R.y));
  float sv = sunVis(vP, N, gl_FragCoord.xy, 0.); vec3 d = c * (1. - F) + refl * F + uSunCol * sv * (dust * sat(dot(N, uSunDir)) + PI * specLobe(Ng, V, uSunDir, .07, vec3(.045)));
  for (int i = 0; i < uLn; i++) { vec3 Lp, E = lampAt(i, vP, Lp); d += E * (dust * sat(dot(N, Lp)) + PI * specLobe(Ng, V, Lp, .1, vec3(.045))); }
  emitTag(d, amb * dust, 1., 0.);
}`;

const WATER_FRAG = /* glsl */ `precision highp float;
#define SUN_BLOCK 3
#define SUN_TAPS 5
${COMMON}${NOISE}${LIGHT}${OUT}${WATER}
uniform float uTime; uniform vec3 uDeep; in vec3 vP;
void main() {
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec2 s = waterSlope(vP.xz, dist, uTime); vec3 N = normalize(vec3(-s.x, 1., -s.y)); float ndv = sat(dot(N, V)), F = .02 + .98 * pow(1. - ndv, 5.) * .82;
  float sv = sunVis(vP, vec3(0, 1, 0), gl_FragCoord.xy, 0.), var = .06 + min(dist * .0009, .16); vec3 amb = ambient(vP, vec3(0, 1, 0));
  float crest = sat(.5 + dot(s, uSunDir.xz) * 1.6); vec3 body = uDeep * (amb * .9 + uSunCol * sv * (.16 + .5 * crest) * uSunDir.y) + uDeep.gbr * .02;
  vec3 d = body * (1. - F) + uSunCol * PI * sv * specLobe(N, V, uSunDir, var * 1.6, vec3(.02));
  for (int i = 0; i < uLn; i++) { vec3 Lp, E = lampAt(i, vP, Lp); d += E * PI * specLobe(N, V, Lp, .22, vec3(.02)); }
  emitTag(d, vec3(0.), 1., max(F * mix(.55, 1., skyVis(vP + vec3(0, 7, 0))), .004));
}`;

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`Missing texture ${src}`)); i.src = src; });

/** Scanned materials for one city packed into two texture arrays: colour + roughness, and normal + height + cavity. */
export class Library {
  constructor(renderer) {
    this.r = renderer;
    this.names = [];
    this.uniforms = { tA: { value: null }, tB: { value: null }, uMat: { value: Array.from({ length: 32 }, () => new THREE.Vector4(1, 0, 0, 0)) }, uGlow: { value: 1 } };
    const mk = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o });
    const lit = (extra) => ({ ...LIGHT_UNIFORMS(), ...this.uniforms, ...extra });
    this.solid = mk({ uniforms: lit(), vertexShader: VERT, fragmentShader: FRAG, defines: { POM: 1 } });
    this.double = mk({ uniforms: lit(), vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.depth = mk({ uniforms: {}, vertexShader: VERT, fragmentShader: DEPTH, side: THREE.DoubleSide });
    this.glass = mk({ uniforms: lit(), vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG });
    this.water = mk({ uniforms: lit({ uDeep: { value: new THREE.Color(0.02, 0.05, 0.045) } }), vertexShader: 'out vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: WATER_FRAG });
    this.mk = mk;
    this.lit = lit;
  }

  instanced(layer, flag = 0) {
    const u = { uInst: { value: new THREE.Vector4(this.id(layer), flag, 0, 0) } };
    return { color: this.mk({ uniforms: this.lit(u), vertexShader: VERT, fragmentShader: FRAG, defines: { INST: 1 } }), depth: this.mk({ uniforms: u, vertexShader: VERT, fragmentShader: DEPTH, defines: { INST: 1 }, side: THREE.DoubleSide }) };
  }

  id(name) {
    const i = this.names.indexOf(name);
    if (i < 0) throw new Error(`Material "${name}" is not in this city's library`);
    return i;
  }

  async load(names, meta, onProgress) {
    this.names = names;
    const S = 1024, n = names.length, A = new Uint8Array(S * S * 4 * n), B = new Uint8Array(S * S * 4 * n);
    const c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(1, 0, 0, -1, 0, S);
    let done = 0;
    await Promise.all(names.map(async (name, l) => {
      const m = meta[name], im = await Promise.all(['c', 'd', 'r'].map((k) => load(`textures/mat/${m.src ?? name}_${k}.jpg`)));
      const px = im.map((i) => { x.drawImage(i, 0, 0, S, S); return x.getImageData(0, 0, S, S).data; });
      let o = l * S * S * 4; const G = m.gain ?? 1;
      for (let i = 0; i < S * S * 4; i += 4, o += 4) {
        A[o] = Math.min(255, px[0][i] * G); A[o + 1] = Math.min(255, px[0][i + 1] * G); A[o + 2] = Math.min(255, px[0][i + 2] * G); A[o + 3] = px[2][i];
        B[o] = px[1][i]; B[o + 1] = px[1][i + 1]; B[o + 2] = px[1][i + 2]; B[o + 3] = px[2][i + 1];
      }
      this.uniforms.uMat.value[l].set(1 / m.size, m.relief, m.metal > 0.15 ? Math.min(1, m.metal * 1.6) : 0, m.rough ?? 0);
      onProgress?.(++done / n);
    }));
    [[A, 'tA', THREE.SRGBColorSpace], [B, 'tB', THREE.NoColorSpace]].forEach(([d, k, cs]) => {
      this.uniforms[k].value?.dispose();
      const t = new THREE.DataArrayTexture(d, S, S, n);
      t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = cs;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };
      this.uniforms[k].value = t;
    });
  }
}
