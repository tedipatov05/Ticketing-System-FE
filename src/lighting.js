// Daylight, atmosphere and roof floodlights share one lighting preset.
import * as THREE from 'three';
import { BOWL_DEPTH, BHL, ROOF_YI } from './config.js';
import { lin } from './materials.js';

export const SUN_DIRECTION = new THREE.Vector3(-0.55, 0.82, 0.42).normalize();
export const LIGHTING = {
  day: { exposure: 0.92, fog: 0xdce4e9, sun: 1.45, hemi: 0.52, ambient: 0.08, flood: 0, environment: 0.72 },
  night: { exposure: 1.08, fog: 0x101823, sun: 0, hemi: 0.16, ambient: 0.07, flood: 1.65, environment: 0.5 },
};

export function buildSky(night = false) {
  // Compute the atmosphere per pixel: no latitude bands or polygon-shaped gradient.
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, dithering: true,
    uniforms: {
      zenith: { value: lin(night ? 0x080f1b : 0x7399be) },
      horizon: { value: lin(LIGHTING[night ? 'night' : 'day'].fog) },
      ground: { value: lin(night ? 0x080c10 : 0x646b62) },
      sunDirection: { value: SUN_DIRECTION }, daylight: { value: night ? 0 : 1 },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        // Keep the sky at infinity: moving between seats must not move the sun.
        vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      uniform vec3 zenith, horizon, ground, sunDirection;
      uniform float daylight;
      varying vec3 vDirection;
      #include <common>
      #include <dithering_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDirection);
        float elevation = max(d.y, 0.0);
        vec3 color = mix(horizon, zenith, pow(elevation, 0.46));
        color = mix(color, ground, smoothstep(0.0, 0.32, -d.y));
        // A thin, stationary high cloud layer, faded out at the horizon.
        vec2 p = d.xz / (0.28 + elevation) * vec2(3.2, 5.4);
        float cloud = noise(p) * 0.57 + noise(p * 2.1 + 9.2) * 0.28 + noise(p * 4.2) * 0.15;
        cloud = smoothstep(0.5, 0.76, cloud) * smoothstep(0.02, 0.18, d.y);
        color = mix(color, mix(horizon, vec3(0.88), daylight), cloud * mix(0.08, 0.3, daylight));
        float angle = acos(clamp(dot(d, sunDirection), -1.0, 1.0));
        // The solar disc is about half a degree across, with a restrained haze halo.
        float disc = 1.0 - smoothstep(0.0043, 0.0051, angle);
        float halo = exp(-angle * angle / 0.0018) * 0.65;
        color += vec3(1.0, 0.94, 0.82) * (disc * 16.0 + halo) * daylight;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <dithering_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), material);
  sky.renderOrder = -100;
  sky.name = night ? 'Night atmosphere' : 'Day atmosphere';
  return sky;
}

export function addLights(scene) {
  const R = BHL + BOWL_DEPTH + 12;
  const sun = new THREE.DirectionalLight(lin(0xfff8ed), LIGHTING.day.sun);
  sun.name = 'Sun'; sun.position.copy(SUN_DIRECTION).multiplyScalar(600);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { near: 200, far: 1100, left: -R, right: R, top: R, bottom: -R });
  sun.shadow.bias = -0.00015; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
  const hemi = new THREE.HemisphereLight(lin(0xe1e8ee), lin(0x929184), LIGHTING.day.hemi);
  const amb = new THREE.AmbientLight(lin(0xffffff), LIGHTING.day.ambient);
  scene.add(sun, sun.target, hemi, amb);
  // Broad roof-mounted banks illuminate the bowl at night, without lighting the entire park.
  const floods = [];
  for (const x of [-34, 34]) for (const z of [-39, 39]) {
    const lamp = new THREE.SpotLight(lin(0xf5f7ff), 0, 190, Math.PI / 2.8, 0.65, 1);
    lamp.name = 'Roof floodlight'; lamp.position.set(x, ROOF_YI - 1.8, z);
    lamp.target.position.set(x * 0.35, 0, -z * 0.25);
    scene.add(lamp, lamp.target); floods.push(lamp);
  }
  return { sun, hemi, amb, floods, setNight(on) {
    const preset = LIGHTING[on ? 'night' : 'day'];
    sun.intensity = preset.sun; sun.visible = !on;
    hemi.intensity = preset.hemi; amb.intensity = preset.ambient;
    floods.forEach(lamp => { lamp.intensity = preset.flood; });
  } };
}
