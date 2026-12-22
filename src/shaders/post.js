import { COMMON, NOISE, WATER } from './chunks.js';

export const QUAD = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = `precision highp float; precision highp sampler3D; in vec2 vUv;\n${COMMON}`;
const O = 'layout(location = 0) out vec4 o;\n';

export const COPY = `${HEAD}${O}uniform sampler2D tA; void main() { o = texture(tA, vUv); }`;

export const GTAO = /* glsl */ `${HEAD}${NOISE}${O}
uniform sampler2D tDepth; uniform mat4 uInvP; uniform vec4 uAO; uniform vec2 uPx; // radius, proj scale, power
vec3 vp(vec2 uv) { float z = textureLod(tDepth, uv, 0.).r; vec4 h = uInvP * vec4(vec3(uv, z) * 2. - 1., 1.); return h.xyz / h.w; }
void main() {
  float z0 = textureLod(tDepth, vUv, 0.).r; if (z0 >= .99999) { o = vec4(1.); return; }
  vec3 P = vp(vUv), V = normalize(-P);
  vec3 l = P - vp(vUv - vec2(uPx.x, 0)), r = vp(vUv + vec2(uPx.x, 0)) - P, b = P - vp(vUv - vec2(0, uPx.y)), t = vp(vUv + vec2(0, uPx.y)) - P;
  vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float n1 = blue(gl_FragCoord.xy, 5.), n2 = blue(gl_FragCoord.xy, 6.);
  float rp = min(uAO.y * uAO.x / -P.z, .24), vis = 0.; const float SL = 3., ST = 6.;
  for (float s = 0.; s < SL; s++) {
    float ph = PI * (s + n1) / SL; vec2 om = vec2(cos(ph), sin(ph));
    vec3 dv = vec3(om, 0.), od = dv - dot(dv, V) * V, ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax);
    float pl = length(pn), cn = sat(dot(pn, V) / max(pl, 1e-4)), n = sign(dot(od, pn)) * acos(cn);
    float l0 = cos(n + PI * .5), l1 = cos(n - PI * .5), h0 = l0, h1 = l1;
    for (float j = 0.; j < ST; j++) {
      float q = (j + fract(n2 + s * .618)) / ST; q *= q; vec2 off = om * (q * rp + 1.2 * uPx.y) * vec2(uPx.x / uPx.y, 1.);
      vec3 a = vp(vUv + off) - P, c = vp(vUv - off) - P; float la = length(a), lc = length(c);
      h0 = max(h0, mix(l0, dot(a / la, V), sat(1.6 - 1.6 * la / uAO.x))); h1 = max(h1, mix(l1, dot(c / lc, V), sat(1.6 - 1.6 * lc / uAO.x)));
    }
    float a0 = -acos(clamp(h1, -1., 1.)), a1 = acos(clamp(h0, -1., 1.));
    vis += pl * .25 * (2. * cn + 2. * (a0 + a1) * sin(n) - cos(2. * a0 - n) - cos(2. * a1 - n));
  }
  o = vec4(pow(sat(vis / SL), uAO.z), -P.z, 0., 1.);
}`;

export const AOBLUR = /* glsl */ `${HEAD}${O}uniform sampler2D tA; uniform vec2 uPx;
void main() { vec2 c = texture(tA, vUv).rg; float s = 0., w = 0.;
  for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 t = textureLod(tA, vUv + (vec2(x, y) + .5) * uPx, 0.).rg; float k = exp(-abs(t.g - c.g) * 26. / max(c.g, .3)); s += t.r * k; w += k; }
  o = vec4(s / max(w, 1e-4), c.g, 0., 1.); }`;

