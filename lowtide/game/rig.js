/* Procedural body work on top of the animation clips: find the bones that
   matter on either rig (MakeHuman from game/human.js, or the Mixamo fallback),
   point a bone at something, two-bone IK for the arms, and a 19-point
   anatomical verlet ragdoll with articulated spine/chest, joint constraints,
   bone-targeted bullet impacts, blast launches, and live pain-writhing for
   incapacitated characters. */
import * as THREE from "three";

const MH = { hips: "root", spine: "spine04", chest: "spine02", neck: "neck01", head: "head",
  armL: ["upperarm01_L", "lowerarm01_L", "wrist_L", "finger3-1_L"], armR: ["upperarm01_R", "lowerarm01_R", "wrist_R", "finger3-1_R"],
  legL: ["upperleg01_L", "lowerleg01_L", "foot_L", "toe1-1_L"], legR: ["upperleg01_R", "lowerleg01_R", "foot_R", "toe1-1_R"] };
const MX = { hips: "Hips", spine: "Spine", chest: "Spine2", neck: "Neck", head: "Head",
  armL: ["LeftArm", "LeftForeArm", "LeftHand", "LeftHandMiddle1"], armR: ["RightArm", "RightForeArm", "RightHand", "RightHandMiddle1"],
  legL: ["LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase"], legR: ["RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"] };

export function findBones(root) {
  const by = {};
  root.traverse((o) => { if (o.isBone) by[o.name.replace(/^mixamorig:?/, "")] = o; });
  const T = by.root && by.spine04 ? MH : by.Hips ? MX : null;
  if (!T) return null;
  const get = (n) => by[n] || null, out = {};
  for (const [k, v] of Object.entries(T)) out[k] = Array.isArray(v) ? v.map(get) : get(v);
  return Object.values(out).flat().every(Boolean) ? out : null;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _id = new THREE.Quaternion();
export const wpos = (b, out = new THREE.Vector3()) => out.setFromMatrixPosition(b.matrixWorld);

// rotate a bone by a world-space rotation, and bring its children along
export function turnWorld(b, q) {
  b.parent.getWorldQuaternion(_pq); b.getWorldQuaternion(_wq);
  b.quaternion.copy(_pq.invert().multiply(_wq.premultiply(q)));
  b.updateMatrixWorld(true);
}
// turn bone b so the line from it to `child` points along dir (weight w)
export function point(b, child, dir, w = 1) {
  wpos(b, _a); wpos(child, _b); _b.sub(_a);
  if (_b.lengthSq() < 1e-8 || dir.lengthSq() < 1e-8) return;
  _b.normalize();
  _q.setFromUnitVectors(_b, dir); if (w < 1) _q.slerpQuaternions(_id, _q, w);
  turnWorld(b, _q);
}

// two-bone IK: put chain[2] (the hand) at target, elbow bending toward pole
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3(), _E = new THREE.Vector3(), _T = new THREE.Vector3();
export function ik(chain, target, pole, w = 1) {
  const [a, b, c] = chain;
  wpos(a, _A); wpos(b, _B); wpos(c, _C);
  const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C);
  _T.copy(_C).lerp(target, w);
  _D.copy(_T).sub(_A); const d = THREE.MathUtils.clamp(_D.length(), 0.02, (l1 + l2) * 0.999); _D.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _P.copy(pole).addScaledVector(_D, -pole.dot(_D));
  if (_P.lengthSq() < 1e-8) _P.set(0, 1, 0); else _P.normalize();
  _E.copy(_A).addScaledVector(_D, x).addScaledVector(_P, h);
  point(a, b, _B.copy(_E).sub(_A).normalize());
  point(b, c, _B.copy(_A).addScaledVector(_D, d).sub(_E).normalize());
}

/* ---------------- 19-point anatomical ragdoll ----------------
   Pelvis, mid-spine, chest, neck, head-top, plus shoulders/elbows/wrists and
   hips/knees/ankles/toes. Articulated spine lets bodies curl over bonnets,
   double over on gut shots, snap back on headshots, and writhe/clutch wounds
   while incapacitated on the ground. */
