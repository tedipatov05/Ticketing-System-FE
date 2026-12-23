// ─── MATERIALS ──────────────────────────────────────────────────────────────
// The renderer outputs sRGB, so hex colours must be converted to linear first —
// otherwise every red turns pink and every blue goes pale.

import * as THREE from 'three';

export const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
export const lam = (hex, o = {}) => new THREE.MeshLambertMaterial({ color: lin(hex), ...o });
export const std = (hex, rough = 0.8, metal = 0, o = {}) =>
  new THREE.MeshStandardMaterial({ color: lin(hex), roughness: rough, metalness: metal, ...o });
export const basic = (hex, o = {}) => new THREE.MeshBasicMaterial({ color: lin(hex), ...o });
