import * as THREE from 'three';
import { LIGHT_UNIFORMS } from '../core/shared.js';
import { COMMON, NOISE, LIGHT, OUT } from '../shaders/chunks.js';
import { BONE, NECK } from './plumage.js';
import { JAW } from './anatomy.js';

const SKIN = /* glsl */ `
uniform mat4 uBones[${BONE.count}];
uniform vec4 uPuff; // body, neck, lod scale, breath
uniform float uSleek; // 0 = perched and round, 1 = stretched for flight
mat4 bone(vec3 b) { return b.z <= 0. ? uBones[int(b.x)] : b.z >= 1. ? uBones[int(b.y)] : uBones[int(b.x)] * (1. - b.z) + uBones[int(b.y)] * b.z; }
float neckMask(float s) { return smoothstep(27., 33., s) * smoothstep(41.6, 37.5, s); }
float swell(float s, float front) { return uPuff.y * neckMask(s) * (.0045 + .0085 * front) + uPuff.w * smoothstep(12., 20., s) * smoothstep(38., 28., s) * .0011 + uPuff.x * .0032 * smoothstep(43., 38., s); }
`;

const FEATHER_VERT = /* glsl */ `
${SKIN}
in vec4 iC1, iC2, iBand;
in vec3 iRoot, iCtrl, iTip, iN; in vec4 iDim, iBone;
#ifndef FLIGHT
in vec3 iLR, iLT, iLN;
#endif
#ifdef FLIGHT
uniform highp sampler2D uFlight; // open pose: root+bone, ctrl+bone, tip+weight, normal
uniform vec3 uFold;
#endif
out vec2 vUv; out vec3 vP, vN, vT, vBN; flat out vec4 vC1, vC2, vBand; flat out vec3 vInfo;
void curve(vec3 r, vec3 c, vec3 t, vec3 n, mat4 B, float v, out vec3 p, out vec3 T, out vec3 N) {
  p = (B * vec4(mix(mix(r, c, v), mix(c, t, v), v), 1.)).xyz;
  T = mat3(B) * mix(c - r, t - c, v); N = mat3(B) * n;
}
void main() {
  float u = position.x, v = position.y, hw = iDim.x, len = iDim.y; vec3 p, T, N;
#ifdef FLIGHT
  float k = iBone.w < .5 ? uFold.x : iBone.w < 1.5 ? uFold.y : uFold.z;
  vec3 pb, Tb, Nb; float puff = uPuff.x * .16 * (1. - k);
  curve(iRoot, iCtrl + iN * puff * len * .3, iTip + iN * puff * len, iN, bone(iBone.xyz), v, p, T, N);
  vec4 f0 = texelFetch(uFlight, ivec2(0, gl_InstanceID), 0), f1 = texelFetch(uFlight, ivec2(1, gl_InstanceID), 0), f2 = texelFetch(uFlight, ivec2(2, gl_InstanceID), 0), f3 = texelFetch(uFlight, ivec2(3, gl_InstanceID), 0);
  curve(f0.xyz, f1.xyz, f2.xyz, f3.xyz, bone(vec3(f0.w, f1.w, f2.w)), v, pb, Tb, Nb);
  p = mix(p, pb, k); T = mix(normalize(T), normalize(Tb), k); N = mix(normalize(N), normalize(Nb), k);
  hw *= mix(iDim.w, f3.w, smoothstep(.02, .6, k)); vBN = N;
#else
  vec3 R0 = iRoot + iLR * uSleek, C0 = iCtrl + (iLR + iLT) * .5 * uSleek, T0 = iTip + iLT * uSleek, N0 = normalize(iN + iLN * uSleek); float s = iBone.w, front = smoothstep(-.35, .75, N0.z), sw = swell(s, front), pf = uPuff.x * iDim.w + uPuff.y * neckMask(s) * .35;
  vec3 g = N0 * sw; float lod = uPuff.z;
  vec3 bn = iBone.xyz; if (bn.y == 1.) bn.z = max(bn.z, 1. - smoothstep(8.5, 13.5, s - v * len * 119.)); // rump feathers lie on the tail and follow it
  curve(R0 + g, C0 + g + N0 * pf * len * .16, T0 + g + N0 * pf * len * .3 + (T0 - R0) * ((lod - 1.) * .6 + pf * .3), N0, bone(bn), v, p, T, N);
  hw *= lod * (1. + pf * .22); vBN = N;
#endif
  hw *= length(uBones[0][0].xyz); T = normalize(T); vec3 S = normalize(cross(N, T)); N = cross(T, S);
  float cam = .34;
  vP = p + S * (u * hw) - N * (u * u * hw * cam);
  vN = normalize(N + S * (u * 2. * cam)); vT = T; vBN = normalize(vBN);
  vUv = vec2(u, v); vC1 = iC1; vC2 = iC2; vBand = iBand; vInfo = vec3(iDim.z, floor(iDim.z), fract(iDim.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const FEATHER_FRAG = /* glsl */ `
