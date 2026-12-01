/* High-fidelity gore system:
   - Directional blood sprays, mist, wall/ground splats, and spreading pools.
   - Persistent bone-attached 3D bullet holes (headshots leave a dark crimson cavity
     locked directly onto the skull; body/limb shots leave bloodied entry wounds).
   - Decapitation (shotgun headshots & close blasts): vanishes the head mesh/parts,
     attaches a ragged bloody neck stump with exposed white cervical spine, fires
     bouncing skull/flesh gib chunks, and pumps a pulsing arterial neck fountain.
   - Exploded/charred bodies: scorches skin and clothing materials, spawns blast
     gibs, adds shrapnel wounds, and emits rising smoke from charred corpses.
   - Fully pooled/shared geometries & clean clearBody(pd) restoration on respawn. */
import * as THREE from "three";
import { flat } from "./ps1.js?v=dev";

function splatTex(seed) {
  const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d");
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const r = 2 + R() * (i < 3 ? 9 : 4), a = R() * 6.28, d = i < 3 ? R() * 3 : 4 + R() * 10;
    g.fillStyle = `rgba(${70 + R() * 30 | 0},${4 + R() * 8 | 0},${6 + R() * 8 | 0},${0.75 + R() * 0.25})`;
    g.beginPath(); g.arc(16 + Math.cos(a) * d, 16 + Math.sin(a) * d, r, 0, 6.29); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; return t;
}

function woundTex(isHead) {
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const r = 32;
  // ragged blood halo
  const halo = g.createRadialGradient(r, r, 3, r, r, r);
  halo.addColorStop(0, "rgba(65,4,6,0.98)");
  halo.addColorStop(0.35, "rgba(110,8,10,0.9)");
  halo.addColorStop(0.68, "rgba(85,6,8,0.42)");
  halo.addColorStop(1, "rgba(70,4,6,0)");
  g.fillStyle = halo; g.fillRect(0, 0, 64, 64);
  // short blood trickle streaks downward (+y on canvas)
  g.fillStyle = "rgba(95,6,8,0.78)";
  g.beginPath(); g.moveTo(r - 3, r + 4); g.lineTo(r + 3, r + 4); g.lineTo(r + 1.5, r + (isHead ? 26 : 18)); g.lineTo(r - 1.5, r + (isHead ? 24 : 16)); g.closePath(); g.fill();
  // deep dark entry cavity
  const core = g.createRadialGradient(r, r, 0, r, r, isHead ? 10 : 8);
  core.addColorStop(0, "rgba(4,0,1,1)");
  core.addColorStop(0.65, "rgba(22,2,3,0.98)");
  core.addColorStop(1, "rgba(70,5,7,0)");
  g.fillStyle = core; g.beginPath(); g.arc(r, r, isHead ? 10 : 8, 0, 6.29); g.fill();
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; return t;
}

const _wPos = new THREE.Vector3(), _wQuat = new THREE.Quaternion(), _lPos = new THREE.Vector3(), _lNorm = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1), _tmpQ = new THREE.Quaternion(), _tmpE = new THREE.Euler(), _tmpS = new THREE.Vector3();
const HEAD_SLOTS = ["hair", "eyes", "brows", "lashes", "hat"];