/** Mirrors the frame in wet roofs and water; falls back to the photographed sky. */
export const SSR = /* glsl */ `${HEAD}${NOISE}${WATER}${O}
uniform sampler2D tInd, tDepth, tPrev; uniform samplerCube uEnv; uniform mat4 uInvVP, uVP, uPrevVP; uniform vec3 uCam; uniform vec4 uEnvInfo, uCanyon, uWet; uniform vec2 uNF; uniform float uTime;
float lin(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
void main() {
  float f = textureLod(tInd, vUv, 0.).a; if (f < .003) { o = vec4(0.); return; }
  float z0 = textureLod(tDepth, vUv, 0.).r; vec4 h = uInvVP * vec4(vec3(vUv, z0) * 2. - 1., 1.); vec3 P = h.xyz / h.w, V = uCam - P; float dist = length(V); V /= dist;
  bool sea = P.y < uWater.x + .25; vec2 sl = sea ? waterSlope(P.xz, dist, uTime) : (noised(P.xz * 7. + uTime * .35).yz * .5 + noised(P.xz * 19. - uTime * .5).yz * .3) * uWet.z;
  vec3 N = normalize(vec3(-sl.x, 1., -sl.y)), R = reflect(-V, N); R.y = abs(R.y) + .002; R = normalize(R);
  float n = blue(gl_FragCoord.xy, 7.), t = (.03 + .05 * n) * max(dist * .12, 1.), hit = 0.; vec3 col = vec3(0.), pp = P; float tp = 0.;
  for (int i = 0; i < 30; i++) {
    vec3 p = P + R * t; vec4 c = uVP * vec4(p, 1.); if (c.w < .05) break; vec2 u = c.xy / c.w * .5 + .5; if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) break;
    float zs = lin(textureLod(tDepth, u, 0.).r), dz = c.w - zs;
    if (dz > .01 && dz < .35 + (t - tp) * 1.6 && zs < uNF.y * .97) {
      float a = tp, b = t; for (int k = 0; k < 5; k++) { float m = .5 * (a + b); vec4 cm = uVP * vec4(P + R * m, 1.); vec2 um = cm.xy / cm.w * .5 + .5; if (cm.w - lin(textureLod(tDepth, um, 0.).r) > .01) b = m; else a = m; }
      vec4 pv = uPrevVP * vec4(P + R * b, 1.); vec2 pu = pv.xy / pv.w * .5 + .5; vec2 e = smoothstep(vec2(0.), vec2(.07), pu) * smoothstep(vec2(0.), vec2(.07), 1. - pu); hit = e.x * e.y; col = min(textureLod(tPrev, pu, 0.).rgb, vec3(40.)); break;
    }
    tp = t; t *= 1.24 + .06 * n; t += .02;
  }
  vec3 env = textureLod(uEnv, R, sea ? .8 : .35).rgb * uEnvInfo.y * mix(uCanyon.z * 1.4, 1., smoothstep(-uCanyon.y, .5, P.y + dist * .1 - uCanyon.x + (sea ? 9. : 0.)));
  o = vec4(mix(env, col, hit) * f, 1.);
}`;

