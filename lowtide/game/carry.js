/* Picking things up off the street.
   Severed parts (gore.js pieces: heads, arms, legs): E picks the nearest one up in the right hand, hanging
   (a head by the hair); left click or E again winds back over the shoulder and throws it where you're
   looking. A thrown part that catches someone at speed staggers them (or puts them down).
   Bodies (any dead ragdoll): E hoists them into a fireman's carry over the right shoulder, legs in front,
   arms and head hanging down your back. You trudge (no sprint, no jump, no weapons). E again lowers them
   onto the ground in front of you; a body is only ever set down, never thrown. */
import * as THREE from "three";
import { ik, wpos, RAG } from "./rig.js?v=dev";

const REACH_PART = 1.7, REACH_BODY = 1.9, H = 1 / 90;
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();

// the carried body, in the carrier's frame: [right, up, forward] from the feet
const SHOULDER = {
  hips: [0.13, 1.6, 0.02], spine: [0.11, 1.5, -0.16], chest: [0.09, 1.28, -0.26], neck: [0.08, 1.04, -0.3], top: [0.08, 0.86, -0.32],
  shR: [0.27, 1.22, -0.28], elR: [0.3, 0.98, -0.32], haR: [0.31, 0.74, -0.33],
  shL: [-0.1, 1.24, -0.27], elL: [-0.12, 1.0, -0.31], haL: [-0.13, 0.76, -0.32],
  thR: [0.23, 1.6, 0.06], knR: [0.24, 1.36, 0.34], anR: [0.25, 0.96, 0.4], toR: [0.25, 0.9, 0.52],
  thL: [0.03, 1.6, 0.06], knL: [0.04, 1.36, 0.36], anL: [0.05, 0.96, 0.42], toL: [0.05, 0.9, 0.54]
};
// laid on their back on the ground in front, head off to the right: [right, height above ground, forward]
const LAID = {
  hips: [0, 0.14, 0.95], spine: [0.22, 0.14, 0.95], chest: [0.44, 0.15, 0.95], neck: [0.64, 0.14, 0.95], top: [0.82, 0.13, 0.95],
  shR: [0.5, 0.12, 0.77], elR: [0.3, 0.1, 0.62], haR: [0.08, 0.09, 0.58],
  shL: [0.5, 0.12, 1.13], elL: [0.3, 0.1, 1.28], haL: [0.08, 0.09, 1.32],
  thR: [-0.03, 0.12, 0.85], knR: [-0.44, 0.1, 0.83], anR: [-0.86, 0.09, 0.82], toR: [-0.9, 0.2, 0.82],
  thL: [-0.03, 0.12, 1.05], knL: [-0.44, 0.1, 1.07], anL: [-0.86, 0.09, 1.08], toL: [-0.9, 0.2, 1.08]
};

export class Carry {
  constructor({ player, camera, gore, peds, world, root, sfx, arsenal }) {
    Object.assign(this, { player, camera, gore, peds, world, sfx: sfx || {}, arsenal });
    this.held = null;     // { kind: "part", P } | { kind: "body", pd, t, lower }
    this.throwT = 0;      // wind-up of a throw in progress
    this.flying = [];     // thrown parts still fast enough to hurt someone
    this.offer = null;
    // our own E prompt (the cars have theirs)
    const src = root && root.querySelector(".prompt");
    if (src) { this.prompt = src.cloneNode(true); src.parentNode.appendChild(this.prompt); }
    this.label = document.createElement("span"); this.label.className = "carry-label";
    if (this.prompt) this.prompt.appendChild(this.label);
    // our arms go on after the weapons' (which do nothing while we hold something)
    const prev = player.afterPose;
    player.afterPose = (dt) => { if (prev) prev(dt); this.pose(dt); };
    this.on = null;
  }
  get holding() { return !!this.held; }
  get B() { return this.arsenal && this.arsenal.B; }

  // free: on foot and nothing else has the controls (not driving, talking, in a menu, down)
  update(dt, input, free) {
    this.tickFlying(dt);
    const H0 = this.held;
    if (H0 && H0.kind === "body" && !(H0.pd.dead && H0.pd.rag && H0.pd.h.group.visible)) this.release(true);
    if (H0 && H0.kind === "part" && !(this.gore.parts || []).includes(H0.P)) { this.held = null; this.player.burden = 0; }
    if (!free) { if (this.held) this.drop(); this.showPrompt(null); return false; }
    const h = this.held;
    if (h) {
      this.showPrompt(null);
      // face where you're throwing during the wind-up; otherwise walk where you like
      if (this.throwT > 0) { this.camera.getWorldDirection(_d); this.player.aimYaw = Math.atan2(_d.x, _d.z); } else this.player.aimYaw = null;
      if (h.kind === "part") {
        if (this.throwT > 0) { this.throwT += dt; if (this.throwT >= 0.2) this.throwPart(); return true; }
        if (input.hit("Mouse0") || input.hit("KeyE")) { this.throwT = 1e-4; if (this.sfx.swing) this.sfx.swing("bat", 0); }
        return true;
      }
      // a body: E sets them down (slowly), nothing else
      if (h.lower) { h.lower += dt; if (h.lower >= 0.55) this.release(false); return true; }
      if (input.hit("KeyE")) h.lower = 1e-4;
      input.keys.delete("Mouse0");
      return true;
    }
    // what's in reach
    const t = this.find();
    this.offer = t; this.showPrompt(t);
    if (t && input.hit("KeyE")) { this.pick(t); return true; }
    return false;
  }

