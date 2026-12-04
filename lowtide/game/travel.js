/* Fast travel. Pick a spot on the pause map; you can land on a street, a
   pavement, the beach, the pier or open ground, never inside a building or in
   the sea (a pick on a roof or a wall snaps to the nearest street). Then the
   switch: the camera leaves you in three whip cuts (each one still at both ends,
   turning a third of the way to face the trip, so it's lined up before the top),
   up and up until the island is a map under you, drained of colour, glides across the sky to the spot, and
   drops back down in three cuts to land behind you. Every cut is the switch:
   a sucked-in riser, then a lens that snaps (pincushion, overshooting into a
   barrel bulge on a spring), a zoom-and-streak smear along the cut, radial
   chroma split, an exposure bloom, a frame tear, a camera roll kick and a boom.
   Up top the island goes tilt-shift and steel-graded. One trip, then it recharges. */
import * as THREE from "three";
import { inPoly } from "./city/roads.js?v=dev";
import { CityLights } from "./citylights.js?v=dev";
import { lanePoint, beachY, promenade, SEA, PIER, DISTRICT_NAMES, inMarina, bridgeDeckY } from "./world.js?v=dev";

export const COOLDOWN = 30;   // seconds between trips
const V = THREE.Vector3;
// a whip: still at both ends, peaks fast at 20% then a long settle (Beta(2,5) CDF), so cuts punch without a velocity snap
const whip = (t) => (t >= 1 ? 1 : 1 - Math.pow(1 - t, 5) * (1 + 5 * t));
const smoother = (t) => t * t * t * (t * (6 * t - 15) + 10);   // C2 in-out for the glide
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const decay = (k, dt) => 1 - Math.exp(-k * dt);   // frame-rate independent approach
const SPRING_H = 1 / 120;
// the camera is a boom: a focus point, an orbit yaw/pitch and a distance. Every shot blends in that
// space (distance in log space so each climb reads at the same pace), so there's no lookAt flip and no swing
const boom = (f, yaw, pitch, dist) => ({ f, yaw, pitch, dist });
function fromCam(pos, dir, focus) {
  const t = Math.max(2, Math.min(30, new V().subVectors(focus, pos).dot(dir)));
  return boom(pos.clone().addScaledVector(dir, t), Math.atan2(-dir.x, -dir.z), Math.asin(Math.max(-1, Math.min(1, -dir.y))), t);
}