const PTS = [
  "hips", "spine", "chest", "neck", "top",
  "shL", "elL", "haL", "shR", "elR", "haR",
  "thL", "knL", "anL", "toL", "thR", "knR", "anR", "toR"
];
const I = Object.fromEntries(PTS.map((n, i) => [n, i]));
const MASS = {
  hips: 9.0, spine: 6.5, chest: 7.5, neck: 3.0, top: 4.5,
  shL: 2.2, shR: 2.2, elL: 1.4, elR: 1.4, haL: 0.65, haR: 0.65,
  thL: 5.0, thR: 5.0, knL: 3.0, knR: 3.0, anL: 1.2, anR: 1.2, toL: 0.4, toR: 0.4
};
const RAD = { hips: 0.13, spine: 0.125, chest: 0.13, neck: 0.10, top: 0.11, shL: 0.085, shR: 0.085, knL: 0.07, knR: 0.07 };
const STICKS = [
  // articulated torso core + ribcage triangle
  ["hips", "spine"], ["spine", "chest"], ["chest", "neck"], ["neck", "top"],
  ["chest", "shL"], ["chest", "shR"], ["neck", "shL"], ["neck", "shR"], ["shL", "shR"],
  ["spine", "shL"], ["spine", "shR"],
  // pelvis triangle
  ["hips", "thL"], ["hips", "thR"], ["thL", "thR"], ["spine", "thL"], ["spine", "thR"],
  // arms
  ["shL", "elL"], ["elL", "haL"], ["shR", "elR"], ["elR", "haR"],
  // legs & feet
  ["thL", "knL"], ["knL", "anL"], ["anL", "toL"], ["knL", "toL"],
  ["thR", "knR"], ["knR", "anR"], ["anR", "toR"], ["knR", "toR"]
];
// anatomical minimum separation distances (prevent folding flat or inverting spine/neck/limbs)
const MINS = [
  ["hips", "chest", 0.84], ["spine", "neck", 0.84], ["hips", "neck", 0.76],
  ["chest", "top", 0.82], ["shL", "top", 0.78], ["shR", "top", 0.78],
  ["thL", "shL", 0.74], ["thR", "shR", 0.74],
  ["thL", "anL", 0.48], ["thR", "anR", 0.48],
  ["shL", "haL", 0.36], ["shR", "haR", 0.36],
  ["knL", "knR", 0.14], ["anL", "anR", 0.12],
  ["elL", "spine", 0.18], ["elR", "spine", 0.18]
];
const ZONE_NODES = {
  head: [I.top, I.neck],
  neck: [I.neck, I.top, I.chest],
  chest: [I.chest, I.spine, I.shL, I.shR],
  pelvis: [I.hips, I.spine, I.thL, I.thR],
  armL: [I.elL, I.shL, I.haL],
  armR: [I.elR, I.shR, I.haR],
  legL: [I.knL, I.thL, I.anL],
  legR: [I.knR, I.thR, I.anR]
};

const H = 1 / 90, ITER = 8, MU_S = 0.76, MU_K = 0.52;
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _up = new THREE.Vector3(), _l = new THREE.Vector3(), _w = new THREE.Vector3();

// a car's roofline at a point along it (car space z): bonnet, glass, roof, boot
const PROFILE = new Map();
function profile(m) {
  let P = PROFILE.get(m.id); if (P) return P;
  const o = m.outline, c = m.cab, N = 24, hl = m.L / 2; P = { n: N, hl, y: new Float32Array(N + 1) };
  for (let i = 0; i <= N; i++) {
    const z = -hl + 2 * hl * i / N; let y = m.clear + 0.3;
    for (let k = 0; k < o.length - 1; k++) { const [z0, y0] = o[k], [z1, y1] = o[k + 1]; if ((z - z0) * (z - z1) <= 0 && z0 !== z1) y = Math.max(y, y0 + (y1 - y0) * (z - z0) / (z1 - z0)); }
    if (z <= c.zf && z >= c.zr) { const r = z >= c.zrr && z <= c.zrf ? c.roof : z > c.zrf ? c.roof - (c.roof - c.belt) * (z - c.zrf) / Math.max(0.01, c.zf - c.zrf) : c.roof - (c.roof - c.belt) * (c.zrr - z) / Math.max(0.01, c.zrr - c.zr); y = Math.max(y, r); }
    if (m.bed && z > m.bed.z0 && z < m.bed.z1) y = Math.min(y, m.bed.floor + 0.05);
    P.y[i] = y;
  }
  PROFILE.set(m.id, P); return P;
}
const roofAt = (m, lz) => { const P = profile(m), u = (lz + P.hl) / (2 * P.hl) * P.n, i = Math.max(0, Math.min(P.n - 1, Math.floor(u))), k = Math.max(0, Math.min(1, u - i)); return P.y[i] + (P.y[i + 1] - P.y[i]) * k; };

