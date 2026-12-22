export const COMMON = /* glsl */ `
#define PI 3.14159265359
#define sat(x) clamp(x, 0., 1.)
float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float sq(float x) { return x * x; }
float hash1(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float vnoise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float fbm2(vec2 p) { float a = .5, s = 0.; mat2 m = mat2(1.62, 1.18, -1.18, 1.62); for (int i = 0; i < 4; i++) { s += a * vnoise2(p); p = m * p + 9.7; a *= .5; } return s; }
`;

export const NOISE = /* glsl */ `
uniform sampler2D uBlue;
uniform float uFrame;
float blue(vec2 px, float k) { return fract(texelFetch(uBlue, ivec2(px + vec2(37., 71.) * k) & 127, 0).r + uFrame * .61803399); }
vec2 vogel(int i, float n, float phi) { float r = sqrt((float(i) + .5) / n), t = float(i) * 2.39996323 + phi; return r * vec2(cos(t), sin(t)); }
`;

export const WATER = /* glsl */ `
uniform vec4 uWater;
vec3 noised(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), d = hash2(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}
/** Surface slope of open water: swell, chop and cat's paws, filtered by distance. */
vec2 waterSlope(vec2 p, float dist, float t) {
  vec2 s = vec2(0.); float gust = .55 + .9 * smoothstep(.35, .75, vnoise2(p * .035 - vec2(t * .22, t * .05))) * (1. + uWater.w);
  float k = .55 * uWater.z, a = .15; mat2 m = mat2(.8, .6, -.6, .8); vec2 q = p, w = vec2(1.);
  for (int i = 0; i < 5; i++) { float fade = 1. - smoothstep(.25, .9, dist * k * .0032); if (fade <= 0.) break; vec2 g = noised(q * k + t * vec2(.55, .23) * (1. + float(i) * .32)).yz; s += (transpose(w == vec2(1.) ? mat2(1.) : m) * g) * a * fade * (i > 1 ? gust : 1.); q = m * q; w = vec2(0.); k *= 2.17; a *= .74; }
  return s * uWater.y;
}
`;

