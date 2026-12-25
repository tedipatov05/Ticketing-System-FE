// ─── LIGHTING ───────────────────────────────────────────────────────────────
// Bright, sunny, vivid (guide Ch.04: "Day, vivid … sells better"). Gradient sky dome,
// a strong sun that throws the roof's shadow across part of the bowl, hemisphere fill.

import * as THREE from 'three';
import { BOWL_DEPTH, BHL } from './config.js';
import { lin } from './materials.js';

export function buildSky(night = false) {
  const geo = new THREE.SphereGeometry(1600, 32, 16);
  const cols = [], pos = geo.attributes.position;
  const zen = lin(night ? 0x0b1026 : 0x3f7fd0), mid = lin(night ? 0x2a2a52 : 0x8fbbe8), hor = lin(night ? 0x8a5a6a : 0xeef1ea);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 1600));
    const c = t < 0.25 ? hor.clone().lerp(mid, t / 0.25) : mid.clone().lerp(zen, (t - 0.25) / 0.75);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

export function addLights(scene, Q = { shadow: 4096, hemi: 0.45 }) {
  const R = BHL + BOWL_DEPTH + 12;
  const dir = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();

  const sun = new THREE.DirectionalLight(lin(0xfff2dc), 3.1);
  sun.position.copy(dir).multiplyScalar(600);
  sun.castShadow = Q.shadow > 0;
  if (Q.shadow) sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  Object.assign(sun.shadow.camera, { near: 200, far: 1100, left: -R, right: R, top: R, bottom: -R });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // the sky environment map now gives most of the soft fill; keep a little bounce light
  const hemi = new THREE.HemisphereLight(lin(0xcfe0ff), lin(0x6a5a40), Q.hemi);   // sky / ground bounce
  const amb = new THREE.AmbientLight(lin(0xffffff), 0.06);
  // match-night floodlighting from the roof edge (off by day)
  const flood = new THREE.DirectionalLight(lin(0xf4f6ff), 0); flood.position.set(30, 120, 20);
  scene.add(hemi, amb, flood, flood.target);
  return { sun, hemi, amb, flood };
}
