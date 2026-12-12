/* LGE Sector — split island-sized static meshes into cells the GPU can skip.

   A merged road network or ground sheet spanning the whole map is one draw, but it can never be culled: its
   bounding sphere always touches the view, so every vertex is transformed every frame even though most of it
   is behind the camera or lost in fog. LGE Sector cuts such a mesh into square cells (by triangle centroid,
   so no triangle is split or duplicated), each its own mesh with a tight bounding sphere: three's frustum
   culling and LGE Cull's fog/size culling then drop most of them. Cells are big (default 192 m) so the extra
   draw calls stay few.

   When it pays: when most of the map is behind the camera, fogged out or far away. Measured on The Vela Keys
   (Dec 2026, Low, downtown by day): +91 draw calls for -4% triangles, so it is NOT on there: its roads and
   ground fill the view ahead and daytime fog is thin. Bench a game with and without it before turning it on.

   API
     sectorize(scene, { cell: 192, minRadius: 300, skip: (mesh) => bool }) → { split, pieces }
   Splits direct children of `scene` that are plain static meshes (not skinned/instanced, one material, no
   morphs, matrixAutoUpdate false) with a bounding radius above minRadius. The original mesh is removed and
   its pieces take its place, copying material, render order, flags, name and userData. */
import * as THREE from "three";

function splitGeometry(geo, cell) {
  const pos = geo.attributes.position, idx = geo.index, names = Object.keys(geo.attributes);
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const cells = new Map();
  const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
  for (let t = 0; t < triCount; t++) {
    let cx = 0, cz = 0;
    for (let k = 0; k < 3; k++) { const v = vi(t, k); cx += pos.getX(v); cz += pos.getZ(v); }
    const key = Math.floor(cx / 3 / cell) * 100003 + Math.floor(cz / 3 / cell);
    let c = cells.get(key); if (!c) cells.set(key, c = { tris: [] });
    c.tris.push(t);
  }
  const out = [];
  for (const c of cells.values()) {
    const g = new THREE.BufferGeometry();
    // remap the vertices this cell's triangles use (indexed) or copy them in order (non-indexed)
    const map = new Map(), order = [], index = [];
    for (const t of c.tris) for (let k = 0; k < 3; k++) {
      const v = vi(t, k);
      if (idx) { let j = map.get(v); if (j === undefined) { j = order.length; map.set(v, j); order.push(v); } index.push(j); }
      else order.push(v);
    }
    for (const n of names) {
      const a = geo.attributes[n], s = a.itemSize, src = a.array, arr = new src.constructor(order.length * s);
      for (let i = 0; i < order.length; i++) for (let q = 0; q < s; q++) arr[i * s + q] = src[order[i] * s + q];
      g.setAttribute(n, new THREE.BufferAttribute(arr, s, a.normalized));
    }
    if (idx) g.setIndex(order.length > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    out.push(g);
  }
  return out;
}

export function sectorize(scene, o = {}) {
  const cell = o.cell ?? 192, minR = o.minRadius ?? 300, res = { split: 0, pieces: 0 };
  for (const m of scene.children.slice()) {
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m.isBatchedMesh || Array.isArray(m.material) || m.matrixAutoUpdate || m.children.length) continue;
    const g = m.geometry; if (!g || m.material.isShaderMaterial || g.morphAttributes.position || (g.groups && g.groups.length > 1) || (o.skip && o.skip(m))) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!(g.boundingSphere.radius > minR)) continue;
    m.updateMatrix();
    if (!m.matrix.equals(new THREE.Matrix4())) continue;   // only meshes already in world space
    const parts = splitGeometry(g, cell); if (parts.length < 2) continue;
    const at = scene.children.indexOf(m);
    const meshes = parts.map((pg) => {
      const p = new THREE.Mesh(pg, m.material);
      p.name = m.name; p.userData = m.userData; p.renderOrder = m.renderOrder; p.castShadow = m.castShadow; p.receiveShadow = m.receiveShadow;
      p.frustumCulled = m.frustumCulled; p.layers.mask = m.layers.mask; p.visible = m.visible;
      p.matrixAutoUpdate = false; p.updateMatrix(); p.matrixWorld.copy(m.matrixWorld);
      if (m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) p.onBeforeRender = m.onBeforeRender;
      p.parent = scene; return p;
    });
    scene.children.splice(at, 1, ...meshes); m.parent = null;
    res.split++; res.pieces += meshes.length;
  }
  return res;
}