/** Low mist and light shafts: marches both shadow cascades towards the sun. */
export const FOG = /* glsl */ `${HEAD}${NOISE}${O}
uniform sampler2D tDepth, tHist, uSunMap, uSunFar; uniform samplerCube uEnv; uniform mat4 uInvVP, uSunMat, uSunMatFar, uPrevVP; uniform vec3 uCam, uSunDir, uSunCol, uGlowDir; uniform vec4 uFog, uEnvInfo; uniform float uTime, uBlend;
float hg(float c, float g) { float k = 1. + g * g - 2. * g * c; return (1. - g * g) / (4. * PI * k * sqrt(k)); }
void main() {
  float z = textureLod(tDepth, vUv, 0.).r; vec4 h = uInvVP * vec4(vec3(vUv, z) * 2. - 1., 1.); vec3 P = h.xyz / h.w, d = P - uCam; float L = length(d); d /= L; L = min(L, uFog.w);
  float n = blue(gl_FragCoord.xy, 0.); const int S = 30; float c = dot(d, uGlowDir), T = 1., tp = 0.;
  float ps = .62 * hg(c, .78) + .38 * hg(c, .18); vec3 acc = vec3(0.), sky = textureLod(uEnv, vec3(d.x, max(d.y, .04), d.z), 4.).rgb * uEnvInfo.y;
  for (int i = 0; i < S; i++) {
    float q = (float(i) + n) / float(S), t = L * q * sqrt(q), dt = t - tp; tp = t; vec3 p = uCam + d * t;
    float w = vnoise(p * .09 + vec3(uTime * .06, -uTime * .02, uTime * .02)) * .65 + vnoise(p * .31 - vec3(uTime * .11, uTime * .03, 0.)) * .35;
    float dens = uFog.x * exp(-max(p.y - uFog.z, 0.) * uFog.y) * (.25 + 1.5 * w * w);
    vec3 s = (uSunMat * vec4(p, 1.)).xyz; float v = 1.;
    if (all(lessThan(abs(s.xy - .5), vec2(.49))) && s.z < 1.) v = step(s.z - .0004, textureLod(uSunMap, s.xy, 0.).r);
    s = (uSunMatFar * vec4(p, 1.)).xyz; if (all(lessThan(abs(s.xy - .5), vec2(.495))) && s.z < 1.) v *= step(s.z - .0006, textureLod(uSunFar, s.xy, 0.).r); // both maps, or the near one shows as a bright box in the haze
    acc += T * dens * dt * (uSunCol * (PI * ps * v) + sky * .42); T *= exp(-dens * dt);
  }
  vec4 cur = vec4(min(acc, vec3(60.)), T), pv = uPrevVP * vec4(uCam + d * min(L, 40.), 1.); vec2 pu = pv.xy / pv.w * .5 + .5;
  if (uBlend < 1. && all(greaterThan(pu, vec2(0.))) && all(lessThan(pu, vec2(1.)))) { vec4 hi = texture(tHist, pu); float k = max(uBlend, sat(abs(luma(hi.rgb) - luma(cur.rgb)) / (luma(hi.rgb) + luma(cur.rgb) + .02) - .7) * .5); cur = mix(hi, cur, k); }
  o = cur;
}`;

export const COMPOSITE = /* glsl */ `${HEAD}${O}uniform sampler2D tColor, tInd, tAO, tFog, tDepth, tSSR; uniform samplerCube uEnv; uniform vec2 uPx, uNF; uniform vec4 uHaze, uEnvInfo; uniform vec3 uCam, uHazeTint; uniform mat4 uInvVP;
float lin(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
void main() {
  vec4 c = texture(tColor, vUv), i = texture(tInd, vUv); float zd = texture(tDepth, vUv).r, z = lin(zd), ao = 0., w = 0.; vec4 f = vec4(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 u = vUv + (vec2(x, y) - .5) * uPx * 2.; vec2 a = texture(tAO, u).rg; float k = 1. / (.004 + abs(a.g - z) / max(z, .2)); ao += a.r * k; w += k; f += texture(tFog, u) * .25; }
  ao /= w; vec3 col = c.rgb; vec4 h = uInvVP * vec4(vec3(vUv, zd) * 2. - 1., 1.); vec3 d = h.xyz / h.w - uCam; float dist = length(d); d /= dist;
  if (zd < .99999) {
    vec3 tint = i.rgb / max(luma(i.rgb), 1e-4), mb = pow(vec3(ao), mix(vec3(1.), 1. / (1. + tint * .35), .8));
    vec4 r = texture(tSSR, vUv); col = c.rgb * mix(1., ao, .2) + i.rgb * mb + r.rgb;
    float hf = 1. - exp(-max(dist - uHaze.z, 0.) * uHaze.x * exp(-max(uCam.y + d.y * dist * .5 - uHaze.w, 0.) * uHaze.y));
    vec3 hc = textureLod(uEnv, normalize(vec3(d.x, max(d.y, .015) + .012, d.z)), 2.2).rgb * uEnvInfo.y * uHazeTint; col = mix(col, hc, hf);
  }
  o = vec4(max(col * f.a + f.rgb, 0.), 1.);
}`;

