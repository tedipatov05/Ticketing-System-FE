// Shared, metre-scaled PBR surface detail. Packed linear maps: R luminance,
// G roughness, B height. No lighting/shadows are baked into the maps.
import * as THREE from 'three';
import { PL, PW } from './config.js';

const textures = new Map();
export async function loadSurfaceTextures(renderer) {
  const loader = new THREE.ImageLoader(), names = ['concrete', 'asphalt', 'plastic', 'upholstery', 'coating', 'turf', 'paving'];
  const full = new Set();
  let disposed = false, pending = null;
  const urlFor = (name, preview = false) => new URL('../assets/textures/' + (preview ? 'preview/' : '') + name + '.webp', import.meta.url).href;
  await Promise.all(names.map(async name => {
    const image = await loader.loadAsync(urlFor(name, true)).catch(async () => {
      // A missing preview must not prevent an otherwise complete deployment loading.
      const image = await loader.loadAsync(urlFor(name)).catch(() => {
        throw new Error('Could not load surface texture: ' + urlFor(name));
      });
      full.add(name); return image;
    });
    const texture = new THREE.Texture(image); texture.needsUpdate = true;
    texture.name = name + ' — linear albedo / roughness / height';
    texture.encoding = THREE.LinearEncoding;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    textures.set(name, texture);
  }));
  return {
    upgrade(onUpdate = () => {}, yieldFrame = () => Promise.resolve()) {
      if (disposed) return Promise.resolve(false);
      if (pending) return pending;
      pending = (async () => {
        // Network/decode work runs concurrently. Reuse each bound Texture object
        // and upload one image per paint boundary: no new materials or shaders.
        const images = await Promise.all(names.filter(name => !full.has(name)).map(async name => {
          try { return [name, await loader.loadAsync(urlFor(name))]; }
          catch { return [name, null]; }
        }));
        for (const [name, image] of images) {
          if (disposed) return false;
          if (!image) continue;
          await yieldFrame(); if (disposed) return false;
          const texture = textures.get(name);
          texture.image = image; texture.needsUpdate = true;
          renderer.initTexture(texture); full.add(name); onUpdate();
        }
        return !disposed && full.size === names.length;
      })().finally(() => { pending = null; });
      return pending;
    },
    dispose() { disposed = true; },
  };
}
export function disposeSurfaceTextures() { textures.forEach(t => t.dispose()); textures.clear(); contactTexture?.dispose(); contactTexture = null; }

const presets = {
  concrete: { tile: 2, contrast: .65, relief: .0012, variation: .22 },
  asphalt: { tile: 2, contrast: .8, relief: .002, variation: .18, planar: true },
  plastic: { tile: .18, contrast: .05, relief: .00012, variation: .3 },
  upholstery: { tile: .24, contrast: .12, relief: .0003, variation: .4 },
  coating: { tile: .3, contrast: .2, relief: .00005, variation: .24 },
  turf: { tile: 1, contrast: 1.15, relief: .003, variation: .18, planar: true },
  paving: { tile: 2, contrast: 2.3, relief: .0035, variation: .16, planar: true },
};

