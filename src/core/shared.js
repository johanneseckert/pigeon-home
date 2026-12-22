import * as THREE from 'three';

const u = (value) => ({ value });
const many = (n, C) => Array.from({ length: n }, () => new C());
const { Vector3, Vector4, Matrix4, Color } = THREE;
export const MAX_LIGHTS = 8;

/** Uniform objects shared by reference across every material, so one write reaches the whole scene. */
export const shared = {
  uTime: u(0),
  uFrame: u(0),
  uBlue: u(null),
  uOneTarget: u(0),
  uCalm: u(0), // 1 = reduced motion: no pulsing beacons

  uSunDir: u(new Vector3(0.4, 0.2, -0.9).normalize()),
  uSunCol: u(new Color(0, 0, 0)), // irradiance / PI
  uGlowDir: u(new Vector3(0.4, 0.05, -0.9).normalize()), // where the sun sits in the photographed sky
  uSunMap: u(null),
  uSunMat: u(new Matrix4()),
  uSunInfo: u(new Vector4(1 / 30, 1 / 18, 100, 0.007)), // 1/w, 1/h, depth range, texel (m)
  uSunFar: u(null),
  uSunMatFar: u(new Matrix4()),
  uSunInfoFar: u(new Vector4(1 / 200, 1 / 120, 400, 0.1)),

  uSH: u(many(9, Vector3)),
  uBounce: u(new Vector3()),
  uCanyon: u(new Vector4(20, 14, 0.3, 0)), // roof level, falloff depth, sky visibility at street level
  uEnv: u(null),
  uEnvInfo: u(new Vector4(5, 1, 0, 0)), // max lod, gain

  uLp: u(many(MAX_LIGHTS, Vector4)), // position, 1 / radius^2
  uLc: u(many(MAX_LIGHTS, Vector4)), // colour
  uLn: u(0),

  uWet: u(new Vector4(0, 0, 0, 0)), // film, puddles, ripple
  uWater: u(new Vector4(-1000, 1, 1, 0)), // level, chop, scale, gust
  uWind: u(new Vector4(1, 0, 0.3, 0)), // direction xz, strength, gust phase
};

export const pick = (...names) => Object.fromEntries(names.map((n) => [n, shared[n]]));
export const LIGHT_UNIFORMS = () => ({ ...shared });