/** Low sun with two soft shadow cascades, photographed-sky ambient and reflections, small local lamps. Radiance units: E / PI. */
export const LIGHT = /* glsl */ `
uniform vec3 uSunDir, uSunCol; uniform sampler2D uSunMap, uSunFar; uniform mat4 uSunMat, uSunMatFar; uniform vec4 uSunInfo, uSunInfoFar;
uniform vec3 uSH[9]; uniform vec3 uBounce; uniform vec4 uCanyon;
uniform samplerCube uEnv; uniform vec4 uEnvInfo;
uniform vec4 uLp[8]; uniform vec4 uLc[8]; uniform int uLn;
#ifndef SUN_BLOCK
#define SUN_BLOCK 8
#define SUN_TAPS 12
#endif
#define SUN_TAN .0066

float sunFar(vec3 Q, float phi) {
  vec3 s = (uSunMatFar * vec4(Q, 1.)).xyz;
  if (any(greaterThan(abs(s.xy - .5), vec2(.495))) || s.z >= 1.) return 1.;
  float zr = s.z - .22 / uSunInfoFar.z, v = 0.; vec2 r = 1.7 * uSunInfoFar.w * uSunInfoFar.xy;
  for (int i = 0; i < 5; i++) v += step(zr, textureLod(uSunFar, s.xy + vogel(i, 5., phi) * r, 0.).r);
  return v * .2;
}
float sunVis(vec3 P, vec3 N, vec2 px, float push) {
  float phi = blue(px, 0.) * 6.2831853, ndl = dot(N, uSunDir);
  vec3 Q = P + N * uSunInfo.w * (1.4 + 3.2 * (1. - sat(ndl))) + uSunDir * push;
  vec3 s = (uSunMat * vec4(Q, 1.)).xyz;
  if (any(greaterThan(abs(s.xy - .5), vec2(.49))) || s.z >= 1.) return sunFar(P + N * uSunInfoFar.w * 1.6, phi);
  float zr = s.z - .004 / uSunInfo.z, zb = 0., nb = 0.; vec2 R = SUN_TAN * 9. * uSunInfo.xy;
  for (int i = 0; i < SUN_BLOCK; i++) { float d = textureLod(uSunMap, s.xy + vogel(i, float(SUN_BLOCK), phi) * R, 0.).r; if (d < zr) { zb += d; nb++; } }
  if (nb < .5) return 1.;
  zb /= nb;
  vec2 pr = max((zr - zb) * uSunInfo.z * SUN_TAN, .9 * uSunInfo.w) * uSunInfo.xy; float v = 0.; phi += 1.7;
  for (int i = 0; i < SUN_TAPS; i++) v += step(zr, textureLod(uSunMap, s.xy + vogel(i, float(SUN_TAPS), phi) * pr, 0.).r);
  return v / float(SUN_TAPS);
}

vec3 shIrr(vec3 n) { return max(uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * (n.x * n.y) + uSH[5] * (n.y * n.z) + uSH[6] * (3. * n.z * n.z - 1.) + uSH[7] * (n.x * n.z) + uSH[8] * (n.x * n.x - n.y * n.y), 0.); }
float skyVis(vec3 P) { return mix(uCanyon.z, 1., smoothstep(-uCanyon.y, .5, P.y - uCanyon.x)); }
vec3 ambient(vec3 P, vec3 N) { float v = skyVis(P); return shIrr(N) * v + uBounce * (.55 - .45 * N.y) * (.7 - .3 * dot(N.xz, uSunDir.xz)) * (mix(.35, 1., v) + uCanyon.w * (1. - v)); }
vec3 ambientMean(vec3 P) { return uSH[0] * skyVis(P); }

/** Lamp i: returns irradiance / PI at P and the direction towards it. */
vec3 lampAt(int i, vec3 P, out vec3 L) { vec3 D = uLp[i].xyz - P; float d2 = dot(D, D); L = D * inversesqrt(d2 + 1e-5); float w = sat(1. - sq(d2 * uLp[i].w)); return uLc[i].rgb * (w * w / (d2 + .02)); }

float D_GGX(float ndh, float a2) { float d = ndh * ndh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }
float V_Smith(float ndl, float ndv, float a) { float k = a * .5; return .25 / ((ndl * (1. - k) + k) * (ndv * (1. - k) + k)); }
vec3 specLobe(vec3 N, vec3 V, vec3 L, float rough, vec3 F0) {
  vec3 H = normalize(V + L); float a = max(rough * rough, .002);
  float ndl = sat(dot(N, L)), ndv = max(dot(N, V), 1e-3), ndh = sat(dot(N, H)), vdh = sat(dot(V, H));
  vec3 F = F0 + (1. - F0) * pow(1. - vdh, 5.);
  return F * (D_GGX(ndh, a * a) * V_Smith(ndl, ndv, a) * ndl);
}
vec3 envSpec(vec3 P, vec3 N, vec3 V, float rough, vec3 F0, float occ) {
  vec3 R = reflect(-V, N); float ndv = sat(dot(N, V)), hor = sat(1. + 1.4 * dot(R, N)) * mix(.45, 1., smoothstep(-.35, .1, R.y));
  vec3 e = textureLod(uEnv, R, rough * uEnvInfo.x).rgb * uEnvInfo.y * skyVis(P);
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * ndv)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return e * (F0 * ab.x + ab.y) * occ * hor;
}
`;

/** oIndirect.a carries a tag: below 0 = bird number -(id + 1), > 0 = mirror-like horizontal surface (Fresnel reflectance). */
export const OUT = /* glsl */ `
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oIndirect;
uniform float uOneTarget;
#ifdef DYNAMIC
uniform float uId;
#endif
void emitTag(vec3 direct, vec3 indirect, float a, float tag) {
  oColor = vec4(min(direct, vec3(400.)) + indirect * uOneTarget, a);
  oIndirect = vec4(indirect, tag);
}
void emit(vec3 direct, vec3 indirect, float a) {
#ifdef DYNAMIC
#ifdef FLIGHT
  emitTag(direct, indirect, a, uId - .3); // wing: hardly any history
#else
  emitTag(direct, indirect, a, uId);
#endif
#else
  emitTag(direct, indirect, a, 0.);
#endif
}
`;