// Surface-gradient bump works on swept, instanced and UV-less meshes. World-space
// projection avoids the stretched grain produced by each box's default 0–1 UVs.
export function surface(material, name, options = {}) {
  const p = { ...presets[name], ...options };
  const texture = textures.get(name);
  if (!texture) throw new Error('Surface textures must load before construction: ' + name);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.extensions = { ...material.extensions, derivatives: true };
  material.userData.surface = { name, ...p };
  material.onBeforeCompile = shader => {
    compile.call(material, shader);
    shader.uniforms.surfaceDetail = { value: texture };
    shader.vertexShader = 'varying vec3 vSurfacePosition; varying vec3 vSurfaceNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 sp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        sp = instanceMatrix * sp;
      #endif
      vSurfacePosition = (modelMatrix * sp).xyz;
      vSurfaceNormal = inverseTransformDirection(transformedNormal, viewMatrix);
    `);
    shader.fragmentShader = `
      uniform sampler2D surfaceDetail;
      varying vec3 vSurfacePosition; varying vec3 vSurfaceNormal;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 surfacePoint = vSurfacePosition / ${p.tile.toFixed(5)};
      ${p.planar ? 'vec3 surfaceSample = texture2D(surfaceDetail, surfacePoint.xz).rgb;' : `
      vec3 sw = pow(abs(normalize(vSurfaceNormal)), vec3(8.0));
      sw /= max(dot(sw, vec3(1.0)), 0.00001);
      vec3 surfaceSample = texture2D(surfaceDetail, surfacePoint.yz).rgb * sw.x
        + texture2D(surfaceDetail, surfacePoint.xz).rgb * sw.y
        + texture2D(surfaceDetail, surfacePoint.xy).rgb * sw.z;
      `}
      diffuseColor.rgb *= 1.0 + (surfaceSample.r - 0.5) * ${p.contrast.toFixed(5)};
      ${p.pitch ? pitchColor : ''}
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (surfaceSample.g - 0.65) * ${p.variation.toFixed(5)}, 0.15, 1.0);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float footprint = max(length(dFdx(vSurfacePosition)), length(dFdy(vSurfacePosition)));
      float reliefFade = 1.0 - smoothstep(${(p.tile / 120).toFixed(6)}, ${(p.tile / 35).toFixed(6)}, footprint);
      float surfaceHeight = surfaceSample.b * ${p.relief.toFixed(6)};
      vec2 surfaceSlope = vec2(dFdx(surfaceHeight), dFdy(surfaceHeight)) * reliefFade;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 rx = cross(sy, normal), ry = cross(normal, sx);
      float det = dot(sx, rx) * faceDirection;
      vec3 gradient = sign(det) * (surfaceSlope.x * rx + surfaceSlope.y * ry);
      normal = normalize(max(abs(det), 0.00000001) * normal - gradient);
    `);
    if (p.pitch) shader.fragmentShader = pitchFunctions + shader.fragmentShader;
  };
  material.customProgramCacheKey = () => key + '-surface-v1-' + name + JSON.stringify(p);
  return material;
}

// Analytic markings keep 12 cm lines sharp at seat height without a huge atlas.
const pitchFunctions = `
  float fieldBox(vec2 p, vec2 b) {
    vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }
  float fieldPaint(vec2 xz) {
    vec2 p = abs(xz), size = vec2(${PL / 2}, ${PW / 2});
    float d = abs(fieldBox(p, size));
    d = min(d, max(p.x, p.y - size.y));
    d = min(d, abs(length(p) - 9.15));
    d = min(d, abs(fieldBox(vec2(p.x - (size.x - 8.25), p.y), vec2(8.25, 20.16))));
    d = min(d, abs(fieldBox(vec2(p.x - (size.x - 2.75), p.y), vec2(2.75, 9.16))));
    float arc = abs(length(vec2(p.x - (size.x - 11.0), p.y)) - 9.15);
    d = min(d, max(arc, p.x - (size.x - 16.5)));
    float corner = abs(length(p - size) - 1.0);
    d = min(d, max(corner, max(p.x - size.x, p.y - size.y)));
    float aa = max(0.0005, fwidth(d) * 0.65);
    float lines = 1.0 - smoothstep(0.06 - aa, 0.06 + aa, d);
    float spot = min(length(p), length(vec2(p.x - (size.x - 11.0), p.y)));
    float spotAA = max(0.0005, fwidth(spot) * 0.65);
    return max(lines, 1.0 - smoothstep(0.11 - spotAA, 0.11 + spotAA, spot));
  }
`;
const pitchColor = `
  float stripe = sin((vSurfacePosition.x + ${PL / 2}) * 3.14159265 / ${(PL / 18).toFixed(6)});
  float mow = smoothstep(-0.035, 0.035, stripe) * 2.0 - 1.0;
  vec3 toEye = normalize(cameraPosition - vSurfacePosition);
  diffuseColor.rgb *= 1.0 + mow * (0.10 + 0.06 * toEye.x);
  diffuseColor.rgb *= 1.0 + 0.025 * sin(vSurfacePosition.x * .29 + sin(vSurfacePosition.z * .41));
  float paint = fieldPaint(vSurfacePosition.xz);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.83, 0.77) * (0.94 + surfaceSample.r * 0.12), paint);
`;

// Thin glazing approximation: dielectric F0 and grazing-angle opacity. Real
// transmission is intentionally not enabled: r128 requires an extra scene pass.
export function glazing(color, opacity = .3, options = {}) {
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(), roughness: .04, metalness: 0,
    reflectivity: .6, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...options,
  });
  material.userData.glazing = true;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', `
      float facingGlass = abs(dot(normalize(normal), normalize(vViewPosition)));
      gl_FragColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.92), pow(1.0 - facingGlass, 5.0));
      #include <premultiplied_alpha_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'thin-dielectric-glazing-v1';
  return material;
}

let contactTexture;
// Local contact-occlusion approximation for actual seat footprints. It supplements
// the sun shadow map under the canopy; it does not alter seat positions or picking.
export function seatContact(source, width = .56, depth = .68) {
  if (!contactTexture) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const px = (x + .5) / 64 - 1, pz = (y + .5) / 64 - 1;
      const broad = .26 * Math.exp(-4.5 * (px * px + pz * pz));
      const mount = .16 * Math.exp(-45 * (px * px + (pz - .2) ** 2));
      pixels.data[(y * 128 + x) * 4 + 3] = Math.round(255 * (broad + mount));
    }
    ctx.putImageData(pixels, 0, 0); contactTexture = new THREE.CanvasTexture(canvas);
    contactTexture.name = 'Soft seat contact occlusion';
  }
  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(0, .008, .01);
  const material = new THREE.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, source.count);
  mesh.name = 'Seat contact occlusion'; mesh.instanceMatrix = source.instanceMatrix; mesh.frustumCulled = false;
  return mesh;
}
