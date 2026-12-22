import * as THREE from 'three';
import { shared, pick } from './shared.js';
import * as S from '../shaders/post.js';

const HF = THREE.HalfFloatType, LIN = THREE.LinearFilter, NEAR = THREE.NearestFilter;
const { Vector2, Vector3, Vector4, Matrix4, Color } = THREE;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const u = (value) => ({ value });
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, format: THREE.RGBAFormat, minFilter: LIN, magFilter: LIN, depthBuffer: false, ...o });
const shadowRT = (s) => {
  const t = new THREE.WebGLRenderTarget(s, s, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: NEAR, magFilter: NEAR, generateMipmaps: false });
  t.depthTexture = new THREE.DepthTexture(s, s, THREE.FloatType);
  t.depthTexture.minFilter = t.depthTexture.magFilter = NEAR;
  return t;
};
const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const vx = new Vector3(), vy = new Vector3(), vc = new Vector3(), UP = new Vector3(0, 1, 0);

/** Forward MSAA scene pass, then AO, reflections, volumetrics, temporal AA, lens and film. */
export class Pipeline {
  constructor(renderer, opts = {}) {
    this.r = renderer;
    renderer.autoClear = false;
    this.sunSize = opts.sunSize ?? 4096;
    this.farSize = opts.farSize ?? 2048;
    this.samples = opts.samples ?? 4;
    this.maxPixels = opts.maxPixels ?? 3.7e6;
    this.scale = 1;
    this.frame = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene();
    this.qScene.add(this.quad);
    this.qCam = new THREE.Camera();

    this.dof = { focus: 8, aperture: 9, max: 13, on: true };
    this.fog = new Vector4(0.006, 0.09, 18, 120); // density, height falloff, base, range
    this.haze = new Vector4(1 / 420, 0.02, 14, 20); // density, falloff, start, base
    this.hazeTint = new Color(1, 1, 1);
    this.moves = Array.from({ length: 16 }, () => new Vector3());
    this.grade = { exposure: 1, bloom: 0.05, halation: 0.014, vignette: 0.62, contrast: 1.16, saturation: 1.12, grain: 0.024, shadow: new Color(0.47, 0.5, 0.53), high: new Color(0.55, 0.51, 0.44), fade: 1, sharp: 0.35, key: -1, up: 0.04, down: 0.02, shutter: 0.55 };

    const pass = (frag, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.QUAD, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    const { uBlue, uFrame, uTime } = shared, m4 = () => u(new Matrix4()), v2 = () => u(new Vector2()), move = u(this.moves);
    this.m = {
      copy: pass(S.COPY, { tA: u(null) }),
      ao: pass(S.GTAO, { uBlue, uFrame, tDepth: u(null), uInvP: m4(), uAO: u(new Vector4(0.75, 1, 1.5, 0)), uPx: v2() }),
      aoBlur: pass(S.AOBLUR, { tA: u(null), uPx: v2() }),
      ssr: pass(S.SSR, { ...pick('uBlue', 'uFrame', 'uTime', 'uEnv', 'uEnvInfo', 'uCanyon', 'uWet', 'uWater'), tInd: u(null), tDepth: u(null), tPrev: u(null), uInvVP: m4(), uVP: m4(), uPrevVP: m4(), uCam: u(new Vector3()), uNF: v2() }),
      fog: pass(S.FOG, { ...pick('uBlue', 'uFrame', 'uTime', 'uSunMap', 'uSunMat', 'uSunFar', 'uSunMatFar', 'uSunDir', 'uSunCol', 'uGlowDir', 'uEnv', 'uEnvInfo'), tDepth: u(null), tHist: u(null), uInvVP: m4(), uPrevVP: m4(), uCam: u(new Vector3()), uFog: u(this.fog), uBlend: u(1) }),
      comp: pass(S.COMPOSITE, { ...pick('uEnv', 'uEnvInfo'), tColor: u(null), tInd: u(null), tAO: u(null), tFog: u(null), tDepth: u(null), tSSR: u(null), uPx: v2(), uNF: v2(), uHaze: u(this.haze), uHazeTint: u(this.hazeTint), uCam: u(new Vector3()), uInvVP: m4() }),
      taa: pass(S.TAA, { tCur: u(null), tHist: u(null), tDepth: u(null), tInd: u(null), uInvVP: m4(), uVP: m4(), uPrevVP: m4(), uPx: v2(), uBlend: u(1), uExpo: u(1), uMove: move }),
      motion: pass(S.MOTION, { uBlue, uFrame, tA: u(null), tDepth: u(null), tInd: u(null), uInvVP: m4(), uVP: m4(), uPrevVP: m4(), uPx: v2(), uMove: move, uShutter: u(0.5) }),
      dof: pass(S.DOF, { uBlue, uFrame, tA: u(null), tDepth: u(null), uPx: v2(), uNF: v2(), uDof: u(new Vector4()) }),
      down: pass(S.DOWN, { tA: u(null), uPx: v2(), uFirst: u(0) }),
      up: pass(S.UP, { tA: u(null), tB: u(null), uPx: v2(), uK: u(0.62) }),
      meter: pass(S.METER, { tA: u(null) }),
      adapt: pass(S.ADAPT, { tA: u(null), tPrev: u(null), uK: u(new Vector4(0.05, 0.02, 1, 0)) }),
      final: pass(S.FINAL, { uBlue, uFrame, uTime, tA: u(null), tBloom: u(null), tExpo: u(null), uPx: v2(), uOut: v2(), uGrade: u(new Vector4()), uLook: u(new Vector4()), uShadowTint: u(this.grade.shadow), uHighTint: u(this.grade.high), uFade: u(1), uSharp: u(0.3) }),
    };

    this.near = { rt: shadowRT(this.sunSize), cam: new THREE.OrthographicCamera(), size: this.sunSize, mat: shared.uSunMat, info: shared.uSunInfo };
    this.far = { rt: shadowRT(this.farSize), cam: new THREE.OrthographicCamera(), size: this.farSize, mat: shared.uSunMatFar, info: shared.uSunInfoFar };
    shared.uSunMap.value = this.near.rt.depthTexture;
    shared.uSunFar.value = this.far.rt.depthTexture;
    this.meterRT = RT(64, 64, { format: THREE.RGFormat, minFilter: THREE.LinearMipmapNearestFilter, generateMipmaps: true });
    this.expo = [0, 1].map(() => RT(1, 1, { format: THREE.RedFormat, minFilter: NEAR, magFilter: NEAR }));
    this.vp = new Matrix4(); this.prevVP = new Matrix4(); this.invVP = new Matrix4(); this.invVPj = new Matrix4(); this.vpj = new Matrix4(); this.proj = new Matrix4();
    this.resetFrames = 3;
  }

  setSize(cssW, cssH, dpr) {
    this.css = [cssW, cssH, dpr];
    const oW = Math.round(cssW * dpr), oH = Math.round(cssH * dpr);
    this.r.setPixelRatio(1);
    this.r.setSize(oW, oH, false);
    this.out = [oW, oH];
    const k = Math.min(1, Math.sqrt(this.maxPixels / (oW * oH))) * this.scale;
    const w = Math.max(320, Math.round(oW * k)), h = Math.max(200, Math.round(oH * k));
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    for (const t of this.targets ?? []) t.dispose();
    this.main = RT(w, h, { count: 2, samples: this.samples, depthBuffer: true, minFilter: NEAR, magFilter: NEAR });
    this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = NEAR;
    const hw = w >> 1, hh = h >> 1;
    this.aoA = RT(hw, hh, { format: THREE.RGFormat }); this.aoB = RT(hw, hh, { format: THREE.RGFormat });
    this.fogRT = [RT(hw, hh), RT(hw, hh)];
    this.ssrRT = RT(Math.round(w * 0.6), Math.round(h * 0.6));
    this.comp = RT(w, h); this.hist = [RT(w, h), RT(w, h)]; this.fx = RT(w, h); this.lens = [RT(w, h), RT(w, h)];
    this.bloom = []; let bw = hw, bh = hh;
    for (let i = 0; i < 7; i++) { this.bloom.push([RT(bw, bh), RT(bw, bh)]); bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); }
    this.targets = [this.main, this.aoA, this.aoB, ...this.fogRT, this.ssrRT, this.comp, ...this.hist, this.fx, ...this.lens, ...this.bloom.flat()];
    this.resetFrames = 3;
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qScene, this.qCam);
  }

  /** Texel-snapped orthographic frustum looking down the sun direction. */
  fitSun(c, dir, centre, hw, hh, back, front) {
    vx.crossVectors(UP, dir).normalize(); vy.crossVectors(dir, vx);
    const tx = (hw * 2) / c.size, ty = (hh * 2) / c.size, a = Math.round(centre.dot(vx) / tx) * tx, b = Math.round(centre.dot(vy) / ty) * ty, d = centre.dot(dir);
    vc.set(0, 0, 0).addScaledVector(vx, a).addScaledVector(vy, b).addScaledVector(dir, d);
    const k = c.cam;
    k.left = -hw; k.right = hw; k.bottom = -hh; k.top = hh; k.near = 0.1; k.far = back + front;
    k.position.copy(vc).addScaledVector(dir, back);
    k.up.copy(UP); k.lookAt(vc);
    k.updateProjectionMatrix(); k.updateMatrixWorld();
    c.mat.value.copy(BIAS).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
    c.info.value.set(1 / (hw * 2), 1 / (hh * 2), back + front - 0.1, Math.max(tx, ty));
  }

  drawShadow(c, scene) {
    this.r.setRenderTarget(c.rt);
    this.r.clear();
    this.r.render(scene, c.cam);
  }

  render(scene, camera, fxScene, dt) {
    const { r, m, w, h } = this, f = this.frame++;
    shared.uFrame.value = f % 1024;
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVP.copy(this.vp).invert();
    this.proj.copy(camera.projectionMatrix);
    const jx = halton((f % 16) + 1, 2) - 0.5, jy = halton((f % 16) + 1, 3) - 0.5;
    camera.projectionMatrix.elements[8] += (2 * jx) / w; camera.projectionMatrix.elements[9] += (2 * jy) / h;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.vpj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVPj.copy(this.vpj).invert();

    r.setClearColor(0, 1);
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const depth = this.main.depthTexture, [tColor, tInd] = this.main.textures, reset = this.resetFrames > 0;
    if (f < 2 || reset) this.prevVP.copy(this.vp);
    const H = this.hist[f & 1], Hp = this.hist[1 - (f & 1)], eye = vc.setFromMatrixPosition(camera.matrixWorld);

    let q = m.ao.uniforms;
    q.tDepth.value = depth; q.uInvP.value.copy(camera.projectionMatrixInverse); q.uPx.value.set(1 / this.aoA.width, 1 / this.aoA.height); q.uAO.value.y = camera.projectionMatrix.elements[5] * 0.5;
    this.pass(m.ao, this.aoA);
    q = m.aoBlur.uniforms; q.tA.value = this.aoA.texture; q.uPx.value.set(1 / this.aoA.width, 1 / this.aoA.height);
    this.pass(m.aoBlur, this.aoB);

    q = m.ssr.uniforms; q.tInd.value = tInd; q.tDepth.value = depth; q.tPrev.value = Hp.texture; q.uInvVP.value.copy(this.invVPj); q.uVP.value.copy(this.vpj); q.uPrevVP.value.copy(this.prevVP); q.uCam.value.copy(eye); q.uNF.value.set(camera.near, camera.far);
    this.pass(m.ssr, this.ssrRT);

    const fi = f & 1;
    q = m.fog.uniforms; q.tDepth.value = depth; q.tHist.value = this.fogRT[1 - fi].texture; q.uInvVP.value.copy(this.invVPj); q.uPrevVP.value.copy(this.prevVP); q.uCam.value.copy(eye); q.uBlend.value = reset ? 1 : 0.08;
    this.pass(m.fog, this.fogRT[fi]);

    q = m.comp.uniforms; q.tColor.value = tColor; q.tInd.value = tInd; q.tAO.value = this.aoB.texture; q.tFog.value = this.fogRT[fi].texture; q.tSSR.value = this.ssrRT.texture; q.tDepth.value = depth; q.uPx.value.set(1 / w, 1 / h); q.uNF.value.set(camera.near, camera.far); q.uInvVP.value.copy(this.invVPj); q.uCam.value.copy(eye);
    this.pass(m.comp, this.comp);

    q = m.taa.uniforms; q.tCur.value = this.comp.texture; q.tHist.value = Hp.texture; q.tDepth.value = depth; q.tInd.value = tInd; q.uInvVP.value.copy(this.invVPj); q.uVP.value.copy(this.vp); q.uPrevVP.value.copy(this.prevVP); q.uPx.value.set(1 / w, 1 / h); q.uBlend.value = reset ? 1 : 0.07;
    this.pass(m.taa, H);
    camera.projectionMatrix.copy(this.proj); camera.projectionMatrixInverse.copy(this.proj).invert();

    let src = H;
    if (fxScene) {
      m.copy.uniforms.tA.value = H.texture; this.pass(m.copy, this.fx);
      r.setRenderTarget(this.fx); r.render(fxScene, camera);
      src = this.fx;
    }
    if (this.grade.shutter > 0) {
      q = m.motion.uniforms; q.tA.value = src.texture; q.tDepth.value = depth; q.tInd.value = tInd; q.uInvVP.value.copy(this.invVPj); q.uVP.value.copy(this.vp); q.uPrevVP.value.copy(this.prevVP); q.uPx.value.set(1 / w, 1 / h); q.uShutter.value = this.grade.shutter * Math.min(2, 0.0167 / Math.max(dt, 0.004));
      this.pass(m.motion, this.lens[0]); src = this.lens[0];
    }
    this.prevVP.copy(this.vp);
    if (this.dof.on) {
      q = m.dof.uniforms; q.tA.value = src.texture; q.tDepth.value = depth; q.uPx.value.set(1 / w, 1 / h); q.uNF.value.set(camera.near, camera.far);
      const k = h / 1080; q.uDof.value.set(this.dof.focus, this.dof.aperture * k, this.dof.max * k, 0);
      this.pass(m.dof, this.lens[1]); src = this.lens[1];
    }

    let prev = src;
    this.bloom.forEach(([a], i) => { q = m.down.uniforms; q.tA.value = prev.texture; q.uPx.value.set(1 / prev.width, 1 / prev.height); q.uFirst.value = i ? 0 : 1; this.pass(m.down, a); prev = a; });
    let acc = this.bloom[this.bloom.length - 1][0];
    for (let i = this.bloom.length - 2; i >= 0; i--) { const [a, b] = this.bloom[i]; q = m.up.uniforms; q.tA.value = acc.texture; q.tB.value = a.texture; q.uPx.value.set(1 / acc.width, 1 / acc.height); this.pass(m.up, b); acc = b; }

    m.meter.uniforms.tA.value = this.bloom[1][0].texture; this.pass(m.meter, this.meterRT);
    const g = this.grade;
    q = m.adapt.uniforms; q.tA.value = this.meterRT.texture; q.tPrev.value = this.expo[1 - fi].texture; q.uK.value.set(1 - Math.exp((-dt / g.up) * 0.05), 1 - Math.exp((-dt / g.down) * 0.012), reset ? 1 : 0, 0);
    this.pass(m.adapt, this.expo[fi]);

    q = m.final.uniforms;
    q.tA.value = src.texture; q.tBloom.value = acc.texture; q.tExpo.value = this.expo[fi].texture; q.uPx.value.set(1 / w, 1 / h); q.uOut.value.set(...this.out);
    q.uGrade.value.set(g.exposure, g.bloom, g.halation, g.vignette); q.uLook.value.set(g.contrast, g.saturation, g.grain, g.key); q.uFade.value = g.fade; q.uSharp.value = g.sharp;
    this.pass(m.final, null);
    if (this.resetFrames > 0) this.resetFrames--;
  }
}
