import * as THREE from 'three';
import { COMMON } from '../shaders/chunks.js';

/** Draws every vane type once on the GPU (barbs, rachis, splits, fuzz) into a mip-mapped texture array. */
const FRAG = /* glsl */ `
precision highp float;
${COMMON}
uniform float uLayer; in vec2 vUv;
layout(location = 0) out vec4 oA; layout(location = 1) out vec4 oB;
float n1(float x, float s) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash2(vec2(i, s)), hash2(vec2(i + 1., s)), f); }
void main() {
  float x = vUv.x * 2. - 1., y = vUv.y; int L = int(uLayer + .5);
  float wl = 1., wr = 1., xr = 0., soft = .12, slope = .28, nb = 60., raggy = .09, tip = 1., rach = .022;
  if (L == 0) { wl = wr = .97 * sqrt(sat(1. - pow(abs(y - .56) / .455, 2.5))); soft = .5; nb = 52.; slope = .62; raggy = .42; rach = .011; }
  if (L == 1) { wl = wr = .97 * pow(sat(y / .14), .6) * sqrt(sat(1. - pow(sat((y - .7) / .3), 2.3))); soft = .24; nb = 62.; slope = .4; raggy = .16; xr = -.05; wl *= .95; wr *= 1.04; }
  if (L == 6) { wl = wr = .97 * pow(sat(y / .16), .6) * pow(sat(1. - pow(sat((y - .52) / .48), 2.1)), .62); soft = .2; nb = 60.; slope = .32; raggy = .12; }
  if (L == 2) { xr = -.24; float t = sqrt(sat(1. - pow(sat((y - .9) / .1), 2.2))) * pow(sat(y / .07), .5); wl = .73 * t; wr = 1.2 * t; soft = .05; nb = 150.; slope = .13; raggy = .035; }
  if (L == 3) { xr = mix(-.42, -.3, smoothstep(.4, 1., y)); float t = pow(sat(1. - pow(sat((y - .55) / .45), 2.6)), .75) * pow(sat(y / .05), .5); wl = mix(.5, .4, y) * t; wr = mix(1.36, .95, smoothstep(.45, .9, y)) * t; soft = .045; nb = 210.; slope = .085; raggy = .03; }
  if (L == 4) { xr = -.05; float t = sqrt(sat(1. - pow(sat((y - .935) / .065), 2.4))) * pow(sat(y / .06), .5) * mix(.8, 1., y); wl = .9 * t; wr = 1.02 * t; soft = .05; nb = 170.; slope = .12; raggy = .035; }
  if (L == 5) { wl = wr = .98 * sqrt(sat(1. - pow(abs(y - .5) / .5, 2.2))); soft = .5; nb = 42.; slope = .5; raggy = .5; rach = .012; }
  xr += .02 * sin(y * 3. + uLayer);
  float d = x - xr, sd = d < 0. ? 0. : 1., w = d < 0. ? wl : wr, ad = abs(d), q = ad / max(w, .001);
  float wob = (n1(ad * 5. + y * 3., 3. + sd) - .5) * .012 * (L == 5 ? 6. : 1.);
  float barb = (y - ad * slope + ad * ad * slope * .22 + wob) * nb;
  float bi = floor(barb), bf = fract(barb), rb = hash2(vec2(bi, sd + uLayer * 7.));
  float cl = n1(barb * .11, sd * 5. + uLayer + 2.), per = L == 0 ? 7. : 17., gi = floor(barb / per), gr = hash2(vec2(gi, sd * 3. + uLayer + 11.));
  float slit = abs(fract(barb / per) - .5) * per, open0 = max(q - (.35 + .5 * fract(gr * 7.3)), 0.) * per * .34, sp = (gr > (L == 0 ? .25 : L > 1 && L < 5 ? .92 : .74) ? 1. : 0.) * smoothstep(open0 + .5, open0 - .3, slit) * step(.001, open0);
  float edge = 1. - raggy * rb;
  float al = 1. - smoothstep(edge - soft, edge, q);
  al *= 1. - sp;
  float line = smoothstep(.22, .5, abs(bf - .5));
  float open = smoothstep(.2, .95, q) * (L == 0 ? .85 : L == 5 ? 1. : .22);
  al *= 1. - line * open;
  if (L == 5) al *= smoothstep(.5, .12, abs(bf - .5)) * (.55 + .45 * rb) * (1. - .3 * q);
  float r = smoothstep(rach * (1.35 - .8 * y), rach * .25, ad) * smoothstep(1., .9, y);
  al = max(al, r * step(y, .97));
  if (w < .004) al = r;
  float shade = 1. - .17 * line * (.35 + .65 * q) + (rb - .5) * .11 + (cl - .5) * .1 - .06 * smoothstep(.6, 1., q);
  float h = .55 * (1. - line) + .35 * rb * .4 + 2.4 * r - 1.6 * q * q + .8 * (1. - smoothstep(0., .13, ad));
  vec2 g = vec2(dFdx(h), dFdy(h)) * vec2(1.9, 3.4);
  vec3 N = normalize(vec3(-g, 1.));
  oA = vec4(shade * .8, al, r, line);
  oB = vec4(N.xy * .5 + .5, h * .25 + .5, 1.);
}`;

export function makeFeatherAtlas(renderer) {
  const W = 512, H = 1024, D = 7;
  const rt = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uLayer: { value: 0 } }, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera();
  quad.frustumCulled = false;
  const data = [new Uint8Array(W * H * 4 * D), new Uint8Array(W * H * 4 * D)];
  const prev = renderer.getRenderTarget();
  for (let l = 0; l < D; l++) {
    mat.uniforms.uLayer.value = l;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(quad, cam);
    for (let k = 0; k < 2; k++) renderer.readRenderTargetPixels(rt, 0, 0, W, H, data[k].subarray(l * W * H * 4, (l + 1) * W * H * 4), undefined, k);
  }
  renderer.setRenderTarget(prev);
  rt.dispose(); mat.dispose(); quad.geometry.dispose();
  return data.map((d) => {
    const t = new THREE.DataArrayTexture(d, W, H, D);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };
    return t;
  });
}