precision highp float; precision highp sampler2DArray;
#define SUN_BLOCK 5
#define SUN_TAPS 8
${COMMON}${NOISE}${LIGHT}${OUT}
uniform sampler2DArray uFeatherA, uFeatherB; uniform vec4 uPuff; uniform float uKey;
in vec2 vUv; in vec3 vP, vN, vT, vBN; flat in vec4 vC1, vC2, vBand; flat in vec3 vInfo; const float vInfo2 = 1.;
void main() {
  float r1 = vInfo.z; vec3 uvw = vec3(vUv.x * .5 + .5, vUv.y, vInfo.y);
  vec4 t = texture(uFeatherA, uvw);
  float n0 = blue(gl_FragCoord.xy, 1.), v = vUv.y;
#ifdef FLIGHT
  float a = smoothstep(.2, .55, t.g + (n0 - .5) * .14);
#else
  float a = smoothstep(.06, .82, t.g * mix(1., .82, smoothstep(.55, 1., v)) + (n0 - .5) * .3);
#endif
  float far = smoothstep(4., 11., distance(cameraPosition, vP)); a = mix(a, smoothstep(.1, .3, t.g), far); // small on screen: solid vanes, no sparkle
  if (a < .05) discard;
  vec2 nm = (texture(uFeatherB, uvw).xy * 2. - 1.) * (1. - far * .6);
  vec3 V = normalize(cameraPosition - vP), T = normalize(vT), BN = normalize(vBN), N = normalize(vN);
  float face = gl_FrontFacing ? 1. : -1.; vec3 S = normalize(cross(N, T));
#ifdef FLIGHT
  N *= face; BN = normalize(mix(BN * face, N, .35)); float follow = .5, relief = .7;
#else
  float follow = .3, relief = .55;
#endif
  vec3 Nf = normalize(N + (S * nm.x + T * nm.y) * relief), Nd = normalize(mix(BN, Nf, follow));
  float band = smoothstep(vBand.x, vBand.x + .06, v + (t.r - .8) * .12 + (abs(vUv.x) - .5) * .02) * (1. - smoothstep(vBand.y - .05, vBand.y, v + (t.r - .8) * .1));
  if (vBand.z > .5) band *= smoothstep(.08, .4, abs(vUv.x) + (v - .62) * .5);
  float barb = t.r * 1.25;
  vec3 alb = mix(vC1.rgb, vC2.rgb, band) * mix(1., barb, .85);
  alb *= mix(1., .8, t.b * .7);
  // broad, soft mottling so neighbouring feathers melt together
  alb *= .9 + .2 * vnoise(vP * 90.);
#ifdef FLIGHT
  alb = mix(alb, alb * 1.7 + .012, smoothstep(.62, .95, -vUv.x * vInfo2) * smoothstep(.1, .3, v) * step(1.5, vInfo.y) * step(vInfo.y, 4.5) * .55);
  if (!gl_FrontFacing) alb = mix(alb, vec3(luma(alb) * .7 + .12), .55);
  float cov = step(vInfo.y, 1.5); alb *= mix(1., mix(.9, 1.07, smoothstep(.35, .95, v + abs(vUv.x) * .25)), cov);
  float occ = mix(.68, 1., smoothstep(.1, .62, v)) * mix(1., .9, smoothstep(.6, 1., abs(vUv.x)));
  float rough = .58; vec3 F0 = vec3(.022);
#else
  float occ = mix(.7, 1., smoothstep(.1, .7, v));
  float rough = .8; vec3 F0 = vec3(.014);
#endif
  if (vC1.a > .01) { // structural colour lives in the sheen only; the pigment underneath stays slate
    vec3 Ni = normalize(mix(BN, Nf, .42)); float ndv = sat(dot(Ni, V)), low = vnoise(vP * 38. + 4.);
    float qh = (1. - ndv) * 1.05 + vC2.a * .7 + (low - .5) * .34 + (r1 - .5) * .2;
    vec3 ic = mix(vec3(.034, .104, .066), vec3(.044, .082, .112), smoothstep(.26, .54, qh));
    ic = mix(ic, vec3(.096, .040, .092), smoothstep(.46, .82, qh)); ic = mix(ic, vec3(.125, .078, .070), smoothstep(1., 1.4, qh));
    float k = sat(vC1.a) * mix(.45, 1., barb - .1);
    float glow = .45 + .75 * smoothstep(.25, .75, vnoise(vP * 52. + 9.));
    alb = mix(alb, alb * .74 + ic * .055, k * .8); F0 = mix(F0, ic * .8 * glow, k); rough = mix(rough, .5, k); occ *= mix(1., .92, k);
  }
  vec3 L = uSunDir; float ndl = dot(Nd, L), wrap = sat((ndl + .35) / 1.35); wrap *= wrap * .3 + .7;
#ifdef FLIGHT
  vec3 up = BN * (dot(BN, L) < 0. ? -1. : 1.); float sv = sunVis(vP + up * .024, up, gl_FragCoord.xy, .008), ndb = abs(dot(BN, V)); // a stack of vanes is thinner than the shadow map can tell: ask for the side the sun is on, the light then shines through
#else
  float sv = sunVis(vP, BN, gl_FragCoord.xy, .003), ndb = abs(dot(BN, V));
#endif
  float back = sat(dot(-Nd, L) + .2) * vBand.w, fwd = pow(sat(dot(-V, L)), 4.), edge = pow(1. - sat(ndb), 2.2);
#ifdef FLIGHT
  edge *= .22;
#endif
  vec3 pass = sqrt(alb) * mix(vec3(1.), vec3(1.05, .92, .74), .6); // light bleeding through a vane warms up
  vec3 d = uSunCol * sv * (alb * wrap * mix(.75, 1., occ) + pass * alb * back * 1.3 + pass * (.12 + alb) * edge * fwd * 1.25);
  d += uSunCol * PI * sv * specLobe(Nf, V, L, rough, F0) * occ;
  for (int i = 0; i < uLn; i++) {
    vec3 Lp, E = lampAt(i, vP, Lp); float nl = dot(Nd, Lp);
    d += E * (alb * sat((nl + .35) / 1.35) * mix(.75, 1., occ) + pass * alb * sat(-nl) * vBand.w + pass * (.12 + alb) * edge * pow(sat(dot(-V, Lp)), 3.) * 1.4) + E * PI * specLobe(Nf, V, Lp, rough, F0) * occ;
  }
  vec3 ind = alb * mix(ambient(vP, Nd), vec3(luma(ambient(vP, Nd))), .6) * occ * 1.42 * mix(.52, 1.12, smoothstep(-.85, .75, BN.y));
  ind += ambient(vP, -V) * pass * edge * (.05 + alb * .4) * .6 + ambient(vP, reflect(-V, BN)) * edge * .012;
  ind += ambient(vP, reflect(-V, normalize(mix(BN, Nf, .5)))) * F0 * (vC1.a > .01 ? .8 : .7) * occ;
  emit(d * uKey, ind * uKey, a);
}`;

const DEPTH_FRAG = /* glsl */ `
precision highp float; precision highp sampler2DArray;
in vec3 vP; layout(location = 0) out vec4 oD;
#ifdef VANE
uniform sampler2DArray uFeatherA; in vec2 vUv; flat in vec3 vInfo;
#endif
void main() {
#ifdef VANE
  if (texture(uFeatherA, vec3(vUv.x * .5 + .5, vUv.y, vInfo.y)).g < .4) discard;
#endif
  oD = vec4(1.);
}`;

const SOLID_VERT = /* glsl */ `
${SKIN}
in float aKind, aJaw; in vec3 aBone, aGrip; in vec2 aReg; in vec3 aLean; uniform vec4 uPose; // grip L, grip R, jaw, leg visibility
out vec3 vP, vN, vL; out vec2 vUv, vReg; flat out float vKind;
void main() {
  vec3 p = position, n = normal; bool leg = aBone.x >= ${BONE.legL}.; float side = aBone.x >= ${BONE.legR}. ? 1. : 0.;
  p += aGrip * mix(uPose.x, uPose.y, side) + aLean * uSleek;
  if (aKind < .5 && !leg) p += n * swell(aReg.x, smoothstep(-.35, .75, n.z)) * .85;
  if (aJaw > .5) { float a = uPose.z * .5, c = cos(a), s = sin(a); vec3 J = vec3(${JAW.join(', ')}); vec3 q = p - J; p = J + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); }
  mat4 B = bone(aBone); vP = (B * vec4(p, 1.)).xyz; vN = normalize(mat3(B) * n); vL = position; vUv = uv; vReg = aReg; vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const SOLID_FRAG = /* glsl */ `
precision highp float;
#define SUN_BLOCK 5
#define SUN_TAPS 8
${COMMON}${NOISE}${LIGHT}${OUT}
uniform vec3 uSkinHead, uSkinNeck, uSkinBody, uBeak, uFoot;
in vec3 vP, vN, vL; in vec2 vUv, vReg; flat in float vKind;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0. && vKind < .5) N = -N;
  vec3 alb, F0 = vec3(.04); float rough = .6, occ = 1., sss = 0.;
  int k = int(vKind + .5); vec3 q = vL * 1000.; float bump = 0.;
  if (k == 0) {
    alb = mix(uSkinBody, uSkinNeck, smoothstep(29., 35., vReg.x)); alb = mix(alb, uSkinHead, smoothstep(38.5, 41.5, vReg.x));
    float f = vnoise(q * vec3(2.6, 2.6, 1.3)); alb *= .8 + .3 * f; occ = mix(.8, .94, smoothstep(30., 37., vReg.x)); rough = .8;
  } else if (k == 1) {
    float g = fbm(vec3(q.x * 1.4, q.y * 1.4, q.z * .35)); alb = uBeak * (.7 + .6 * g) * mix(1.25, .8, vReg.x);
    alb += .05 * smoothstep(.7, 1., g); rough = .34 + .2 * g; bump = g * .35;
    if (vReg.y < .5) alb *= mix(.45, 1., smoothstep(.0, .35, abs(vUv.x - .5) < .25 ? 1. : abs(abs(vUv.x - .5) - .25) * 8.));
  } else if (k == 2) {
    float g = fbm(q * 1.7), pit = vnoise(q * 5.); alb = mix(vec3(.62, .57, .55), vec3(.86, .83, .80), g) * (.86 + .2 * pit);
    alb = mix(alb, vec3(.42, .30, .28), smoothstep(.72, 1., vReg.x) * .5); rough = .85; bump = g * 1.1 + pit * .3; sss = .35;
  } else if (k == 3) {
    float a = abs(vUv.x - .5) * 2., row = vReg.x * .62 + (a > .5 ? .5 : 0.), pl = abs(fract(row) - .5) * 2., ed = smoothstep(.72, .98, pl);
    float g = fbm(q * .9), sd = smoothstep(.42, .5, abs(a - .5));
    alb = uFoot * (.72 + .5 * g); alb = mix(alb, alb * .55 + vec3(.16, .10, .09), ed * .75); alb = mix(alb, vec3(.42, .34, .31), smoothstep(.45, .85, vnoise(q * 1.6) * .6 + vnoise(q * 5.) * .4) * .38);
    bump = (1. - ed) * .9 + sd * .25 + g * .3; rough = .5; sss = .45;
  } else if (k == 4) { alb = vec3(.028, .024, .023) * (1. + vnoise(q * 3.)); rough = .3; }
  else { float w = sin(vReg.x * 22. + vnoise(q * 2.) * 3.); alb = mix(vec3(.15, .138, .138), vec3(.29, .265, .26), .5 + .5 * w) * mix(.3, 1., smoothstep(0., .4, vReg.x)); alb = mix(alb, uSkinHead, smoothstep(.5, .95, vReg.x)); bump = w * .16; rough = .55; sss = .3; }
  vec3 dx = dFdx(vP), dy = dFdy(vP); float hx = dFdx(bump), hy = dFdy(bump); vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1);
  N = normalize(abs(det) * N - sign(det) * (hx * r1 + hy * r2) * .00042);
  float ndl = dot(N, uSunDir), sv = sunVis(vP, N, gl_FragCoord.xy, .0015);
  vec3 wrap = sat((vec3(ndl) + sss * vec3(1., .35, .25)) / (1. + sss * vec3(1., .35, .25)));
  vec3 d = uSunCol * sv * (alb * wrap + PI * specLobe(N, V, uSunDir, rough, F0));
  for (int i = 0; i < uLn; i++) { vec3 L, E = lampAt(i, vP, L); d += E * (alb * sat((vec3(dot(N, L)) + sss * vec3(1., .35, .25)) / (1. + sss * vec3(1., .35, .25))) + PI * specLobe(N, V, L, rough, F0)); }
  d += envSpec(vP, N, V, rough, F0, occ * .9);
  emit(d, alb * mix(ambient(vP, N), vec3(luma(ambient(vP, N))), .4) * occ * 1.42, 1.);
}`;