export class Ragdoll {
  constructor(B, world, vel, hit) {
    this.B = B; this.w = world; this.t = 0; this.sleep = 0;
    const hips = wpos(B.hips), spine = wpos(B.spine), chest = wpos(B.chest), neck = wpos(B.neck);
    const top = wpos(B.head).add(wpos(B.head, _a).sub(neck).multiplyScalar(1.55));
    const src = {
      hips, spine, chest, neck, top,
      shL: wpos(B.armL[0]), elL: wpos(B.armL[1]), haL: wpos(B.armL[2]),
      shR: wpos(B.armR[0]), elR: wpos(B.armR[1]), haR: wpos(B.armR[2]),
      thL: wpos(B.legL[0]), knL: wpos(B.legL[1]), anL: wpos(B.legL[2]), toL: wpos(B.legL[3]),
      thR: wpos(B.legR[0]), knR: wpos(B.legR[1]), anR: wpos(B.legR[2]), toR: wpos(B.legR[3])
    };
    this.p = PTS.map((n) => src[n].clone());
    this.im = PTS.map((n) => 1 / MASS[n]);
    this.rad = PTS.map((n) => RAD[n] || 0.06);
    this.pen = new Float32Array(PTS.length);
    this.o = this.p.map((p) => p.clone().addScaledVector(vel || _a.set(0, 0, 0), -H));
    this.sticks = STICKS.map(([a, b]) => [I[a], I[b], Math.max(0.04, this.p[I[a]].distanceTo(this.p[I[b]]))]);
    this.mins = MINS.map(([a, b, k]) => [I[a], I[b], Math.max(0.04, this.p[I[a]].distanceTo(this.p[I[b]]) * k)]);
    this.thigh = Math.max(0.2, this.p[I.thL].distanceTo(this.p[I.knL]));
    this.armLen = Math.max(0.18, this.p[I.shL].distanceTo(this.p[I.elL]));
    if (hit) this.impulse(hit.point, hit.dir, hit.force || 4, hit.zone);
    // anatomical stumble collapse based on hit zone
    const dir = hit && hit.dir ? _b.copy(hit.dir).setY(0) : _b.set(0, 0, 1);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
    const side = (Math.random() - 0.5) * 1.4;
    const lat = _A.set(-dir.z, 0, dir.x).multiplyScalar(side);
    const z = hit && hit.zone;
    if (z === "head" || z === "neck") {
      // headshot whiplash: head & upper torso snap backward sharply while knees buckle straight down
      this.kick(I.top, _a.copy(dir).multiplyScalar(3.4).setY(0.8));
      this.kick(I.neck, _a.copy(dir).multiplyScalar(2.4));
      for (const n of ["knL", "knR"]) this.kick(I[n], _a.set(0, -1.2, 0));
    } else if (z === "legL" || z === "legR") {
      // leg shot: swept leg kicks back/up while torso drops toward the struck side
      const kn = z === "legL" ? I.knL : I.knR, an = z === "legL" ? I.anL : I.anR;
      this.kick(kn, _a.copy(dir).multiplyScalar(2.6).setY(0.6));
      this.kick(an, _a.copy(dir).multiplyScalar(2.0).setY(0.4));
      this.kick(I.hips, _a.set(0, -1.5, 0));
      for (const n of ["chest", "neck", "shL", "shR"]) this.kick(I[n], _a.copy(dir).multiplyScalar(-0.4).add(lat));
    } else if (z === "pelvis") {
      // gut shot: mid-spine folds backward/inward while chest pitches forward
      this.kick(I.spine, _a.copy(dir).multiplyScalar(2.0));
      this.kick(I.chest, _a.copy(dir).multiplyScalar(-0.6).setY(-0.8));
      this.kick(I.top, _a.copy(dir).multiplyScalar(-0.8).setY(-0.6));
    } else {
      for (const n of ["chest", "neck", "top", "shL", "shR"]) this.kick(I[n], _a.copy(dir).multiplyScalar(1.5).add(lat));
      for (const n of ["knL", "knR"]) this.kick(I[n], _a.copy(dir).multiplyScalar(-0.5).setY(-0.6));
    }
    this.acc = 0; this.skip = null; this.skipT = 0; this.writhing = false;
  }
  kick(i, v) { this.o[i].addScaledVector(v, -H); }
  // a hit at point along dir: bone-targeted if zone is provided, plus localized falloff
  impulse(point, dir, force, zone) {
    if (!point || !dir) return;
    this.sleep = 0;
    const zNodes = zone && ZONE_NODES[zone];
    if (zNodes) {
      for (let k = 0; k < zNodes.length; k++) {
        const idx = zNodes[k], mult = k === 0 ? 1.15 : 0.65;
        this.kick(idx, _b.copy(dir).multiplyScalar(force * mult * Math.min(1.6, Math.sqrt(this.im[idx] * 4))));
      }
    }
    this.p.forEach((p, i) => {
      const d = p.distanceTo(point), k = Math.max(0, 1 - d / 0.68);
      if (k > 0) this.kick(i, _b.copy(dir).multiplyScalar(force * k * (zNodes ? 0.55 : 1.0) * Math.min(1.6, Math.sqrt(this.im[i] * 4))));
    });
  }
  // explosion shockwave: blasts entire skeleton outward + upward with chaotic limb tumble
  blast(origin, force = 11, mangle = false) {
    this.sleep = 0;
    const h = this.p[I.hips], dir = _b.set(h.x - origin.x, 0, h.z - origin.z);
    if (dir.lengthSq() < 1e-4) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    dir.normalize();
    for (let i = 0; i < this.p.length; i++) {
      const limbBias = i >= I.shL ? 1.15 : 0.95;
      const vx = dir.x * force * limbBias + (Math.random() - 0.5) * force * 0.45;
      const vy = force * (0.48 + Math.random() * 0.35) * limbBias;
      const vz = dir.z * force * limbBias + (Math.random() - 0.5) * force * 0.45;
      this.kick(i, _a.set(vx, vy, vz));
    }
    if (mangle) {
      // loosen minimum limb folding limits so exploded bodies look violently twisted
      for (const m of this.mins) m[2] *= 0.72;
    }
  }
  carry(c) { this.hitCar = c; this.sleep = 0; }
  spin(v) {
    const k = Math.min(1, v / 18); if (k <= 0) return;
    let mx = 0, mz = 0; for (let i = 0; i < this.p.length; i++) { mx += this.p[i].x - this.o[i].x; mz += this.p[i].z - this.o[i].z; }
    const l = Math.hypot(mx, mz) || 1; _w.set(mx / l, 0, mz / l);
    for (const n of ["top", "neck", "chest", "shL", "shR"]) this.kick(I[n], _a.copy(_w).multiplyScalar(2.2 * k).setY(-1.6 * k));
    for (const n of ["anL", "anR", "toL", "toR"]) this.kick(I[n], _a.copy(_w).multiplyScalar(-1.8 * k).setY(1.8 * k));
  }
  // active Euphoria-style neuromuscular writhing while alive & disabled on the ground
  writhe(dt, injury) {
    if (!injury) return;
    this.sleep = 0; this.writhing = true;
    const P = this.p, t = this.t, gY = this.w.heightAt(P[I.hips].x, P[I.hips].z);
    // compute body frame
    _r.copy(P[I.thR]).sub(P[I.thL]); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); else _r.normalize();
    _up.copy(P[I.chest]).sub(P[I.hips]); if (_up.lengthSq() < 1e-6) _up.set(0, 1, 0); else _up.normalize();
    _f.crossVectors(_up, _r).normalize();

