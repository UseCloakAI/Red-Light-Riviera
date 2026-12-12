/* LGE Cull — don't draw what nobody can see.

   three.js already skips what's outside the view frustum. LGE Cull removes the other two kinds of waste:
   - Too small: an object whose bounding sphere covers less than `px` pixels on screen (default 1.5 px across)
     is a sub-pixel speck. A detailed prop 400 m away can still cost dozens of draw calls.
   - Fogged out: with FogExp2, past the distance where fog covers 98% (1.98 / density) a surface is fog
     colour already. Only for objects whose materials all use fog.
   Hysteresis (cull at 1.06x the limit, bring back at 1x) keeps things from flickering at the edge.

   It never touches `visible` (the game owns that: pools, interiors, cutscenes). It moves the object's meshes
   off the camera's render layer (layer 0 -> LGE_CULLED), which three tests per object while drawing; the
   game's own show/hide keeps working underneath. Objects are checked a slice per frame (budget), so the cost
   stays flat however many there are.

   API
     const cull = new Cull(camera, { px: 1.5, fog: scene.fog, perFrame: 160 })
     cull.addRoot(scene, { skip: (o) => bool })   // every top-level child that qualifies (see eligible())
     cull.add(object)                              // one object (its whole subtree)
     cull.update(renderHeightPx)                   // once a frame, before rendering
     cull.stats → { objects, culled, meshes } */
import * as THREE from "three";

export const LGE_CULLED = 31;
const _v = new THREE.Vector3(), _b = new THREE.Box3(), _s = new THREE.Sphere();

/* A subtree LGE Cull can own: plain meshes only (skinned and instanced meshes have their own LOD and culling). */
export function eligible(o) {
  let ok = true, meshes = 0;
  o.traverse((c) => {
    if (c.isSkinnedMesh || c.isInstancedMesh || c.isBatchedMesh || c.isPoints || c.isSprite || c.isLight || c.isCamera) ok = false;
    if (c.isMesh || c.isLine) meshes++;
  });
  return ok && meshes > 0;
}

export class Cull {
  constructor(camera, o = {}) {
    this.cam = camera; this.px = o.px ?? 1.5; this.fog = o.fog || null; this.perFrame = o.perFrame ?? 160;
    this.list = []; this.i = 0; this.enabled = o.enabled !== false;
    this.stats = { objects: 0, culled: 0, meshes: 0 };
  }
  add(root) {
    // bounding sphere of the whole subtree, kept in the root's own space so a moving root still works
    root.updateWorldMatrix(true, true);
    _b.makeEmpty(); const meshes = []; let fogged = true;
    root.traverse((c) => {
      if (!(c.isMesh || c.isLine) || !c.geometry) return;
      if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
      const bb = c.geometry.boundingBox; if (!bb || bb.isEmpty()) return;
      _b.union(bb.clone().applyMatrix4(c.matrixWorld));
      meshes.push(c);
      for (const m of Array.isArray(c.material) ? c.material : [c.material]) if (!m || m.fog === false || m.isShaderMaterial) fogged = false;
    });
    if (!meshes.length || _b.isEmpty()) return null;
    _b.getBoundingSphere(_s);
    if (!(_s.radius > 0) || !isFinite(_s.radius)) return null;
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const e = { root, meshes, local: _s.center.clone().applyMatrix4(inv), r: _s.radius, fogged, out: false };
    this.list.push(e); this.stats.objects++; this.stats.meshes += meshes.length;
    return e;
  }
  addRoot(scene, o = {}) {
    for (const c of scene.children) if (!(o.skip && o.skip(c)) && eligible(c)) this.add(c);
  }
  set(e, out) {
    if (e.out === out) return;
    e.out = out; this.stats.culled += out ? 1 : -1;
    for (const m of e.meshes) { if (out) m.layers.set(LGE_CULLED); else m.layers.set(0); }
  }
  /* height: the render target's height in pixels this frame */
  update(height) {
    const n = this.list.length; if (!n) return;
    if (!this.enabled) { for (const e of this.list) this.set(e, false); return; }
    const cam = this.cam, cp = cam.getWorldPosition(_v);
    // a sphere of radius r at distance d spans ~ 2r / d radians; one pixel spans fov / height
    const pixA = THREE.MathUtils.degToRad(cam.fov) / Math.max(1, height), k = 2 / (this.px * pixA);
    const fogD = this.fog && this.fog.isFogExp2 && this.fog.density > 0 ? 1.98 / this.fog.density : Infinity;
    const cx = cp.x, cy = cp.y, cz = cp.z;
    for (let step = Math.min(n, this.perFrame); step > 0; step--) {
      const e = this.list[this.i]; this.i = (this.i + 1) % n;
      const w = e.root.matrixWorld.elements, L = e.local;
      const x = w[0] * L.x + w[4] * L.y + w[8] * L.z + w[12] - cx, y = w[1] * L.x + w[5] * L.y + w[9] * L.z + w[13] - cy, z = w[2] * L.x + w[6] * L.y + w[10] * L.z + w[14] - cz;
      const d = Math.sqrt(x * x + y * y + z * z) - e.r;   // nearest point of the sphere
      let lim = e.r * k; if (e.fogged && fogD < lim) lim = fogD;
      this.set(e, e.out ? d > lim : d > lim * 1.06);
    }
  }
  /* show everything again (fast travel, photo mode, a cutscene that cuts far away) */
  reveal() { for (const e of this.list) this.set(e, false); }
}