export const TAA = /* glsl */ `${HEAD}${O}uniform sampler2D tCur, tHist, tDepth, tInd; uniform mat4 uInvVP, uVP, uPrevVP; uniform vec2 uPx; uniform float uBlend, uExpo; uniform vec3 uMove[16];
vec3 Y(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 iY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 tm(vec3 c) { return c / (1. + luma(c) * uExpo); } vec3 itm(vec3 c) { return c / max(1. - luma(c) * uExpo, .002); }
vec3 cat(sampler2D t, vec2 uv) { vec2 s = 1. / uPx, p = uv * s, c = floor(p - .5) + .5, f = p - c; vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.) / s, b = (c + w2 / w12) / s, d = (c + 2.) / s; vec4 r = vec4(0.);
  r += vec4(textureLod(t, vec2(b.x, a.y), 0.).rgb, 1.) * w12.x * w0.y; r += vec4(textureLod(t, vec2(a.x, b.y), 0.).rgb, 1.) * w0.x * w12.y; r += vec4(textureLod(t, b, 0.).rgb, 1.) * w12.x * w12.y; r += vec4(textureLod(t, vec2(d.x, b.y), 0.).rgb, 1.) * w3.x * w12.y; r += vec4(textureLod(t, vec2(b.x, d.y), 0.).rgb, 1.) * w12.x * w3.y;
  return max(r.rgb / r.a, 0.); }
void main() {
  vec3 m1 = vec3(0.), m2 = vec3(0.), cur = vec3(0.); float zc = 1.; vec2 zo = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(x, y) * uPx; vec3 c = Y(tm(textureLod(tCur, u, 0.).rgb)); m1 += c; m2 += c * c; if (x == 0 && y == 0) cur = c; float z = textureLod(tDepth, u, 0.).r; if (z < zc) { zc = z; zo = vec2(x, y); } }
  m1 /= 9.; vec3 sg = sqrt(max(m2 / 9. - m1 * m1, 0.));
  vec4 h = uInvVP * vec4(vec3(vUv + zo * uPx, zc) * 2. - 1., 1.); vec4 P = vec4(h.xyz / h.w, 1.); float tg = textureLod(tInd, vUv + zo * uPx, 0.).a, dyn = step(tg, -.5); vec4 a = uVP * P, b = uPrevVP * (P - vec4(uMove[clamp(int(-tg - .5), 0, 15)] * dyn, 0.)); vec2 mv = (a.xy / a.w - b.xy / b.w) * .5, hu = vUv - mv;
  float k = uBlend; if (any(lessThan(hu, vec2(0.))) || any(greaterThan(hu, vec2(1.)))) k = 1.;
  vec3 hi = Y(tm(cat(tHist, hu))), e = sg * 1.35 + .0008, dl = hi - m1; vec3 un = abs(dl / e); float mx = max(un.x, max(un.y, un.z)); if (mx > 1.) hi = m1 + dl / mx;
  k = mix(k, min(k * 2.2, 1.), sat(length(mv / uPx) * .12)); k = max(k, dyn * mix(.22, .72, step(.15, fract(-tg))));
  o = vec4(max(itm(max(iY(mix(hi, cur, k)), 0.)), 0.), 1.);
}`;