export class Travel {
  constructor(o) {
    Object.assign(this, o);   // world, player, rig, camera, blit, sfx, hud, vehicles, life, setFog, onArrive
    this.active = false; this.ready = 0; this.segs = []; this.t = 0; this.alt = 0; this.clock = 0;
    this.lights = this.scene ? new CityLights(this.scene, this.world) : null;
    this.fx = { flash: 0, ab: 0, desat: 0, vig: 0, fov: 0, lens: 0, lensV: 0, zoom: 0, streak: 0, tilt: 0, grade: 0, expo: 0, tear: 0, roll: 0, rollV: 0, shake: 0 };
  }
  get cooldown() { return Math.max(0, this.ready - performance.now() / 1000); }
  // why you can't go right now (null: you can)
  blocked() {
    if (this.active) return "Already on the way";
    if (this.life && (this.life.dead || this.life.knock > 0)) return "Not while you're down";
    if (this.vehicles && this.vehicles.driving) return "Get out of the car first";
    if (this.interiors && (this.interiors.inside || this.interiors.fadeT > 0)) return "Step outside first";
    if (this.police && this.police.wanted) return "Not while the police are after you";
    const c = this.cooldown; if (c > 0) return "Fast travel recharging " + Math.floor(c / 60) + ":" + String(Math.ceil(c % 60) % 60).padStart(2, "0");
    return null;
  }
  // is there room to stand here (not in a wall, a car or a post)?
  free(x, z) {
    const W = this.world, y = W.heightAt(x, z);
    for (const [ox, oz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
      const q = { x: x + ox, z: z + oz }; W.grid.resolve(q, 0.45, y + 0.2, 1.6);
      if (Math.abs(q.x - x - ox) + Math.abs(q.z - z - oz) > 0.02) return false;
    }
    return true;
  }
  ground(x, z) {
    const W = this.world;
    if (bridgeDeckY(x, z) !== null && x < 652) return "Mainland Viaduct";
    if (x > PIER.x0 && x < PIER.x1 && z > PIER.z0 && z < PIER.z1) return "The pier";
    if (inMarina(x, z)) return null;
    if (z > promenade(x)) return beachY(x, z) > SEA + 0.25 ? "The beach" : null;
    if (!inPoly(x, z, W.outline)) return null;
    return W.mask.get(x, z) ? "Street" : "Open ground";
  }
  // where a pick at (x, z) would land you
  check(x, z) {
    const P = this.player.pos, name = (gx, gz) => DISTRICT_NAMES[this.world.districtAt(gx, gz)] || "Vela Keys";
    const out = (gx, gz, kind, snapped) => ({ ok: true, x: gx, z: gz, kind, snapped, name: name(gx, gz), dist: Math.hypot(gx - P.x, gz - P.z) });
    const kind = this.ground(x, z);
    if (kind && this.free(x, z)) return out(x, z, kind, false);
    // a roof, a wall, a car park wall, the water's edge: the nearest pavement that's clear
    let best = null, bd = 45;
    for (const l of this.world.lanes) for (let s = 0; s <= l.L; s += 2) {
      const p = lanePoint(l, s), d = Math.hypot(p.x - x, p.z - z);
      if (d < bd && this.free(p.x, p.z)) { bd = d; best = p; }
    }
    if (best) return out(best.x, best.z, "Street", true);
    const sea = !kind && !inPoly(x, z, this.world.outline);
    return { ok: false, x, z, reason: sea ? "That's the sea. Pick somewhere on land." : "Nowhere to land there. Pick a street or open ground." };
  }
  start(spot, done, force = false) {
    if ((!force && this.blocked()) || !spot || !spot.ok) return false;
    const cam = this.camera, P = this.player, s = { x: P.pos.x, z: P.pos.z }, d = { x: spot.x, z: spot.z };
    const dir = new V(); cam.getWorldDirection(dir);
    const heading = Math.atan2(d.x - s.x, d.z - s.z), back = heading + Math.PI;
    const y0 = P.pos.y, yd = this.world.heightAt(d.x, d.z), far = Math.hypot(d.x - s.x, d.z - s.z);
    const k0 = fromCam(cam.position, dir, new V(s.x, y0 + 1.2, s.z));
    // swing round to face the trip a third at a time, one share per cut, so it's lined up for the glide before the top
    const yTop = k0.yaw + wrap(back - k0.yaw), sw = (f) => k0.yaw + (yTop - k0.yaw) * f;
    const u1 = boom(new V(s.x, y0 + 1, s.z), sw(0.3), 0.72, 24), u2 = boom(new V(s.x, y0, s.z), sw(0.7), 1.12, 100);
    const u3 = boom(new V(s.x, y0, s.z), yTop, 1.3, 330), g1 = boom(new V(d.x, yd, d.z), yTop, 1.3, 330);
    const seg = (from, to, dur, ease, cue) => this.segs.push({ from, to, dur, ease, cue });
    this.segs = []; this.t = 0; this.i = -1; this.done = done; this.spot = spot; this.heading = heading;
    seg(k0, k0, 0.2, null, "hold");   // the breath in before the first cut
    seg(k0, u1, 0.5, whip, "up0"); seg(u1, u1, 0.22, null, "hold");
    seg(u1, u2, 0.5, whip, "up1"); seg(u2, u2, 0.22, null, "hold");
    seg(u2, u3, 0.6, whip, "up2"); seg(u3, u3, 0.25, null, "sky");
    seg(u3, g1, Math.min(3.2, Math.max(1.6, far / 200)), smoother, "glide");
    seg(g1, g1, 0.3, null, "arrive");   // the player moves here, out of sight below
    seg(g1, "d2", 0.5, whip, "down0"); seg("d2", "d2", 0.22, null, "hold");
    seg("d2", "d1", 0.5, whip, "down1"); seg("d1", "d1", 0.22, null, "hold");
    seg("d1", "end", 0.6, whip, "land");
    this.active = true; this.from = k0;
    if (this.blit) this.blit.mat.uniforms.uTravel.value = 1;
    if (this.sfx && this.sfx.duckAll) this.sfx.duckAll(8);
    if (this.hud && this.hud.root) this.hud.root.classList.add("travel");
    return true;
  }
  // drop the player at the spot and work out the shots down to them
  arrive() {
    const P = this.player, sp = this.spot;
    P.pos.set(sp.x, this.world.heightAt(sp.x, sp.z), sp.z);
    if (this.world.grid) this.world.grid.resolve(P.pos, 0.45);
    P.pos.y = this.world.heightAt(P.pos.x, P.pos.z); P.vel.set(0, 0, 0); P.yaw = this.heading;
    if (P.model) { P.model.position.copy(P.pos); P.model.rotation.y = P.yaw; }
    // where the follow camera will sit behind them
    this.rig.yaw = this.heading + Math.PI; this.rig.pitch = 0.18; this.rig.cur = null;
    const save = this.camera.position.clone(), q = this.camera.quaternion.clone(), fov = this.camera.fov;
    this.rig.update(1 / 60, { take: () => [0, 0] }, P);
    const dir = new V(); this.camera.getWorldDirection(dir);
    const y0 = P.pos.y, end = fromCam(this.camera.position, dir, new V(P.pos.x, y0 + 1.2, P.pos.z));
    this.camera.position.copy(save); this.camera.quaternion.copy(q); this.camera.fov = fov; this.camera.updateProjectionMatrix();
    const g = this.segs.find((x) => x.cue === "glide").to, c = new V(P.pos.x, y0, P.pos.z);
    end.yaw = g.yaw + wrap(end.yaw - g.yaw);   // unwrap so the drop turns the short way
    const sw = (f) => g.yaw + (end.yaw - g.yaw) * f;
    this.keys = { d2: boom(c.clone(), sw(0.3), 1.12, 100), d1: boom(c.clone().setY(y0 + 1), sw(0.7), 0.72, 24), end };
    if (this.life) this.life.iframes = Math.max(this.life.iframes, 3);
  }
  cue(name, sg) {
    const S = this.sfx || {}, F = this.fx, sd = up => (up ? 1 : -1);
    const hop = (k, up) => {
      F.flash = 0.35; F.ab = 1; F.fovK = 1; F.expo = 1; F.tear = 1; F.zoom = 1; F.streak = sd(up);
      F.lensV += (up ? 0.75 : -0.6) * 22;   // kick the lens spring, don't teleport it F.rollV += (k % 2 ? -1 : 1) * 0.9; F.shake = 1; F.pre = 0;
      if (S.switchHop) S.switchHop(up, k);
    };
    const nx = this.segs[this.i + 1];
    if (name === "hold" || name === "arrive") {
      // anticipation: the lens draws in, the sound sucks back, then the cut lands
      F.pre = sg.dur;
      if (nx && nx.cue && S.switchRise) S.switchRise(sg.dur, /^up/.test(nx.cue));
      if (name === "hold") return;
    }
    if (name === "up0") hop(0, true);
    else if (name === "up1") hop(1, true);
    else if (name === "up2") hop(2, true);
    else if (name === "sky") { F.pre = 0; this.bed = S.skyBed ? S.skyBed() : null; }
    else if (name === "glide") { F.zoom = 0.5; if (S.glideWhoosh) S.glideWhoosh(sg.dur); }
    else if (name === "arrive") this.arrive();
    else if (name === "down0") { hop(2, false); if (this.bed) { this.bed.stop(); this.bed = null; } }
    else if (name === "down1") hop(1, false);
    else if (name === "land") { hop(0, false); if (S.switchLand) S.switchLand(); }
  }
  pose(k) { return typeof k === "string" ? this.keys[k] : k; }
  update(dt) {
    if (!this.active) return false;
    const cam = this.camera, F = this.fx;
    this.t += dt;
    while (this.i < 0 || (this.i < this.segs.length && this.t >= this.segs[this.i].dur)) {
      if (this.i >= 0) this.t -= this.segs[this.i].dur;
      this.i++;
      if (this.i >= this.segs.length) return this.finish();
      const sg = this.segs[this.i]; if (sg.cue) this.cue(sg.cue, sg);
    }
    const sg = this.segs[this.i], a = this.pose(sg.from), b = this.pose(sg.to), k = sg.ease ? sg.ease(Math.min(1, this.t / sg.dur)) : 1;
    const f = a.f.clone().lerp(b.f, k);
    let yaw = a.yaw + (b.yaw - a.yaw) * k, pitch = a.pitch + (b.pitch - a.pitch) * k, dist = Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * k);
    if (sg.cue === "glide") { const arc = Math.sin(Math.PI * k); dist *= 1 + 0.14 * arc; pitch -= 0.12 * arc; }   // lift and lean toward the horizon mid-glide
    // a slow, continuous hang-glider drift that grows with height (same clock all trip, so it never resets at a cut)
    const hang = Math.max(0, Math.min(1, (dist - 20) / 160));
    yaw += 0.03 * hang * Math.sin(this.clock * 0.42); pitch += 0.012 * hang * Math.sin(this.clock * 0.61 + 1.3);
    const cp = Math.cos(pitch), pos = new V(f.x + Math.sin(yaw) * cp * dist, f.y + Math.sin(pitch) * dist, f.z + Math.cos(yaw) * cp * dist), look = f;
    // springs on a fixed substep so the lens and roll feel the same at 30 and 60 fps
    const rest = !sg.ease && F.pre ? -0.28 * Math.pow(Math.min(1, this.t / sg.dur), 2) : 0;   // drawing in before the cut
    this._acc = Math.min(0.1, (this._acc || 0) + dt);
    while (this._acc >= SPRING_H) {
      this._acc -= SPRING_H;
      F.lensV += (-260 * (F.lens - rest) - 15 * F.lensV) * SPRING_H; F.lens += F.lensV * SPRING_H;
      F.rollV += (-120 * F.roll - 11 * F.rollV) * SPRING_H; F.roll += F.rollV * SPRING_H;
    }
    const prevPos = this._prevPos ? this._prevPos.clone() : pos.clone();
    this._prevPos = pos.clone();
    cam.position.copy(pos); cam.lookAt(look); if (Math.abs(F.roll) > 1e-4) cam.rotateZ(F.roll * 0.5);
    // the cut's jolt is angular and low-frequency (no aliasing at 30 fps), not a positional rattle that grows with height
    if (F.shake > 0.01) { const sh = F.shake * F.shake * 0.007, c = this.clock; cam.rotateX(sh * Math.sin(c * 31)); cam.rotateY(sh * Math.sin(c * 23 + 1.7)); }
    // altitude: colour drains, the frame closes in, the haze thins so the island reads
    const alt = Math.max(0, Math.min(1, (pos.y - 10) / 120)); this.alt = alt; this.clock += dt;
    // true screen-space motion blur: camera velocity divided by distance to the look target
    if (dt > 1e-4) {
      const vx = (pos.x - prevPos.x) / dt, vy = (pos.y - prevPos.y) / dt, vz = (pos.z - prevPos.z) / dt;
      cam.updateMatrixWorld();
      const m = cam.matrixWorld.elements;
      const dist = Math.max(18, pos.distanceTo(look));
      const sx = (vx * m[0] + vy * m[1] + vz * m[2]) / dist;
      const sy = (vx * m[4] + vy * m[5] + vz * m[6]) / dist;
      const sz = (vx * m[8] + vy * m[9] + vz * m[10]) / dist;
      const tx = Math.max(-0.032, Math.min(0.032, -sx * 0.032));
      const ty = Math.max(-0.032, Math.min(0.032, -sy * 0.032));
      const sm = decay(18, dt);
      F.bx = (F.bx || 0) + (tx - (F.bx || 0)) * sm;
      F.by = (F.by || 0) + (ty - (F.by || 0)) * sm;
      // radial zoom blur only when actually moving along the view axis (climbing/diving)
      const zVel = Math.min(0.4, Math.abs(sz) * 0.16);
      if (zVel > F.zoom) F.zoom = zVel;
    }
    // the city at night, from up here: a light layer and an exposure lift so it reads
    const night = this.sky ? Math.max(0, Math.min(1, (this.sky.nightFactor - 0.12) / 0.5)) : 0;
    if (this.lights) this.lights.set(night * Math.min(1, alt * 1.6), this.clock, this.blit && this.blit.mat.uniforms.res.value.y);
    F.lift = night * alt;
    F.desat += (alt * 0.55 * (1 - 0.7 * night) - F.desat) * decay(6, dt); F.vig += (alt * 0.42 - F.vig) * decay(6, dt);
    F.flash = Math.max(0, F.flash - dt * 4.5); F.ab = Math.max(0, F.ab - dt * 3.2);
    F.fovK = Math.max(0, (F.fovK || 0) - dt * 2.6); F.fov += (F.fovK - F.fov) * decay(22, dt);   // the FOV punch eases in over a few frames
    F.expo = Math.max(0, F.expo - dt * 5.5); F.tear = Math.max(0, F.tear - dt * 9); F.zoom = Math.max(0, F.zoom - dt * 3.4);
    F.streak -= F.streak * decay(5, dt); F.shake = Math.max(0, F.shake - dt * 3);
    F.tilt += (alt * alt - F.tilt) * decay(4, dt); F.grade += (Math.min(1, 0.35 + alt) - F.grade) * decay(8, dt);
    const fov = (this.rig.baseFov || 70) - 14 * F.fov * F.fov;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (this.setFog) this.setFog(alt);
    this.apply();
    return true;
  }
  apply() {
    const u = this.blit && this.blit.mat.uniforms, F = this.fx; if (!u) return;
    u.uFlash.value = F.flash * F.flash; u.uAb.value = F.ab; u.uDesat.value = F.desat; u.uVig.value = F.vig;
    if (u.uBlurVec) u.uBlurVec.value.set(F.bx || 0, F.by || 0);
    if (!u.uTravel) return;
    u.uLens.value = F.lens; u.uZoom.value = F.zoom * F.zoom; u.uStreak.value = F.streak * Math.abs(F.streak);
    u.uLift.value = F.lift || 0; u.uTilt.value = F.tilt; u.uGrade.value = F.grade; u.uExpo.value = F.expo * F.expo; u.uTear.value = F.tear;
  }
  finish() {
    this.active = false; this.ready = performance.now() / 1000 + COOLDOWN; this._prevPos = null; this._acc = 0;
    Object.assign(this.fx, { flash: 0, ab: 0, desat: 0, vig: 0, fov: 0, fovK: 0, lens: 0, lensV: 0, zoom: 0, streak: 0, tilt: 0, grade: 0, expo: 0, tear: 0, roll: 0, rollV: 0, shake: 0, pre: 0, bx: 0, by: 0 }); this.apply();
    if (this.blit) this.blit.mat.uniforms.uTravel.value = 0;
    this.alt = 0; this.fx.lift = 0; if (this.lights) { this.lights.on = 0; this.lights.set(0, 0); }
    if (this.setFog) this.setFog(0);
    if (this.bed) { this.bed.stop(); this.bed = null; }
    this.rig.cur = null; this.rig.fov = this.rig.baseFov || 70;
    if (this.hud && this.hud.root) this.hud.root.classList.remove("travel");
    if (this.onArrive) this.onArrive(this.spot);
    const cb = this.done; this.done = null; if (cb) cb();
    return false;
  }
}
