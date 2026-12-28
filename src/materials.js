// ─── MATERIALS ──────────────────────────────────────────────────────────────
// The renderer outputs sRGB, so hex colours must be converted to linear first —
// otherwise every red turns pink and every blue goes pale.

import * as THREE from 'three';

export const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
export const lam = (hex, o = {}) => new THREE.MeshLambertMaterial({ color: lin(hex), ...o });
export const std = (hex, rough = 0.8, metal = 0, o = {}) =>
  new THREE.MeshStandardMaterial({ color: lin(hex), roughness: rough, metalness: metal, ...o });
export const basic = (hex, o = {}) => new THREE.MeshBasicMaterial({ color: lin(hex), ...o });

// Subtle world-space mottling keeps large precast slabs from reading as flat white cards.
// World coordinates keep the grain at the same scale on long terraces and short stairs.
export function concrete(o = {}) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.94, ...o });
  material.extensions = { derivatives: true };
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vConcretePosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 concretePosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        concretePosition = instanceMatrix * concretePosition;
      #endif
      vConcretePosition = (modelMatrix * concretePosition).xyz;
    `);
    shader.fragmentShader = `
      varying vec3 vConcretePosition;
      float concreteHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float concreteNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(concreteHash(i), concreteHash(i + vec3(1,0,0)), f.x),
                       mix(concreteHash(i + vec3(0,1,0)), concreteHash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(concreteHash(i + vec3(0,0,1)), concreteHash(i + vec3(1,0,1)), f.x),
                       mix(concreteHash(i + vec3(0,1,1)), concreteHash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float mottle = concreteNoise(vConcretePosition * 1.7) - 0.5;
      float grain = (concreteNoise(vConcretePosition * 46.0) - 0.5)
        * (1.0 - smoothstep(0.025, 0.06, length(fwidth(vConcretePosition))));
      diffuseColor.rgb *= 1.0 + mottle * 0.08 + grain * 0.03;
    `);
  };
  material.customProgramCacheKey = () => 'precast-concrete-v1';
  return material;
}