/** Shutter blur from camera travel; the hero stays sharp because it moves with the lens. */
export const MOTION = /* glsl */ `${HEAD}${NOISE}${O}uniform sampler2D tA, tDepth, tInd; uniform mat4 uInvVP, uVP, uPrevVP; uniform vec2 uPx; uniform vec3 uMove[16]; uniform float uShutter;
void main() {
  float z = textureLod(tDepth, vUv, 0.).r, tg = textureLod(tInd, vUv, 0.).a, dyn = step(tg, -.5); vec4 h = uInvVP * vec4(vec3(vUv, z) * 2. - 1., 1.), P = vec4(h.xyz / h.w, 1.), a = uVP * P, b = uPrevVP * (P - vec4(uMove[clamp(int(-tg - .5), 0, 15)] * dyn, 0.));
  vec2 mv = (a.xy / a.w - b.xy / b.w) * .5 * uShutter; float l = length(mv / uPx); vec3 c = textureLod(tA, vUv, 0.).rgb; if (l < .8 || dyn > .5) { o = vec4(c, 1.); return; }
  mv *= min(1., 42. / l); float n = blue(gl_FragCoord.xy, 8.) - .5, w = 1.;
  for (int i = 0; i < 9; i++) { vec2 u = vUv + mv * ((float(i) + n + .5) / 9. - .5); float k = 1. - smoothstep(-.1, -.6, textureLod(tInd, u, 0.).a); c += textureLod(tA, u, 0.).rgb * k; w += k; }
  o = vec4(c / w, 1.);
}`;

export const DOF = /* glsl */ `${HEAD}${NOISE}${O}uniform sampler2D tA, tDepth; uniform vec2 uPx, uNF; uniform vec4 uDof; // focus, aperture scale, max radius px
float lin(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
float coc(float z) { float c = (1. / uDof.x - 1. / z) * uDof.y; return clamp(abs(c) - .55, 0., uDof.z); }
void main() {
  float cz = lin(textureLod(tDepth, vUv, 0.).r), cs = coc(cz); vec3 col = textureLod(tA, vUv, 0.).rgb; float tot = 1., r = .9, ph = blue(gl_FragCoord.xy, 2.) * 6.28318, st = max(uDof.z / 11., .5);
  vec3 c0 = col;
  for (int i = 0; i < 90; i++) { if (r > uDof.z) break; float t = float(i) * 2.39996323 + ph; vec2 u = vUv + vec2(cos(t), sin(t)) * uPx * r;
    vec3 s = min(textureLod(tA, u, 0.).rgb, vec3(90.)); float z = lin(textureLod(tDepth, u, 0.).r), sz = coc(z); if (z > cz) sz = min(sz, cs * 2.); float m = smoothstep(r - .7, r + .7, sz); col += mix(col / tot, s, m); tot++; r += st / r * 1.0; }
  o = vec4(mix(c0, col / tot, smoothstep(0., .6, max(cs, .0) + step(.0001, abs(dot(col / tot - c0, vec3(1.)))))), 1.);
}`;

export const DOWN = /* glsl */ `${HEAD}${O}uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 d) { vec3 c = textureLod(tA, vUv + d * uPx, 0.).rgb; return uFirst > .5 ? c / (1. + luma(c) * .02) : c; }
void main() { vec3 a = s(vec2(-1, 1)), b = s(vec2(1, 1)), c = s(vec2(-1, -1)), d = s(vec2(1, -1)), e = s(vec2(0)); vec3 f = s(vec2(-2, 2)), g = s(vec2(0, 2)), h = s(vec2(2, 2)), i = s(vec2(-2, 0)), j = s(vec2(2, 0)), k = s(vec2(-2, -2)), l = s(vec2(0, -2)), m = s(vec2(2, -2));
  o = vec4((a + b + c + d) * .125 + e * .125 + (f + h + k + m) * .03125 + (g + i + j + l) * .0625, 1.); }`;
export const UP = /* glsl */ `${HEAD}${O}uniform sampler2D tA, tB; uniform vec2 uPx; uniform float uK;
vec3 s(float x, float y) { return textureLod(tA, vUv + vec2(x, y) * uPx, 0.).rgb; }
void main() { vec3 c = (s(0., 0.) * 4. + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16.; o = vec4(mix(textureLod(tB, vUv, 0.).rgb, c, uK), 1.); }`;

