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
     cull.addBody(root, anchor, radius)            // an animated body (skinned, ragdolled): a sphere around a live
                                                   // bone, frustum-tested every frame (three can't: bind-pose bounds)
     cull.update(renderHeightPx)                   // once a frame, before rendering
     cull.stats → { objects, culled, meshes, dynamic (subtrees that moved or rewrote geometry: shown for good) } */
import * as THREE from "three";

export const LGE_CULLED = 31;
const _inv = new THREE.Matrix4(), _v = new THREE.Vector3(), _b = new THREE.Box3(), _s = new THREE.Sphere(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _bs = new THREE.Sphere();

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
    this.list = []; this.i = 0; this.enabled = o.enabled !== false; this.bodies = []; this.bodySet = new WeakSet(); this.n = 0;
    this.stats = { objects: 0, culled: 0, meshes: 0, dynamic: 0 };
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
    // where each mesh sits in the root's space, and its geometry's version: if either changes later the subtree
    // isn't static (a pool parked at the origin then spread over the map, a trail rewritten each frame), and a
    // sphere taken now would be wrong, so it's dropped (shown for good) rather than risk hiding what's on screen
    const rel = new Float32Array(meshes.length * 3), ver = meshes.map((m) => (m.geometry.attributes.position ? m.geometry.attributes.position.version : 0));
    meshes.forEach((m, i) => { _v.setFromMatrixPosition(m.matrixWorld).applyMatrix4(inv); rel[i * 3] = _v.x; rel[i * 3 + 1] = _v.y; rel[i * 3 + 2] = _v.z; });
    const e = { root, meshes, rel, ver, local: _s.center.clone().applyMatrix4(inv), r: _s.radius, fogged, out: false, dead: false };
    this.list.push(e); this.stats.objects++; this.stats.meshes += meshes.length;
    return e;
  }
  addRoot(scene, o = {}) {
    for (const c of scene.children) if (!(o.skip && o.skip(c)) && eligible(c)) this.add(c);
  }
  /* Skinned characters are drawn with frustumCulled = false (their bind-pose bounds are wrong once they move),
     so every one in the pool costs its draws even behind the camera. A sphere around a live bone (the hips)
     is tested instead: radius ~2.2 m covers limbs, a ragdoll's sprawl and a frame of lag. */
  addBody(root, anchor, radius = 2.2) {
    if (this.bodySet.has(root)) return null;
    this.bodySet.add(root);
    const e = { root, anchor: anchor || root, r: radius, out: false };
    this.bodies.push(e); return e;
  }
  setBody(e, out) {
    e.out = out;
    e.root.traverse((c) => { if (c.isMesh || c.isLine || c.isPoints) c.layers.set(out ? LGE_CULLED : 0); });
  }
  updateBodies(k) {
    const cam = this.cam; cam.updateMatrixWorld();
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _fr.setFromProjectionMatrix(_pm, THREE.WebGLCoordinateSystem, !!cam.reversedDepth);
    const cp = cam.position, again = this.n % 15 === 0;
    for (const e of this.bodies) {
      if (!e.root.visible) continue;
      const w = e.anchor.matrixWorld.elements;
      _bs.center.set(w[12], w[13], w[14]); _bs.radius = e.r;
      const out = !this.enabled ? false : !_fr.intersectsSphere(_bs) || _bs.center.distanceTo(cp) - e.r > e.r * k;
      if (out !== e.out || (out && again)) this.setBody(e, out);   // again: parts rebuilt while out start on layer 0
    }
  }
  /* still laid out as when it was registered? (positions in the root's space, geometry untouched) */
  static(e) {
    const tol = Math.max(0.25, e.r * 0.05);
    _inv.copy(e.root.matrixWorld).invert();
    for (let i = 0; i < e.meshes.length; i++) {
      const m = e.meshes[i], pa = m.geometry && m.geometry.attributes.position;
      if (!pa || pa.version !== e.ver[i] || m.parent === null) return false;
      _v.setFromMatrixPosition(m.matrixWorld).applyMatrix4(_inv);
      if (Math.abs(_v.x - e.rel[i * 3]) > tol || Math.abs(_v.y - e.rel[i * 3 + 1]) > tol || Math.abs(_v.z - e.rel[i * 3 + 2]) > tol) return false;
    }
    return true;
  }
  set(e, out) {
    if (e.out === out) return;
    e.out = out; this.stats.culled += out ? 1 : -1;
    for (const m of e.meshes) { if (out) m.layers.set(LGE_CULLED); else m.layers.set(0); }
  }
  /* height: the render target's height in pixels this frame */
  update(height) {
    this.n++;
    const cam0 = this.cam, kb = 2 / (this.px * THREE.MathUtils.degToRad(cam0.fov) / Math.max(1, height));
    if (this.bodies.length) this.updateBodies(kb);
    const n = this.list.length; if (!n) return;
    if (!this.enabled) { for (const e of this.list) this.set(e, false); return; }
    const cam = this.cam, cp = cam.getWorldPosition(_v);
    // a sphere of radius r at distance d spans ~ 2r / d radians; one pixel spans fov / height
    const pixA = THREE.MathUtils.degToRad(cam.fov) / Math.max(1, height), k = 2 / (this.px * pixA);
    const fogD = this.fog && this.fog.isFogExp2 && this.fog.density > 0 ? 1.98 / this.fog.density : Infinity;
    const cx = cp.x, cy = cp.y, cz = cp.z;
    for (let step = Math.min(n, this.perFrame); step > 0; step--) {
      const e = this.list[this.i]; this.i = (this.i + 1) % n;
      if (e.dead) continue;
      if (!this.static(e)) { this.set(e, false); e.dead = true; this.stats.dynamic++; continue; }
      const w = e.root.matrixWorld.elements, L = e.local;
      const x = w[0] * L.x + w[4] * L.y + w[8] * L.z + w[12] - cx, y = w[1] * L.x + w[5] * L.y + w[9] * L.z + w[13] - cy, z = w[2] * L.x + w[6] * L.y + w[10] * L.z + w[14] - cz;
      const d = Math.sqrt(x * x + y * y + z * z) - e.r;   // nearest point of the sphere
      let lim = e.r * k; if (e.fogged && fogD < lim) lim = fogD;
      this.set(e, e.out ? d > lim : d > lim * 1.06);
    }
  }
  /* show everything again (fast travel, photo mode, a cutscene that cuts far away) */
  reveal() { for (const e of this.list) this.set(e, false); for (const e of this.bodies) if (e.out) this.setBody(e, false); }
}
