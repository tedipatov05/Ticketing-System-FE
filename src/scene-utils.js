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