  find() {
    const P = this.player.pos; let best = null, bd = Infinity;
    if (this.gore.parts) for (const q of this.gore.parts) {
      if (q.held) continue;
      const mx = (q.a.x + q.b.x) / 2, mz = (q.a.z + q.b.z) / 2, d = Math.hypot(mx - P.x, mz - P.z);
      if (d < REACH_PART && Math.abs(q.a.y - P.y) < 1.6 && d < bd) { bd = d; best = { kind: "part", P: q, at: _v.set(mx, (q.a.y + q.b.y) / 2, mz).clone() }; }
    }
    if (this.peds) for (const pd of this.peds.peds) {
      if (!pd.dead || !pd.rag || pd.inCar || pd.carried || !pd.h.group.visible) continue;
      // the closest point of the body: hips, chest or knees
      let d = Infinity, at = null;
      for (const i of [RAG.hips, RAG.chest, RAG.knL, RAG.knR]) { const p = pd.rag.p[i], k = Math.hypot(p.x - P.x, p.z - P.z); if (k < d) { d = k; at = p; } }
      if (d < REACH_BODY && Math.abs(pd.rag.p[0].y - P.y) < 1.4 && d + 0.25 < bd) { bd = d + 0.25; best = { kind: "body", pd, at: at.clone() }; }
    }
    return best;
  }

  pick(t) {
    if (t.kind === "part") {
      t.P.held = true; this.held = { kind: "part", P: t.P }; this.throwT = 0;
      this.flying = this.flying.filter((f) => f.P !== t.P);
      if (this.on) this.on("carry:part");
    } else {
      const pd = t.pd; pd.carried = true; pd.rag.beh = null; pd.rag.sleep = 0;
      this.held = { kind: "body", pd, t: 0, lower: 0 }; this.player.burden = 1;
      if (this.on) this.on("carry:body");
    }
    if (this.sfx.punch) this.sfx.punch("fist", 0);
  }

  // let go (a part just drops; a body slumps off)
  drop() {
    const h = this.held; if (!h) return;
    if (h.kind === "part") { this.gore.throwPiece(h.P, _v.copy(this.player.vel).multiplyScalar(0.5), 1); this.held = null; this.throwT = 0; }
    else this.release(true);
  }
  release(slump) {
    const h = this.held; this.held = null; this.player.burden = 0; if (!h || h.kind !== "body") return;
    const pd = h.pd; pd.carried = false;
    if (pd.rag) { pd.rag.sleep = 0; if (slump) for (let i = 0; i < pd.rag.o.length; i++) pd.rag.o[i].copy(pd.rag.p[i]).addScaledVector(this.player.vel, -H); }
  }

  throwPart() {
    const h = this.held; this.held = null; this.throwT = 0; this.player.aimYaw = null; if (!h) return;
    this.camera.getWorldDirection(_d);
    const head = h.P.head, sp = head ? 13 : 12;
    const v = _d.clone().multiplyScalar(sp).add(new THREE.Vector3(0, 2.6, 0)).addScaledVector(this.player.vel, 0.6);
    this.gore.throwPiece(h.P, v, head ? 2 : 5);
    this.flying.push({ P: h.P, t: 0, hit: new Set() });
    if (this.sfx.swing) this.sfx.swing("fist", 0);
    if (this.on) this.on("throw");
  }