    const pull = (idx, target, strength) => {
      _a.copy(target).sub(P[idx]);
      const d = _a.length();
      if (d > 0.02) this.kick(idx, _a.multiplyScalar(Math.min(strength, strength * d) * dt * 16));
    };

    // hands clutch the injured limb or gut
    const hurtPt = injury.zone === "legL" ? P[I.knL] : injury.zone === "legR" ? P[I.knR]
      : injury.zone === "armL" ? P[I.elL] : injury.zone === "armR" ? P[I.elR] : P[I.spine];
    const clutchL = injury.zone !== "armL", clutchR = injury.zone !== "armR";
    if (clutchL) pull(I.haL, hurtPt, 2.4);
    if (clutchR) pull(I.haR, hurtPt, 2.4);

    // sit up slightly / curl upper torso and lift head in pain, shaking head side to side
    const sitY = gY + 0.44 + Math.sin(t * 2.1) * 0.06;
    if (P[I.chest].y < sitY) this.kick(I.chest, _a.set(0, (sitY - P[I.chest].y) * 5.2 * dt * 16, 0));
    const headY = gY + 0.56 + Math.sin(t * 2.8) * 0.05;
    if (P[I.top].y < headY) this.kick(I.top, _a.set(Math.cos(t * 3.4) * 0.35 * dt * 16, (headY - P[I.top].y) * 4.5 * dt * 16, Math.sin(t * 3.4) * 0.35 * dt * 16));

