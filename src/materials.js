// ─── MATERIALS ──────────────────────────────────────────────────────────────
// The renderer outputs sRGB, so hex colours must be converted to linear first —
// otherwise every red turns pink and every blue goes pale.

import * as THREE from 'three';
import { surface } from './surfaces.js';
import { BHL, BHW, ROOF_DI, ROOF_DO, ROOF_YI } from './config.js';

export const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
export const lam = (hex, o = {}) => new THREE.MeshLambertMaterial({ color: lin(hex), ...o });
export const std = (hex, rough = 0.8, metal = 0, o = {}) =>
  new THREE.MeshStandardMaterial({ color: lin(hex), roughness: rough, metalness: metal, ...o });
export const basic = (hex, o = {}) => new THREE.MeshBasicMaterial({ color: lin(hex), ...o });

// Smooth visibility estimate of the roof opening for indirect sky illumination.
// This is an architectural approximation, not a measured AO bake.
export function addRoofOcclusion(material) {
  if (material.userData.roofOcclusion) return;
  material.userData.roofOcclusion = true;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = shader => {
    compile.call(material, shader);
    shader.vertexShader = 'varying vec3 vRoofPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 roofPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        roofPosition = instanceMatrix * roofPosition;
      #endif
      vRoofPosition = (modelMatrix * roofPosition).xyz;
    `);
    shader.fragmentShader = 'varying vec3 vRoofPosition;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      vec2 roofOpening = vec2(${(BHL + ROOF_DI).toFixed(4)}, ${(BHW + ROOF_DI).toFixed(4)}) - abs(vRoofPosition.xz);
      float toOpening = min(roofOpening.x, roofOpening.y);
      float clearance = max(1.0, ${ROOF_YI.toFixed(4)} - vRoofPosition.y);
      float skyVisibility = 0.5 + atan(toOpening / clearance) / PI;
      float beneathRoof = (1.0 - smoothstep(${(ROOF_YI - 1).toFixed(4)}, ${ROOF_YI.toFixed(4)}, vRoofPosition.y))
        * (1.0 - smoothstep(${ROOF_DO.toFixed(4)}, ${(ROOF_DO + 4).toFixed(4)}, -toOpening));
      float visibility = mix(1.0, 0.3 + 0.7 * skyVisibility, beneathRoof);
      reflectedLight.indirectDiffuse *= visibility;
      reflectedLight.indirectSpecular *= mix(1.0, visibility, roughnessFactor);
    `);
  };
  material.customProgramCacheKey = () => key + '-roof-visibility-v1';
}

// Shared scan detail follows physical metres, including UV-less swept terraces.
export function concrete(o = {}) {
  return surface(new THREE.MeshStandardMaterial({ roughness: 0.91, ...o }), 'concrete');
}
