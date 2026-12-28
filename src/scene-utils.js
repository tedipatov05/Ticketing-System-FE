import * as THREE from 'three';

// Opt-in batching for static, non-pickable construction. Material, shadow and
// parent boundaries stay separate. The actual triangles and normals are retained.
export function batchStaticConstruction(root) {
  for (const child of [...root.children]) if (!child.isMesh) batchStaticConstruction(child);
  const batches = new Map();
  for (const mesh of root.children) {
    if (!mesh.isMesh || mesh.isInstancedMesh || Array.isArray(mesh.material) || mesh.material.transparent || !mesh.visible) continue;
    const attributes = Object.keys(mesh.geometry.attributes).sort();
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, attributes.join(',')].join('|');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(mesh);
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const arrays = {}, sources = [], originals = new Set();
    for (const mesh of meshes) {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrix);
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        if (!arrays[name]) arrays[name] = { size: attribute.itemSize, values: [] };
        // A loop avoids argument-count limits on large structural meshes.
        for (const value of attribute.array) arrays[name].values.push(value);
      }
      sources.push({ name: mesh.name, matrix: mesh.matrix.toArray(), parameters: mesh.geometry.parameters });
      originals.add(mesh.geometry); geometry.dispose(); root.remove(mesh);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, { size, values }] of Object.entries(arrays)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    const mesh = new THREE.Mesh(geometry, meshes[0].material);
    mesh.name = (root.name || 'Static construction') + ' batch';
    mesh.castShadow = meshes[0].castShadow; mesh.receiveShadow = meshes[0].receiveShadow;
    mesh.userData.sources = sources; root.add(mesh);
    const retained = new Set(); root.traverse(o => { if (o.geometry) retained.add(o.geometry); });
    for (const geometry of originals) if (!retained.has(geometry)) geometry.dispose();
  }
  return root;
}

// Static cubemap per lighting mode. Reused while navigating; never recaptured per frame.
export function cachedReflection(scene, position, materials, hidden = []) {
  const cache = new Map();
  return {
    bake(renderer, night = false) {
      if (!cache.has(night)) {
        const type = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')
          ? THREE.HalfFloatType : THREE.UnsignedByteType;
        const target = new THREE.WebGLCubeRenderTarget(256, { type });
        const probe = new THREE.CubeCamera(.15, 4000, target); probe.position.copy(position);
        const visibility = hidden.map(object => object.visible), toneMapping = renderer.toneMapping;
        try {
          hidden.forEach(object => { object.visible = false; });
          renderer.toneMapping = THREE.NoToneMapping;
          scene.updateMatrixWorld(true); renderer.shadowMap.needsUpdate = true; probe.update(renderer, scene);
          const pmrem = new THREE.PMREMGenerator(renderer);
          try { cache.set(night, pmrem.fromCubemap(target.texture)); } finally { pmrem.dispose(); }
        } finally {
          target.dispose(); renderer.toneMapping = toneMapping;
          hidden.forEach((object, i) => { object.visible = visibility[i]; });
          renderer.shadowMap.needsUpdate = true;
        }
      }
      materials.forEach(material => { material.envMap = cache.get(night).texture; material.needsUpdate = true; });
    },
    dispose() { cache.forEach(target => target.dispose()); cache.clear(); },
  };
}