const EYE_VERT = /* glsl */ `
${SKIN}
in vec3 aLocal, aAx, aAy, aAz; out vec3 vP, vLo; flat out vec3 vX, vY, vZ;
void main() { mat4 B = uBones[${BONE.head}]; vP = (B * vec4(position, 1.)).xyz; vLo = aLocal; vX = mat3(B) * aAx; vY = mat3(B) * aAy; vZ = mat3(B) * aAz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

const EYE_FRAG = /* glsl */ `
precision highp float;
#define SUN_BLOCK 4
#define SUN_TAPS 4
${COMMON}${NOISE}${LIGHT}${OUT}
uniform vec3 uIris, uIrisIn, uSkinHead; uniform float uBlink, uPupil;
in vec3 vP, vLo; flat in vec3 vX, vY, vZ;
void main() {
  vec3 l = normalize(vLo), V = normalize(cameraPosition - vP); mat3 M = mat3(vX, vY, vZ); vec3 N = normalize(M * l);
  vec3 Vl = V * M; float lid = max(l.y - mix(.74, -.06, uBlink), mix(-.86, -.1, uBlink) - l.y);
  vec3 d = vec3(0.), ind = vec3(0.); float sv = sunVis(vP, N, gl_FragCoord.xy, .002); vec3 amb = ambient(vP, N);
  vec3 lampE = vec3(0.), Lp = vec3(0, 1, 0);
  if (uLn > 0) lampE = lampAt(0, vP, Lp);
  if (lid > 0.) {
    float w = sin(lid * 60.); vec3 alb = mix(uSkinHead, vec3(.24, .215, .21), .6) * (.85 + .15 * w) * smoothstep(0., .05, lid + .012);
    d = alb * (uSunCol * sv * sat(dot(N, uSunDir)) + lampE * sat(dot(N, Lp))); ind = alb * amb; d += envSpec(vP, N, V, .5, vec3(.04), .7);
  } else {
    vec3 R = refract(-Vl, l, 1. / 1.35); float t = (.58 - l.z) / min(R.z, -.05); vec2 ip = l.xy + R.xy * max(t, 0.); float r = length(ip), an = atan(ip.y, ip.x);
    float fib = vnoise(vec3(an * 9., r * 5., 2.)) * .6 + vnoise(vec3(an * 26., r * 9., 7.)) * .4;
    vec3 ir = mix(uIrisIn, uIris, smoothstep(uPupil + .02, uPupil + .22, r + (fib - .5) * .1)) * (.34 + .72 * fib);
    ir *= smoothstep(.80, .60, r); ir = mix(vec3(.004), ir, smoothstep(uPupil - .015, uPupil + .02, r));
    ir = mix(ir, vec3(.010, .006, .005), smoothstep(.52, .74, r));
    vec3 In = normalize(M * normalize(vec3(-ip * .9, 1.)));
    float shade = smoothstep(.8, .05, l.y) * .7 + .3; ir *= mix(.45, 1., smoothstep(.76, .3, l.y));
    d = ir * (uSunCol * sv * sat(dot(In, uSunDir) + .15) * 1.3 + lampE * sat(dot(In, Lp) + .15) * 1.3); ind = ir * amb * 1.25 * shade;
    d += uSunCol * PI * sv * specLobe(N, V, uSunDir, .1, vec3(.03)) + lampE * PI * specLobe(N, V, Lp, .12, vec3(.03));
    d += envSpec(vP, N, V, .03, vec3(.032), 1.) * 1.35;
  }
  emit(d, ind, 1.);
}`;

const mk = ({ defines, ...o }) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { DYNAMIC: 1, ...defines }, ...o });

export function birdMaterials(atlas, per) {
  const lit = () => ({ ...LIGHT_UNIFORMS(), uFeatherA: { value: atlas[0] }, uFeatherB: { value: atlas[1] }, ...per });
  const dep = () => ({ uFeatherA: { value: atlas[0] }, ...per });
  const A2C = { side: THREE.DoubleSide, alphaToCoverage: true };
  return {
    contour: mk({ uniforms: lit(), vertexShader: FEATHER_VERT, fragmentShader: FEATHER_FRAG, ...A2C }),
    flight: mk({ uniforms: lit(), vertexShader: FEATHER_VERT, fragmentShader: FEATHER_FRAG, defines: { FLIGHT: 1 }, ...A2C }),
    solid: mk({ uniforms: lit(), vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide }),
    eye: mk({ uniforms: lit(), vertexShader: EYE_VERT, fragmentShader: EYE_FRAG }),
    contourDepth: mk({ uniforms: dep(), vertexShader: FEATHER_VERT, fragmentShader: DEPTH_FRAG, defines: { VANE: 1 }, side: THREE.DoubleSide }),
    flightDepth: mk({ uniforms: dep(), vertexShader: FEATHER_VERT, fragmentShader: DEPTH_FRAG, defines: { VANE: 1, FLIGHT: 1 }, side: THREE.DoubleSide }),
    solidDepth: mk({ uniforms: dep(), vertexShader: SOLID_VERT, fragmentShader: DEPTH_FRAG, side: THREE.DoubleSide }),
  };
}
export { NECK };