    // roll shoulders gently in agony & draw injured knee up while bracing/kicking good leg
    const roll = Math.sin(t * 1.45) * (injury.rollDir || 1);
    this.kick(I.shL, _a.set(0, roll * 1.4 * dt * 16, 0));
    this.kick(I.shR, _a.set(0, -roll * 1.4 * dt * 16, 0));
    if (injury.zone === "legL" || injury.zone === "legR") {
      const hurtKn = injury.zone === "legL" ? I.knL : I.knR;
      const goodKn = injury.zone === "legL" ? I.knR : I.knL;
      const goodAn = injury.zone === "legL" ? I.anR : I.anL;
      if (P[hurtKn].y < gY + 0.34) this.kick(hurtKn, _a.set(0, 1.8 * dt * 16, 0));
      const kick = Math.sin(t * 2.6) * 0.8;
      this.kick(goodAn, _a.copy(_up).multiplyScalar(kick * dt * 16));
      if (P[goodKn].y < gY + 0.24) this.kick(goodKn, _a.set(0, 1.1 * dt * 16, 0));
    } else {
      // curl both knees in pain
      if (P[I.knL].y < gY + 0.3) this.kick(I.knL, _a.set(0, 1.4 * dt * 16, 0));
      if (P[I.knR].y < gY + 0.3) this.kick(I.knR, _a.set(0, 1.2 * dt * 16, 0));
    }
  }
  step(dt) {
    this.t += dt; if (!this.writhing && this.sleep > 1.5) return false;
    this.writhing = false;
    this.acc = Math.min(this.acc + dt, 0.1);
    let moved = 0, steps = 0;
    while (this.acc >= H) {
      this.acc -= H; steps++;
      for (let i = 0; i < this.p.length; i++) {
        const p = this.p[i], o = this.o[i], vx = (p.x - o.x) * 0.996, vy = (p.y - o.y) * 0.996, vz = (p.z - o.z) * 0.996;
        o.copy(p); p.x += vx; p.y += vy - 9.8 * H * H; p.z += vz;
        moved += vx * vx + vy * vy + vz * vz;
      }
      this.cars = Ragdoll.cars ? Ragdoll.cars(this.p[0].x, this.p[0].z, this) : null;
      this.pen.fill(0);
      for (let it = 0; it < ITER; it++) {
        for (const [a, b, L] of this.sticks) this.fix(a, b, L, 0);
        for (const [a, b, L] of this.mins) this.fix(a, b, L, 1);
        this.joints();
        for (let i = 0; i < this.p.length; i++) this.collide(i, it === ITER - 1);
      }
      // friction where they touch the ground: kinetic while sliding, caught and held once slow enough
      for (let i = 0; i < this.p.length; i++) {
        const d = this.pen[i]; if (d <= 0) continue;
        const p = this.p[i], o = this.o[i], tx = p.x - o.x, tz = p.z - o.z, t = Math.hypot(tx, tz);
        if (t < MU_S * d + 2e-4) { p.x = o.x; p.z = o.z; }
        else { const k = Math.max(0, 1 - (MU_K * d + 1e-4) / t); p.x = o.x + tx * k; p.z = o.z + tz * k; }
      }
    }
    if (!this.sane()) { for (let i = 0; i < this.p.length; i++) { if (this.good && this.good[i]) this.p[i].copy(this.good[i]); this.o[i].copy(this.p[i]); } this.sleep = 2; return false; }
    if (!this.good) this.good = this.p.map((p) => p.clone()); else for (let i = 0; i < this.p.length; i++) this.good[i].copy(this.p[i]);
    if (steps > 0) this.sleep = moved < 2e-7 ? this.sleep + dt : 0;
    return true;
  }
  sane() {
    const h = this.p[0]; if (!isFinite(h.x + h.y + h.z) || Math.abs(h.y) > 500) return false;
    for (const p of this.p) if (!isFinite(p.x + p.y + p.z) || p.distanceToSquared(h) > 9) return false;
    return true;
  }
  fix(a, b, L, minOnly) {
    const A = this.p[a], B = this.p[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    if (minOnly && d >= L) return;
    const wa = this.im[a], wb = this.im[b], k = (d - L) / d / (wa + wb);
    A.x += dx * k * wa; A.y += dy * k * wa; A.z += dz * k * wa; B.x -= dx * k * wb; B.y -= dy * k * wb; B.z -= dz * k * wb;
  }
  // anatomical joint constraints: one-way knee & elbow hinges, hip extension & shoulder cone limits, spine anti-hyperextension
  joints() {
    const P = this.p;
    _r.copy(P[I.thR]).sub(P[I.thL]); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); else _r.normalize();
    _up.copy(P[I.chest]).sub(P[I.hips]); if (_up.lengthSq() < 1e-6) _up.set(0, 1, 0); else _up.normalize();
    _f.crossVectors(_up, _r); if (_f.lengthSq() < 1e-6) _f.set(0, 0, 1); else _f.normalize();

    const hinge = (a, m, b, sign) => {
      const A = P[a], M = P[m], Bp = P[b]; _l.copy(Bp).sub(A); const L2 = _l.lengthSq() || 1e-6;
      const t = _a.copy(M).sub(A).dot(_l) / L2; _w.copy(A).addScaledVector(_l, t);
      const off = _b.copy(M).sub(_w), fd = off.dot(_f) * sign;
      if (fd < 0) { const k = -fd * 0.65; M.addScaledVector(_f, k * sign); A.addScaledVector(_f, -k * sign * 0.2); Bp.addScaledVector(_f, -k * sign * 0.2); }
    };
    hinge(I.thL, I.knL, I.anL, 1); hinge(I.thR, I.knR, I.anR, 1);
    hinge(I.shL, I.elL, I.haL, -1); hinge(I.shR, I.elR, I.haR, -1);

    // thighs don't swing far behind the hips
    for (const [th, kn] of [[I.thL, I.knL], [I.thR, I.knR]]) {
      const back = _a.copy(P[kn]).sub(P[th]).dot(_f);
      if (back < -0.42 * this.thigh) P[kn].addScaledVector(_f, (-0.42 * this.thigh - back) * 0.55);
    }
    // elbows don't hyper-extend far behind the ribcage
    for (const [sh, el] of [[I.shL, I.elL], [I.shR, I.elR]]) {
      const back = _a.copy(P[el]).sub(P[sh]).dot(_f);
      if (back < -0.58 * this.armLen) P[el].addScaledVector(_f, (-0.58 * this.armLen - back) * 0.45);
    }
    // spine doesn't snap backward unnaturally
    const spBack = _a.copy(P[I.spine]).sub(P[I.hips]).dot(_f);
    if (spBack < -0.14) P[I.spine].addScaledVector(_f, (-0.14 - spBack) * 0.4);
  }
  collide(i, last) {
    const p = this.p[i], r = this.rad[i], g = this.w.heightAt(p.x, p.z) + r;
    if (p.y < g) { this.pen[i] = Math.max(this.pen[i], g - p.y); p.y = g; }
    else if (p.y < g + 0.004) this.pen[i] = Math.max(this.pen[i], 9.8 * H * H);
    _a.copy(p); this.w.grid.resolve(_a, r, p.y, 0.1, (o) => !!o.car); p.x = _a.x; p.z = _a.z;
    if (this.cars) for (const c of this.cars) {
      const S = c.S, sn = Math.sin(c.a), cs = Math.cos(c.a), dx = p.x - c.x, dz = p.z - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ly = p.y - (c.y || 0);
      const hw = S.hw + r, hl = S.hl + r; if (Math.abs(lx) > hw || Math.abs(lz) > hl) continue;
      const top = roofAt(c.m, Math.max(-S.hl, Math.min(S.hl, lz))) + r * 0.5; if (ly > top || ly < c.m.clear - 0.1) continue;
      const px = hw - Math.abs(lx), pz = hl - Math.abs(lz), py = top - ly;
      const vx = (c.vx || 0) + (c.om || 0) * dz, vz = (c.vz || 0) - (c.om || 0) * dx, o = this.o[i];
      if (py < px && py < pz) { p.y += py; this.pen[i] = Math.max(this.pen[i], Math.min(py, 0.02) * 0.6); o.x += ((p.x - o.x) - vx * H) * 0.25; o.z += ((p.z - o.z) - vz * H) * 0.25; }
      else if (px < pz) { const s = Math.sign(lx) || 1; p.x += s * px * cs; p.z -= s * px * sn; const vn = vx * cs - vz * sn, pv = ((p.x - o.x) * cs - (p.z - o.z) * sn) / H; if ((pv - vn) * s < 0) { o.x += (pv - vn) * H * cs; o.z -= (pv - vn) * H * sn; } }
      else { const s = Math.sign(lz) || 1; p.x += s * pz * sn; p.z += s * pz * cs; const vn = vx * sn + vz * cs, pv = ((p.x - o.x) * sn + (p.z - o.z) * cs) / H; if ((pv - vn) * s < 0) { o.x += (pv - vn) * H * sn; o.z += (pv - vn) * H * cs; } }
    }
  }
  // turn the skeleton to match all 19 points (including articulated spine & chest!)
  pose(headless = false) {
    if (!this.sane()) return;
    const B = this.B, P = this.p, d = (a, b) => _T.copy(P[I[b]]).sub(P[I[a]]).normalize();
    const want = basis(P[I.hips], P[I.spine], P[I.thL], P[I.thR], _m1);
    const have = basis(wpos(B.hips, _A), wpos(B.spine, _B), wpos(B.legL[0], _C), wpos(B.legR[0], _D), _m2);
    _q.setFromRotationMatrix(want.multiply(have.transpose()));
    turnWorld(B.hips, _q);
    const par = B.hips.parent; _E.copy(P[I.hips]); par.worldToLocal(_E); B.hips.position.copy(_E); B.hips.updateMatrixWorld(true);
    point(B.spine, B.chest, d("spine", "chest"));
    point(B.chest, B.neck, d("chest", "neck"));
    point(B.neck, B.head, d("neck", "top"));
    if (headless) B.head.scale.setScalar(0.001);
    point(B.armL[0], B.armL[1], d("shL", "elL")); point(B.armL[1], B.armL[2], d("elL", "haL"));
    point(B.armR[0], B.armR[1], d("shR", "elR")); point(B.armR[1], B.armR[2], d("elR", "haR"));
    point(B.legL[0], B.legL[1], d("thL", "knL")); point(B.legL[1], B.legL[2], d("knL", "anL")); point(B.legL[2], B.legL[3], d("anL", "toL"));
    point(B.legR[0], B.legR[1], d("thR", "knR")); point(B.legR[1], B.legR[2], d("knR", "anR")); point(B.legR[2], B.legR[3], d("anR", "toR"));
  }
}
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function basis(hips, upPt, l, r, m) {
  _y.copy(upPt).sub(hips).normalize(); _x.copy(r).sub(l); _x.addScaledVector(_y, -_x.dot(_y));
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); else _x.normalize();
  _z.crossVectors(_x, _y);
  return m.makeBasis(_x, _y, _z);
}