  // a thrown part that's still moving fast: anyone it passes through takes the hit
  tickFlying(dt) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i], P = f.P; f.t += dt;
      if (f.t > 2.5 || P.held || !(this.gore.parts || []).includes(P)) { this.flying.splice(i, 1); continue; }
      const vx = (P.a.x - P.oa.x) * 60, vy = (P.a.y - P.oa.y) * 60, vz = (P.a.z - P.oa.z) * 60, sp = Math.hypot(vx, vy, vz);
      if (sp < 4.5 || !this.peds) continue;
      for (const pd of this.peds.peds) {
        if (pd.dead || pd.inCar || pd.carried || f.hit.has(pd) || !pd.h.group.visible) continue;
        const g = pd.rag ? pd.rag.p[0] : pd.h.group.position;
        let near = false;
        for (const q of [P.a, P.b]) if (Math.hypot(q.x - g.x, q.z - g.z) < 0.5 && q.y > g.y - 0.1 && q.y < g.y + 1.9) near = true;
        if (!near) continue;
        f.hit.add(pd);
        const dir = new THREE.Vector3(vx, 0, vz).normalize();
        const r = this.peds.damage(pd, { point: P.a.clone(), dir, damage: 6, from: this.player.pos.clone(), byPlayer: true, melee: true, blunt: 0.5, knock: sp > 9, force: Math.min(6, sp * 0.4) });
        if (this.sfx.punch) this.sfx.punch("fist", 0);
        if (this.peds.alarm) this.peds.alarm(g.x, g.z, 18, true, "fight");
        if (this.arsenal && this.arsenal.hud && this.arsenal.hud.hitmark && r !== "body") this.arsenal.hud.hitmark(r === "dead", false, r === "incap");
        // it bounces off them
        P.oa.lerp(P.a, 0.75); P.ob.lerp(P.b, 0.75);
      }
    }
  }

  // after the clips: arms, and the thing being held
  pose(dt) {
    const h = this.held, B = this.B; if (!h || !B) return;
    const pl = this.player, yaw = pl.yaw, f = _f.set(Math.sin(yaw), 0, Math.cos(yaw)), r = _r.set(-f.z, 0, f.x), up = _u;
    const chest = wpos(B.chest, _c);
    if (h.kind === "part") {
      // right hand: out to the side and a little forward, or cocked back over the shoulder for a throw
      const k = this.throwT > 0 ? Math.min(1, this.throwT / 0.2) : 0;
      const hand = _t.copy(chest).addScaledVector(r, 0.24 - 0.05 * k).addScaledVector(f, 0.18 - 0.55 * k).addScaledVector(up, -0.32 + 0.72 * k);
      ik(B.armR, hand, _p.set(0, -1, 0).addScaledVector(r, 0.8).addScaledVector(f, -0.3));
      const grip = wpos(B.armR[2], _a);
      const P = h.P, L = P.L;
      // a head hangs by the hair; a limb from the hand, the cut end down
      if (P.head) this.gore.placePiece(P, _b.copy(grip).addScaledVector(up, -L * 0.9).addScaledVector(f, 0.03), grip.addScaledVector(up, 0.02));
      else { const dn = _d.copy(up).multiplyScalar(-0.92).addScaledVector(f, 0.3 + k * -0.8).addScaledVector(up, k * 1.6).normalize(); this.gore.placePiece(P, grip, _b.copy(grip).addScaledVector(dn, L)); }
      return;
    }
    // a body over the shoulder
    const pd = h.pd, R = pd.rag; if (!R) return;
    h.t += dt;
    const base = pl.pos;
    const sway = Math.sin(h.t * 5.5) * Math.min(1, pl.speed / 2) * 0.04, bob = Math.abs(Math.sin(h.t * 5.5)) * Math.min(1, pl.speed / 2) * 0.03;
    const k = h.lower ? Math.min(1, h.lower / 0.55) : 0, e = k * k * (3 - 2 * k);
    for (const [name, i] of Object.entries(RAG)) {
      if (R.gone[i]) continue;
      const s = SHOULDER[name], l = LAID[name];
      const ax = base.x + r.x * s[0] + f.x * s[2] + r.x * sway, ay = base.y + s[1] - bob, az = base.z + r.z * s[0] + f.z * s[2] + r.z * sway;
      const lx = base.x + r.x * l[0] + f.x * l[2], lz = base.z + r.z * l[0] + f.z * l[2], ly = this.world.heightAt(lx, lz) + l[1];
      const p = R.p[i];
      p.set(ax + (lx - ax) * e, ay + (ly - ay) * e, az + (lz - az) * e);
      R.o[i].copy(p).addScaledVector(pl.vel, -H * (1 - k));
    }
    for (const [g, pv] of R.pin) { R.p[g].copy(R.p[pv]); R.o[g].copy(R.o[pv]); }
    R.pose(!!pd.headless);
    // arms: the right wrapped over the backs of their legs, the left steadying their thighs (bending down to set them down)
    const kn = _t.copy(base).addScaledVector(r, 0.17).addScaledVector(f, 0.2).setY(base.y + 1.38 - 1.0 * e);
    ik(B.armR, kn, _p.set(0, -1, 0).addScaledVector(r, 0.9));
    const th = _a.copy(base).addScaledVector(r, 0.02).addScaledVector(f, 0.24).setY(base.y + 1.2 - 0.9 * e);
    ik(B.armL, th, _p.set(0, -1, 0).addScaledVector(r, -0.9));
  }

  showPrompt(t) {
    const el = this.prompt; if (!el) return;
    if (!t) { if (this.pOn) { el.classList.remove("on"); this.pOn = false; } return; }
    _p.set(t.at.x, t.at.y + 0.45, t.at.z).project(this.camera);
    if (_p.z > 1) { el.classList.remove("on"); this.pOn = false; return; }
    el.style.transform = `translate(${((_p.x + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - _p.y) / 2 * innerHeight).toFixed(0)}px)`;
    const txt = t.kind === "body" ? "Pick up" : t.P.head ? "Pick up head" : "Pick up";
    if (this.label.textContent !== txt) this.label.textContent = txt;
    if (!this.pOn) { el.classList.add("on"); this.pOn = true; if (this.on) this.on("near-" + t.kind); }
  }
}
