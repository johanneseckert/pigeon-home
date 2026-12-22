import * as THREE from 'three';
import { shared } from '../core/shared.js';

const RAD = Math.PI / 180;
export const skyDir = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD));

/** Light, air and film stock per city. Azimuth 0 looks into the scene, positive turns towards the flight direction. */
export const LOOKS = {
  berlin: { // clear rush-hour morning, sun already over the roofs
    az: 125, el: 31, glowEl: 31, sun: [10, 8.7, 6.9], gain: 1.7, fill: [0.8, 0.81, 0.84], bounce: [0.32, 0.3, 0.27], wet: [0.06, 0.3, 0.01], lit: 0.2,
    fog: [0.0009, 0.07, 10, 130], haze: [1 / 1500, 0.01, 24], hazeTint: [0.86, 0.95, 1.1],
    grade: { exposure: 1.16, contrast: 1.1, saturation: 1.1, vignette: 0.4, key: -0.7, shadow: [0.47, 0.5, 0.535], high: [0.525, 0.512, 0.475], bloom: 0.035, halation: 0.01 },
  },
  venice: { // the sun is just touching the lagoon
    az: 27, el: 7.5, glowEl: 3, sun: [9.5, 4.3, 1.55], glow: [6.5, 2.8, 0.9], fill: [1, 0.9, 1], bounce: [0.22, 0.12, 0.07], wet: [0, 0, 0], lit: 1.5,
    fog: [0.0026, 0.07, 6, 140], haze: [1 / 680, 0.012, 16], hazeTint: [1.04, 0.93, 0.92],
    grade: { exposure: 1.18, contrast: 1.14, saturation: 1.12, key: -1.5, shadow: [0.485, 0.48, 0.55], high: [0.575, 0.515, 0.425], bloom: 0.065, halation: 0.028 },
  },
  newyork: { // night, lit from below by the city itself
    az: 38, el: 42, glowEl: 42, sun: [0.28, 0.34, 0.55], gain: 0.36, fill: [0.42, 0.55, 1], bounce: [0.1, 0.055, 0.03], wet: [0.55, 0.5, 0.008], stars: 0.12, lit: 4.2,
    fog: [0.0018, 0.05, 14, 130], haze: [1 / 1500, 0.004, 24], hazeTint: [0.95, 0.9, 1],
    grade: { exposure: 0.62, contrast: 1.18, saturation: 1.16, key: -4.05, shadow: [0.455, 0.48, 0.58], high: [0.565, 0.51, 0.435], bloom: 0.12, halation: 0.05 },
  },
};

export function applyLook(pipe, L) {
  skyDir(L.az, L.el, shared.uSunDir.value);
  skyDir(L.az, L.glowEl, shared.uGlowDir.value);
  shared.uSunCol.value.setRGB(...L.sun);
  shared.uBounce.value.set(...L.bounce);
  shared.uWet.value.set(...L.wet, 0);
  pipe.fog.set(...L.fog);
  pipe.haze.set(L.haze[0], L.haze[1], L.haze[2], L.fog[2]);
  pipe.hazeTint.setRGB(...L.hazeTint);
  const { shadow, high, ...g } = { vignette: 0.62, ...L.grade };
  Object.assign(pipe.grade, g);
  pipe.grade.shadow.setRGB(...shadow);
  pipe.grade.high.setRGB(...high);
}
