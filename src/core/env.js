import * as THREE from 'three';
import { shared } from './shared.js';
import { COMMON } from '../shaders/chunks.js';

const DECODE = 'vec3 dec(vec3 c) { return pow(c, vec3(3.2)) * 24.; }';
const PREFILTER = /* glsl */ `precision highp float; ${COMMON} ${DECODE}
uniform sampler2D tEq; uniform int uFace; uniform float uRough; in vec2 vUv; out vec4 o;
vec3 eq(vec3 d, float l) { return dec(textureLod(tEq, vec2(atan(d.x, -d.z) / (2. * PI) + .5, asin(clamp(d.y, -1., 1.)) / PI + .5), l).rgb); }
void main() {
  vec2 p = vUv * 2. - 1.; vec3 N = uFace == 0 ? vec3(1., -p.y, -p.x) : uFace == 1 ? vec3(-1., -p.y, p.x) : uFace == 2 ? vec3(p.x, 1., p.y) : uFace == 3 ? vec3(p.x, -1., -p.y) : uFace == 4 ? vec3(p.x, -p.y, 1.) : vec3(-p.x, -p.y, -1.);
  N = normalize(N); if (uRough < .01) { o = vec4(eq(N, 0.), 1.); return; }
  vec3 T = normalize(cross(abs(N.y) < .99 ? vec3(0, 1, 0) : vec3(1, 0, 0), N)), B = cross(N, T), c = vec3(0.); float w = 0., a = uRough * uRough, r0 = hash2(gl_FragCoord.xy);
  for (int i = 0; i < 160; i++) {
    float u = (float(i) + .5) / 160., f = float(i) * 2.39996323 + r0 * 6.28, ct = sqrt((1. - u) / (1. + (a * a - 1.) * u)), st = sqrt(1. - ct * ct);
    vec3 H = T * (st * cos(f)) + B * (st * sin(f)) + N * ct, L = reflect(-N, H); float nl = dot(N, L); if (nl > 0.) { c += min(eq(L, 1.5 + uRough * 3.), vec3(14.)) * nl; w += nl; }
  }
  o = vec4(c / w, 1.);
}`;

const SKY_FRAG = /* glsl */ `precision highp float; ${COMMON} ${DECODE}
layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oIndirect;
uniform sampler2D tSky; uniform vec3 uCamPos; uniform float uGain, uTime, uStars; uniform vec3 uGlowDir, uGlowCol; in vec3 vD;
void main() {
  vec3 d = normalize(vD); float az = degrees(atan(d.x, -d.z)), el = degrees(asin(d.y));
  float w = (fbm(vec3(az * .06, el * .09, uTime * .008)) - .5) * smoothstep(2., 24., el);
  vec3 c = dec(texture(tSky, vec2((az + 100. + w * 1.6) / 200., (el + 12. + w * .9) / 70.)).rgb) * uGain;
  float g = sat(dot(d, uGlowDir)); c += uGlowCol * (pow(g, 900.) * 6. + pow(g, 90.) * .35);
  if (uStars > 0.) { vec3 q = d * 210., i = floor(q); float h = hash3(i), s = smoothstep(.55, .0, length(fract(q) - .5 - (vec3(hash3(i + 3.), hash3(i + 7.), hash3(i + 11.)) - .5) * .5)); c += step(.992, h) * s * s * uStars * (.4 + .6 * sin(uTime * (1. + h * 3.) + h * 90.)) * smoothstep(8., 34., el) * vec3(.8, .9, 1.1); }
  oColor = vec4(c, 1.); oIndirect = vec4(0.);
}`;

export class Env {
  constructor(renderer) {
    this.r = renderer;
    this.size = 128;
    this.levels = 6;
    this.cube = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
    this.cube.texture.mipmaps = Array.from({ length: this.levels }, () => ({}));
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tEq: { value: null }, uFace: { value: 0 }, uRough: { value: 0 } }, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: PREFILTER, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    shared.uEnv.value = this.cube.texture;
    shared.uEnvInfo.value.x = this.levels - 1;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.sky = new THREE.Mesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthWrite: false,
      uniforms: { tSky: { value: null }, uGain: { value: 1 }, uStars: { value: 0 }, uTime: shared.uTime, uGlowDir: shared.uGlowDir, uGlowCol: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: 'out vec3 vD; void main() { vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = mat3(inverse(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: SKY_FRAG,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 900;
  }

  async load(city, look) {
    const L = new THREE.TextureLoader();
    const [sky, env] = await Promise.all([L.loadAsync(`sky/${city}.jpg`), L.loadAsync(`sky/${city}_env.jpg`)]);
    for (const t of [sky, env]) { t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; }
    env.wrapS = THREE.RepeatWrapping;
    this.sky.material.uniforms.tSky.value?.dispose();
    this.sky.material.uniforms.tSky.value = sky;
    this.sky.material.uniforms.uStars.value = look.stars ?? 0;
    this.sky.material.uniforms.uGain.value = shared.uEnvInfo.value.y = look.gain ?? 1;
    this.sky.material.uniforms.uGlowCol.value.setRGB(...(look.glow ?? [0, 0, 0]));
    this.project(env.image, look);
    this.prefilter(env);
    env.dispose();
  }

  /** Second-order spherical harmonics of the photographed sky, stored as irradiance / PI polynomials. */
  project(img, look) {
    const W = 128, H = 64, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data, a = Array.from({ length: 9 }, () => [0, 0, 0]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const th = ((j + 0.5) / H) * Math.PI, ph = ((i + 0.5) / W) * 2 * Math.PI - Math.PI, st = Math.sin(th), dw = (Math.PI / H) * ((2 * Math.PI) / W) * st;
      const X = Math.sin(ph) * st, Y = Math.cos(th), Z = -Math.cos(ph) * st, b = [0.282095, 0.488603 * Y, 0.488603 * Z, 0.488603 * X, 1.092548 * X * Y, 1.092548 * Y * Z, 0.315392 * (3 * Z * Z - 1), 1.092548 * X * Z, 0.546274 * (X * X - Y * Y)];
      for (let k = 0; k < 3; k++) { const v = Math.pow(px[(j * W + i) * 4 + k] / 255, 3.2) * 24 * dw; for (let n = 0; n < 9; n++) a[n][k] += v * b[n]; }
    }
    const A = [1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25], B = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274], T = (look.fill ?? [1, 1, 1]).map((v) => v * (look.gain ?? 1));
    a.forEach((v, n) => shared.uSH.value[n].set(...v.map((q, k) => q * A[n] * B[n] * T[k])));
  }

  prefilter(env) {
    const { r, mat } = this, prev = r.getRenderTarget(), scene = new THREE.Scene();
    scene.add(this.quad);
    mat.uniforms.tEq.value = env;
    for (let m = 0; m < this.levels; m++) for (let f = 0; f < 6; f++) {
      mat.uniforms.uFace.value = f;
      mat.uniforms.uRough.value = m / (this.levels - 1);
      const s = this.size >> m;
      this.cube.viewport.set(0, 0, s, s);
      this.cube.scissor.set(0, 0, s, s);
      r.setRenderTarget(this.cube, f, m);
      r.render(scene, this.cam);
    }
    this.cube.viewport.set(0, 0, this.size, this.size);
    r.setRenderTarget(prev);
  }
}