export const METER = /* glsl */ `${HEAD}${O}uniform sampler2D tA; void main() { vec3 c = vec3(0.); for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) c += textureLod(tA, vUv + (vec2(x, y) - 1.) * .005, 0.).rgb / 9.; float l = log2(clamp(luma(c), .0006, 24.)); vec2 q = vUv - vec2(.5, .47); float w = exp(-dot(q, q) * 5.) + .06; o = vec4(l * w, w, 0., 1.); }`;
export const ADAPT = /* glsl */ `${HEAD}${O}uniform sampler2D tA, tPrev; uniform vec4 uK; void main() { vec2 m = textureLod(tA, vec2(.5), 6.).rg; float l = m.r / max(m.g, 1e-4), p = texture(tPrev, vec2(.5)).r; float s = l > p ? uK.x : uK.y; o = vec4(uK.z > .5 ? l : mix(p, l, s), 0., 0., 1.); }`;

export const FINAL = /* glsl */ `${HEAD}${NOISE}${O}
uniform sampler2D tA, tBloom, tExpo; uniform vec2 uPx, uOut; uniform vec4 uGrade, uLook; uniform vec3 uShadowTint, uHighTint; uniform float uFade, uTime, uSharp;
// AgX (Troy Sobotka), Rec.709 fit by Benjamin Wrensch
vec3 agx(vec3 v) {
  const mat3 M = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  v = M * v; v = clamp((log2(max(v, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = v * v, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232;
}
vec3 agxEotf(vec3 v) { const mat3 M = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116); return pow(max(M * v, 0.), vec3(2.2)); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 q = vUv - .5; float r2 = dot(q * vec2(uOut.x / uOut.y, 1.), q * vec2(uOut.x / uOut.y, 1.));
  vec2 ca = q * r2 * .0022; vec3 c; c.r = texture(tA, vUv - ca).r; c.g = texture(tA, vUv).g; c.b = texture(tA, vUv + ca).b;
  vec3 n = (texture(tA, vUv + vec2(uPx.x, 0)).rgb + texture(tA, vUv - vec2(uPx.x, 0)).rgb + texture(tA, vUv + vec2(0, uPx.y)).rgb + texture(tA, vUv - vec2(0, uPx.y)).rgb) * .25;
  float e = exp2(mix(texture(tExpo, vec2(.5)).r, uLook.w, .45)); // half-way eye: dark scenes stay dark
  float ev = uGrade.x * .18 / max(e, 1e-4); float kk = sat(uSharp * 1.); vec3 sh = c + (c - n) * kk; c = max(mix(c, clamp(sh, min(c, n) * .72, max(c, n) * 1.32), 1.), 0.);
  vec3 b = texture(tBloom, vUv).rgb; c = mix(c, b, uGrade.y); c += b * vec3(1., .42, .16) * uGrade.z;
  c *= ev; c *= mix(1., 1. / pow(1. + r2 * 1.15, 2.), uGrade.w);
  c = agx(c); float l = luma(c);
  c = mix(vec3(l), c, uLook.y); c = pow(max(c, 0.), vec3(uLook.x)); c += (uShadowTint - .5) * .1 * (1. - smoothstep(0., .55, l)); c += (uHighTint - .5) * .1 * smoothstep(.35, 1., l);
  c = agxEotf(c); c = srgb(sat(c));
  float g = hash2(gl_FragCoord.xy + fract(uTime * 7.13) * 911.) + hash2(gl_FragCoord.yx * 1.31 + fract(uTime * 5.7) * 577.) - 1.; float gl = luma(c);
  c += g * uLook.z * (.25 + 1.2 * sqrt(max(gl, 0.)) * (1. - gl)); c += (blue(gl_FragCoord.xy, 9.) - .5) / 255.;
  o = vec4(c * uFade, 1.);
}`;