export class Gore {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    // airborne blood droplets
    const N = 420, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
    this.drops = { N, k: 0, g, list: Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), life: 0 })) };
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x6e090c, size: 0.075, transparent: true, opacity: 0.95, depthWrite: false }));
    pts.frustumCulled = false; scene.add(pts);

    // physical bouncing gibs (skull shards, flesh chunks, exploded debris)
    const GN = 72;
    this.gibMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.055, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), GN);
    this.gibMesh.count = GN; this.gibMesh.frustumCulled = false; this.gibMesh.castShadow = false;
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color(0x6a0a0c);
    for (let i = 0; i < GN; i++) { this.gibMesh.setMatrixAt(i, zeroM); this.gibMesh.setColorAt(i, col); }
    this.gibMesh.instanceMatrix.needsUpdate = true;
    if (this.gibMesh.instanceColor) this.gibMesh.instanceColor.needsUpdate = true;
    scene.add(this.gibMesh);
    this.gibs = {
      N: GN, k: 0,
      list: Array.from({ length: GN }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), life: 0, rest: true, bounces: 0 }))
    };

    // splats: instanced quads laid on walls and ground
    this.splats = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: splatTex(7), transparent: true, depthWrite: false, ...flat(-4) }), 110);
    this.splats.count = 0; this.si = 0; this.splats.frustumCulled = false; this.splats.renderOrder = 2; scene.add(this.splats);
    this.poolMat = new THREE.MeshLambertMaterial({ map: splatTex(31), transparent: true, depthWrite: false, ...flat(-5) });
    this.pools = [];
    this.fountains = []; // active arterial neck spurts { pd, bone, t, cd }
    this.smokers = [];   // smoking charred/exploded bodies { pd, t, cd }

    // shared wound & neck-stump geometries/materials (zero leaks on ped recycle)
    this.woundGeo = new THREE.PlaneGeometry(1, 1);
    this.headWoundMat = new THREE.MeshBasicMaterial({ map: woundTex(true), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.bodyWoundMat = new THREE.MeshBasicMaterial({ map: woundTex(false), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.stumpMat = new THREE.MeshLambertMaterial({ color: 0x5c080a, flatShading: true });
    this.meatMat = new THREE.MeshLambertMaterial({ color: 0x8a1014, flatShading: true });
    this.boneMat = new THREE.MeshLambertMaterial({ color: 0xded6c4, flatShading: true });
    this.cavityMat = new THREE.MeshBasicMaterial({ color: 0x180203 });
    this.stumpGeos = {
      collar: new THREE.CylinderGeometry(0.056, 0.068, 0.07, 8),
      spine: new THREE.CylinderGeometry(0.017, 0.02, 0.065, 6),
      cavity: new THREE.CircleGeometry(0.048, 8).rotateX(-Math.PI / 2),
      chunk: new THREE.DodecahedronGeometry(0.022, 0)
    };

    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._z = new THREE.Vector3(0, 0, 1);
  }

  // blood burst at impact point
  hit(point, dir, amount = 1, fx) {
    const D = this.drops, n = Math.round(16 * amount), d = dir.clone().setY(Math.max(dir.y, 0)).normalize();
    for (let i = 0; i < n; i++) {
      const q = D.list[D.k++ % D.N];
      q.p.copy(point);
      const back = Math.random() < 0.32 ? -0.65 : 1;
      q.v.set(d.x * back * (2.2 + Math.random() * 4.5) + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 2.8, d.z * back * (2.2 + Math.random() * 4.5) + (Math.random() - 0.5) * 2.4);
      q.life = 1.7;
    }
    if (fx) fx.puff(point, d.clone().multiplyScalar(0.8), 0.35 + amount * 0.22, 0.52, 0x5a0808, 0.72);
    const end = point.clone().addScaledVector(d, 3.8), h = this.world.grid.hit(point, end);
    if (h.t < 1) this.splat(point.clone().lerp(end, h.t), new THREE.Vector3(h.nx, h.ny, h.nz), 0.6 + amount * 0.42);
    const gp = point.clone().addScaledVector(d, 0.7 + Math.random() * 1.1); gp.y = this.world.heightAt(gp.x, gp.z);
    this.splat(gp, new THREE.Vector3(0, 1, 0), 0.5 + amount * 0.35);
  }

  // spawn physical bouncing flesh/skull/charred gib chunks
  spawnGibs(point, dir, count = 10, kind = "head") {
    const G = this.gibs, c = new THREE.Color();
    const baseDir = dir ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const idx = G.k++ % G.N, q = G.list[idx];
      q.p.copy(point).add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14));
      const spd = kind === "blast" ? 4.5 + Math.random() * 7.5 : 2.8 + Math.random() * 5.2;
      q.v.set(
        baseDir.x * spd * 0.75 + (Math.random() - 0.5) * spd * 1.1,
        1.6 + Math.random() * (kind === "blast" ? 5.5 : 3.6),
        baseDir.z * spd * 0.75 + (Math.random() - 0.5) * spd * 1.1
      );
      q.r.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      q.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
      const sx = 0.55 + Math.random() * 0.95, sy = 0.4 + Math.random() * 0.7, sz = 0.55 + Math.random() * 0.95;
      q.s.set(sx, sy, sz);
      q.life = 14 + Math.random() * 6; q.rest = false; q.bounces = 0; q.i = idx;
      if (kind === "head" && i % 4 === 0) c.setHex(0xd6ccb8);       // pale skull shard
      else if (kind === "head" && i % 5 === 1) c.setHex(0xa83840);  // brain/pink tissue
      else if (kind === "blast" && i % 2 === 0) c.setHex(0x281414); // charred meat
      else c.setHex(i % 2 ? 0x6c0a0d : 0x4a0608);                   // dark crimson flesh
      this.gibMesh.setColorAt(idx, c);
    }
    if (this.gibMesh.instanceColor) this.gibMesh.instanceColor.needsUpdate = true;
    this.gibMesh.instanceMatrix.needsUpdate = true;
  }

  // attach a persistent 3D bullet wound / headshot cavity directly onto the struck bone
  wound(pd, bone, worldPos, worldNormal, kind = "body") {
    if (!pd || !bone || !worldPos) return;
    if (kind === "head" && pd.headless) return;
    pd.wounds = pd.wounds || [];
    if (pd.wounds.length >= 6) {
      const old = pd.wounds.shift();
      if (old.parent) old.parent.remove(old);
    }
    bone.updateMatrixWorld(true);
    _lPos.copy(worldPos);
    bone.worldToLocal(_lPos);
    bone.getWorldQuaternion(_wQuat);
    _lNorm.copy(worldNormal || _zAxis).normalize().applyQuaternion(_wQuat.invert());
    if (_lNorm.lengthSq() < 1e-6) _lNorm.set(0, 0, 1);
    else _lNorm.normalize();
    // keep the decal sitting right on the surface so it never hides inside the skull/torso
    const maxR = kind === "head" ? 0.105 : 0.14;
    if (_lPos.length() > maxR) _lPos.setLength(maxR);
    _lPos.addScaledVector(_lNorm, kind === "head" ? 0.014 : 0.012);

    const mesh = new THREE.Mesh(this.woundGeo, kind === "head" ? this.headWoundMat : this.bodyWoundMat);
    const sz = kind === "head" ? 0.075 + Math.random() * 0.025 : 0.095 + Math.random() * 0.035;
    mesh.scale.set(sz, sz, 1);
    mesh.position.copy(_lPos);
    mesh.quaternion.setFromUnitVectors(_zAxis, _lNorm);
    mesh.rotateZ(Math.random() * 6.28);
    mesh.renderOrder = 3;
    bone.add(mesh);
    pd.wounds.push(mesh);
  }

  // shotgun / close explosion decapitation: vanishes head, adds bloody neck stump + exposed spine + gibs + arterial fountain
  decapitate(pd, dir, point, fx) {
    if (!pd || pd.headless || !pd.B) return;
    pd.headless = true;
    // collapse head bone so skinned head geometry shrinks cleanly inside the neck stump
    if (pd.B.head) pd.B.head.scale.setScalar(0.001);
    // hide head accessories & hair
    if (pd.h && pd.h.parts) {
      for (const slot of HEAD_SLOTS) if (pd.h.parts[slot] && pd.h.parts[slot].mesh) pd.h.parts[slot].mesh.visible = false;
    }
    if (pd.helmet) pd.helmet.visible = false;
    // remove any existing wounds on the now-destroyed head
    if (pd.wounds && pd.B.head) {
      pd.wounds = pd.wounds.filter((w) => { if (w.parent === pd.B.head) { pd.B.head.remove(w); return false; } return true; });
    }
    // build/attach ragged bloody neck stump to neck01
    if (!pd.neckStump) {
      const st = new THREE.Group();
      const collar = new THREE.Mesh(this.stumpGeos.collar, this.stumpMat); collar.position.y = 0.03; st.add(collar);
      const cav = new THREE.Mesh(this.stumpGeos.cavity, this.cavityMat); cav.position.y = 0.066; st.add(cav);
      const spine = new THREE.Mesh(this.stumpGeos.spine, this.boneMat); spine.position.set(0, 0.07, -0.015); st.add(spine);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ch = new THREE.Mesh(this.stumpGeos.chunk, i % 2 ? this.meatMat : this.stumpMat);
        ch.position.set(Math.cos(a) * 0.045, 0.058 + (i % 2) * 0.015, Math.sin(a) * 0.045);
        ch.scale.set(0.8 + (i % 3) * 0.3, 1.1, 0.8);
        st.add(ch);
      }
      pd.neckStump = st;
      pd.B.neck.add(st);
    }
    pd.neckStump.visible = true;

    const pt = point || _wPos.setFromMatrixPosition(pd.B.neck.matrixWorld);
    this.hit(pt, dir || new THREE.Vector3(0, 1, 0), 3.6, fx);
    this.spawnGibs(pt, dir, 16, "head");
    if (fx) {
      fx.puff(pt, (dir || new THREE.Vector3(0, 1, 0)).clone().multiplyScalar(1.3), 0.85, 1.1, 0x5c0608, 0.85);
      fx.sparks(pt, 16, dir || new THREE.Vector3(0, 1, 0), 4.2, 0x520608, 0.65);
    }
    // pulsing arterial blood fountain from neck stump
    this.fountains.push({ pd, bone: pd.B.neck, t: 3.6, cd: 0, fx });
  }

  // exploded / charred body: scorched dark skin & clothes, blast gibs, shrapnel wounds, rising smoke
  charBody(pd, blastOrigin, dist = 3, fx) {
    if (!pd || !pd.h) return;
    pd.exploded = true;
    if (!pd._origMats) {
      pd._origMats = [];
      pd.h.group.traverse((m) => {
        if (!m.isMesh || !m.material) return;
        const mat = m.material;
        if ((mat === pd.h.bodyMat || (mat.userData && mat.userData.hi === pd.h.bodyMat)) && pd.h.bodyMat && pd.h.bodyMat.userData && pd.h.bodyMat.userData.u) {
          const u = pd.h.bodyMat.userData.u;
          pd._origMats.push({ mat, u, tone: u.tone.value, color: mat.color ? mat.color.getHex() : null });
          u.tone.value = -2.2; // deep charred skin tone
          if (mat.color) mat.color.setHex(0x3a201c);
        } else if (mat.color && (m.name === "body" || m.name === "head" || m.name === "outfit" || m.name === "shoes" || m.name === "hair")) {
          // clone material before charring so other NPCs aren't affected
          const cloned = mat.clone();
          pd._origMats.push({ mesh: m, origMat: mat, clonedMat: cloned });
          cloned.color.multiplyScalar(0.22);
          cloned.color.r = Math.min(1, cloned.color.r + 0.08);
          m.material = cloned;
        }
      });
    }
    const at = pd.B ? _wPos.setFromMatrixPosition(pd.B.chest.matrixWorld).clone() : pd.h.group.position.clone().setY(pd.h.group.position.y + 1);
    const outDir = blastOrigin ? at.clone().sub(new THREE.Vector3(blastOrigin.x, at.y - 0.5, blastOrigin.z)).normalize() : new THREE.Vector3(0, 1, 0);
    this.hit(at, outDir, dist < 4.5 ? 3.2 : 1.8, fx);
    if (dist < 5.5) this.spawnGibs(at, outDir, dist < 3.5 ? 14 : 7, "blast");
    if (pd.B) {
      this.wound(pd, pd.B.chest, at, outDir, "body");
      if (dist < 3.4 && !pd.headless) this.decapitate(pd, outDir, _wPos.setFromMatrixPosition(pd.B.neck.matrixWorld).clone(), fx);
    }
    this.smokers.push({ pd, t: 8.5, cd: 0, fx });
  }

  // cleanly undo decapitation, wounds, and charring when a pooled ped/cop revives or despawns
  clearBody(pd) {
    if (!pd) return;
    if (pd.B && pd.B.head) pd.B.head.scale.set(1, 1, 1);
    if (pd.h && pd.h.parts) {
      for (const slot of HEAD_SLOTS) if (pd.h.parts[slot] && pd.h.parts[slot].mesh) pd.h.parts[slot].mesh.visible = true;
    }
    if (pd.helmet) pd.helmet.visible = !!pd.swat;
    if (pd.neckStump) pd.neckStump.visible = false;
    if (pd.wounds) {
      for (const w of pd.wounds) if (w.parent) w.parent.remove(w);
      pd.wounds.length = 0;
    }
    if (pd._origMats) {
      for (const r of pd._origMats) {
        if (r.mesh) { r.mesh.material = r.origMat; if (r.clonedMat) r.clonedMat.dispose(); }
        else if (r.mat) {
          if (r.u && r.u.tone) r.u.tone.value = r.tone;
          else if (r.mat.userData && r.mat.userData.u) r.mat.userData.u.tone.value = r.tone;
          if (r.color !== null && r.mat.color) r.mat.color.setHex(r.color);
        }
      }
      pd._origMats = null;
    }
    pd.headless = false; pd.exploded = false;
    this.fountains = this.fountains.filter((f) => f.pd !== pd);
    this.smokers = this.smokers.filter((s) => s.pd !== pd);
  }

  splat(p, n, size) {
    const m = this._m, q = this._q.setFromUnitVectors(this._z, n.lengthSq() ? n.normalize() : n.set(0, 1, 0));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(this._z, Math.random() * 6.28));
    m.compose(p.clone().addScaledVector(n, 0.02), q, new THREE.Vector3(size, size, size));
    this.splats.setMatrixAt(this.si % 110, m); this.si++; this.splats.count = Math.min(110, this.si); this.splats.instanceMatrix.needsUpdate = true;
  }

  pool(at) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), this.poolMat); mesh.scale.setScalar(0.01); mesh.renderOrder = 2; this.scene.add(mesh);
    this.pools.push({ mesh, at, t: 0, size: 0.9 + Math.random() * 0.65 });
    if (this.pools.length > 24) { const o = this.pools.shift(); this.scene.remove(o.mesh); o.mesh.geometry.dispose(); }
  }

  snapshotNear(x, z, r) {
    const m = this._m, p = new THREE.Vector3(), splats = [], pools = [];
    for (let i = 0; i < this.splats.count; i++) {
      this.splats.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      const e = m.elements, sc = Math.hypot(e[0], e[1], e[2]);
      if (sc > 1e-4 && Math.hypot(p.x - x, p.z - z) < r) splats.push(m.clone());
    }
    for (const P of this.pools) { const q = P.mesh.position; if (Math.hypot(q.x - x, q.z - z) < r) pools.push({ x: q.x, y: q.y, z: q.z, s: P.size }); }
    return { splats, pools };
  }

  restore(snap) {
    for (const m of snap.splats) { this.splats.setMatrixAt(this.si % 110, m); this.si++; }
    this.splats.count = Math.min(110, this.si); this.splats.instanceMatrix.needsUpdate = true;
    for (const q of snap.pools) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), this.poolMat); mesh.position.set(q.x, q.y, q.z); mesh.scale.setScalar(q.s); mesh.renderOrder = 2; this.scene.add(mesh); this.pools.push({ mesh, at: null, t: 99, size: q.s });
      while (this.pools.length > 24) { const o = this.pools.shift(); this.scene.remove(o.mesh); o.mesh.geometry.dispose(); }
    }
  }

  clearNear(x, z, r) {
    const m = this._m, p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.splats.count; i++) { this.splats.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - x, p.z - z) < r) this.splats.setMatrixAt(i, zero); }
    this.splats.instanceMatrix.needsUpdate = true;
    this.pools = this.pools.filter((P) => { const q = P.mesh.position; if (Math.hypot(q.x - x, q.z - z) < r) { this.scene.remove(P.mesh); P.mesh.geometry.dispose(); return false; } return true; });
    for (const q of this.drops.list) if (Math.hypot(q.p.x - x, q.p.z - z) < r) { q.life = 0; q.p.y = -999; }
    for (let i = 0; i < this.gibs.N; i++) {
      const g = this.gibs.list[i];
      if (Math.hypot(g.p.x - x, g.p.z - z) < r) { g.life = 0; g.rest = true; g.p.y = -999; this.gibMesh.setMatrixAt(i, zero); }
    }
    this.gibMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    // 1. airborne blood droplets
    const D = this.drops, pa = D.g.attributes.position;
    for (let i = 0; i < D.N; i++) {
      const q = D.list[i];
      if (q.life > 0) {
        q.life -= dt; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt);
        const g = this.world.heightAt(q.p.x, q.p.z);
        if (q.p.y <= g) { if (Math.random() < 0.22) this.splat(new THREE.Vector3(q.p.x, g, q.p.z), new THREE.Vector3(0, 1, 0), 0.18 + Math.random() * 0.24); q.life = 0; }
        if (q.life <= 0) q.p.y = -999;
      }
      pa.setXYZ(i, q.p.x, q.p.y, q.p.z);
    }
    pa.needsUpdate = true;

    // 2. bouncing physical gib chunks
    let gibDirty = false;
    const G = this.gibs;
    for (let i = 0; i < G.N; i++) {
      const q = G.list[i];
      if (q.life <= 0) continue;
      q.life -= dt;
      if (q.life <= 0) {
        this._m.makeScale(0, 0, 0); this.gibMesh.setMatrixAt(i, this._m); gibDirty = true; continue;
      }
      if (!q.rest) {
        q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt);
        q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt;
        const gy = this.world.heightAt(q.p.x, q.p.z) + 0.035;
        if (q.p.y < gy) {
          q.p.y = gy;
          if (q.v.y < -1.0 && Math.random() < 0.65) this.splat(new THREE.Vector3(q.p.x, gy - 0.02, q.p.z), new THREE.Vector3(0, 1, 0), 0.22 + Math.random() * 0.22);
          q.v.y *= -0.32; q.v.x *= 0.48; q.v.z *= 0.48; q.w.multiplyScalar(0.45); q.bounces++;
          if (q.bounces > 3 || (Math.abs(q.v.y) < 0.25 && Math.hypot(q.v.x, q.v.z) < 0.25)) q.rest = true;
        }
        _tmpQ.setFromEuler(q.r); this._m.compose(q.p, _tmpQ, q.s);
        this.gibMesh.setMatrixAt(i, this._m); gibDirty = true;
      }
    }
    if (gibDirty) this.gibMesh.instanceMatrix.needsUpdate = true;

    // 3. arterial neck fountains on decapitated bodies (pulsing spurt!)
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      f.t -= dt; f.cd -= dt;
      if (f.t <= 0 || !f.pd || !f.pd.h || !f.pd.h.group.visible) { this.fountains.splice(i, 1); continue; }
      if (f.cd <= 0) {
        f.cd = 0.06;
        const pulse = 0.55 + 0.45 * Math.sin(f.t * 14);
        f.bone.updateMatrixWorld(true);
        _wPos.setFromMatrixPosition(f.bone.matrixWorld);
        f.bone.getWorldQuaternion(_wQuat);
        const upDir = _lNorm.set(0, 1, 0).applyQuaternion(_wQuat).normalize();
        const cnt = Math.max(1, Math.round(3 * pulse * Math.min(1, f.t / 1.2)));
        for (let k = 0; k < cnt; k++) {
          const q = D.list[D.k++ % D.N];
          q.p.copy(_wPos);
          const sp = (1.6 + Math.random() * 2.2) * pulse * Math.min(1, f.t / 1.5);
          q.v.set(upDir.x * sp + (Math.random() - 0.5) * 0.9, Math.abs(upDir.y) * sp + 0.9 + Math.random() * 1.1, upDir.z * sp + (Math.random() - 0.5) * 0.9);
          q.life = 1.2;
        }
      }
    }

    // 4. rising smoke from charred/exploded bodies
    for (let i = this.smokers.length - 1; i >= 0; i--) {
      const s = this.smokers[i];
      s.t -= dt; s.cd -= dt;
      if (s.t <= 0 || !s.pd || !s.pd.h || !s.pd.h.group.visible) { this.smokers.splice(i, 1); continue; }
      if (s.cd <= 0 && s.fx) {
        s.cd = 0.22 + Math.random() * 0.16;
        const pos = s.pd.rag ? s.pd.rag.p[0].clone() : s.pd.h.group.position.clone().setY(s.pd.h.group.position.y + 0.5);
        s.fx.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3), 0.75, 1.3, 0x22201e, 0.45 * Math.min(1, s.t / 3));
      }
    }

    // 5. spreading blood pools
    for (const P of this.pools) {
      P.t += dt; const p = P.at && P.at();
      if (p && P.t < 3.0) P.mesh.position.set(p.x, this.world.heightAt(p.x, p.z) + 0.03, p.z);
      const k = Math.max(0, Math.min(1, (P.t - 1.2) / 11)); P.mesh.scale.setScalar(0.01 + P.size * Math.sqrt(k));
    }
  }
}
