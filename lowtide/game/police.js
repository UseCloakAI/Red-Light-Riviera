/* The Vela Keys PD and the wanted level.

   0★ Ambient Patrols: 1-2 cruisers patrol Vela Keys calmly (lights off, obeying signals)
      and respond organically if they witness a crime or are rammed.
   1★ Patrol & Arrest: verbal warnings, non-lethal baton chase/tackle, and [X] Surrender
      (escalates to lethal force if you pull a firearm or assault an officer).
   2★ Active Pursuit: Lead Pursuer (PIT) + Flanker (A* cut-off), lethal pistol firefights
      with wall/car cover, burst fire + reload windows, and partner flanking.
   3★ Roadblocks & Air Support: angled dual-cruiser roadblocks with cones, flares & spike
      strips, shotgun officers, and helicopter with volumetric spotlight sweep.
   4★ Tactical / SWAT: armored MKPD Tactical vans with 160-HP helmeted SWAT officers
      firing burst carbines/shotguns, plus helicopter gunner and rockets.
   5★ Code 5 Lockdown: full SWAT + roadblocks + citywide siren + PA & strike drones.

   Stealth & Evasion: directional vision cones shown on the radar, honest Last Known
   Position (LKP) search (no omniscient tracking), and hot-car / outfit recognition so
   ducking into alleys or swapping into a clean car lets you slip past cones.

   The department's brain (dispatch.js): one shared case built only from real sightings. A cop who spots
   you is "suspicious" first (a ? over them), then radios it in after a beat: drop them before the call
   lands and the sighting never happens. Lost, they cut the roads round your last known position into
   cells and clear them unit by unit (grey on the radar); from 2 stars a perimeter parks on the ring.
   Gunfire is heard, not seen: it moves the search, and at 0 stars a patrol drives over to look.
   6★ (hidden) is the drone tier's escalation (drones.js): the command drone keeps the case warm. */
import * as THREE from "three";
import { findBones, ik, turnWorld, wpos } from "./rig.js?v=dev";
import { lanePoint, STATION_POS } from "./world.js?v=dev";
import { shotgunModel } from "./weapons.js?v=dev";
import { createSpotlight, updateSpotlight, setSpotlightVisible } from "./spotlight.js?v=dev";
import { describeCar } from "./carmodels.js?v=dev";
import { difficulty, radioDelay, line as radioLine, SearchGrid } from "./dispatch.js?v=dev";
import * as Witness from "./witness.js?v=dev";

export const STATION = Object.assign(STATION_POS, { name: "Vela Keys PD" });
const CARS = [0, 1, 2, 3, 4, 5, 4], COPS_PER_CAR = 2, HELI_HP = 260, MAX_LEVEL = 6;
const SAY = {
  stop: ["Police! Stop right there!", "Freeze!", "Stay where you are!"],
  armed: ["Drop the weapon!", "Suspect is armed!", "Put it down, now!"],
  shoot: ["Shots fired, shots fired!", "Take cover!", "Open fire!"],
  arrest: ["Hands where I can see them!", "Get on the ground!", "You're under arrest.", "Stop resisting!"],
  tase: ["Taser! Taser! Taser!", "Don't move or I'll tase you!", "Deploying taser!"],
  baton: ["Stop resisting!", "Stay down!", "Get on the ground!"],
  chase: ["We've got a runner!", "Don't make this harder!", "Stop running!"],
  lost: ["We lost them.", "Suspect's gone. Stand down."],
  search: ["Visual lost! Switching to grid search.", "Lost eyes on the suspect, sweeping the block."],
  heli: ["Air unit is down!", "We lost the chopper!"],
  cover: ["Get behind cover!", "Cover me!", "I'm pinned!", "Flank them!"],
  reload: ["Reloading! Cover me!", "Changing mags!"],
  down: ["Officer down! Requesting backup!", "Partner's hit! Need backup now!"],
  swat: ["Tactical unit on scene!", "SWAT deployed, move in!"],
  roadblock: ["Roadblock established ahead!", "Spikes and barricade set!"],
  respot: ["Visual re-acquired!", "Got eyes on the suspect!"],
  swap: ["Suspect switched vehicles — now in {car}!", "Alert: suspect is now driving {car}!"],
  radio: ["Dispatch, suspect is {dir} on {street}.", "All units, suspect last seen {dir} on {street}.", "Suspect in {car}, heading {dir} on {street}."]
};
// what a witness who doesn't call says about it
const LOOK = ["{Holy shit, did you see that?|Whoa, did you see that?}", "Nope. Not getting involved.", "I didn't see nothing. I'm going home.", "Somebody should call somebody.",
  "{Man, fuck this street.|Man, this street.}", "Is that... is that real?", "Oh, that's going on my story.", "{Hell no. Not my business.|Nope. Not my business.}", "Every single night out here.", "Keep walking, keep walking."];
const DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const pick = (L) => L[(Math.random() * L.length) | 0];
const _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _spOrigin = new THREE.Vector3(), _spTarget = new THREE.Vector3();

/* ---------------- weapons & models ---------------- */
function copGun() {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x141416 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.17).translate(0, 0.02, 0.06), m), new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.04).translate(0, -0.03, 0), m));
  return g;
}
function copTaser() {
  const g = new THREE.Group(), yel = new THREE.MeshLambertMaterial({ color: 0xf0c21a }), blk = new THREE.MeshLambertMaterial({ color: 0x181a1e });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.052, 0.15).translate(0, 0.024, 0.055), yel));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.042).translate(0, -0.03, 0), blk));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.03).translate(0, 0.024, 0.14), blk));
  return g;
}
function copBaton() {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x18181c }), grip = new THREE.MeshLambertMaterial({ color: 0x2a2c32 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.56, 6).rotateX(Math.PI / 2).translate(0, 0, 0.24), m));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0, 0.02), grip));
  return g;
}
let _taseAC = null;
function taseSound() {
  try {
    const S = window.LT_SET;
    const vol = S ? ((S.get("master") ?? 100) / 100) * ((S.get("sfx") ?? 100) / 100) : 1;
    if (vol <= 0.01) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!_taseAC) _taseAC = new AC();
    if (_taseAC.state === "suspended") _taseAC.resume();
    const ac = _taseAC, t = ac.currentTime;
    const o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.setValueAtTime(145, t);
    lfo.type = "square"; lfo.frequency.setValueAtTime(42, t);
    lg.gain.value = 0.09 * vol;
    f.type = "bandpass"; f.frequency.setValueAtTime(1850, t); f.Q.value = 1.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14 * vol, t + 0.02);
    g.gain.setValueAtTime(0.12 * vol, t + 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    lfo.connect(lg); lg.connect(g.gain);
    o.connect(f); f.connect(g); g.connect(ac.destination);
    o.start(t); lfo.start(t); o.stop(t + 0.54); lfo.stop(t + 0.54);
  } catch (e) { /* audio blocked */ }
}
function swatCarbine() {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x15171c }), grip = new THREE.MeshLambertMaterial({ color: 0x262930 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.58).translate(0, 0.02, 0.2), m));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6).rotateX(Math.PI / 2).translate(0, 0.025, 0.58), m));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 0.06).translate(0, -0.07, 0.18), grip));
  return g;
}
function heliModel() {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x1b1f2a }), white = new THREE.MeshLambertMaterial({ color: 0xe8e6e0 }), glass = new THREE.MeshLambertMaterial({ color: 0x223040, emissive: 0x0a1018 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 3.6).translate(0, 0, 0.2), white));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.2).translate(0, 0.1, 2.2), glass));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 4.2).translate(0, 0.35, -3.6), dark));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.6).translate(0, 0.8, -5.6), dark));
  for (const x of [-0.8, 0.8]) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.2).translate(x, -1.1, 0.2), dark));
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.05, 0.3).translate(0, 0.95, 0), dark), rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2;
  const hub = new THREE.Group(); hub.add(rotor, rotor2); hub.position.y = 0.0; g.add(hub); g.userData.rotor = hub;
  const spotlight = createSpotlight({ color: 0xfff4d0, opacity: 0.2, spotOpacity: 0.38, radius: 3.4 });
  g.userData.spotlight = spotlight;
  g.userData.beam = spotlight.beam;
  return g;
}

// directional vision cone check (facing angle `yaw` where forward is (sin(yaw), cos(yaw)))
// the "?" over an officer who thinks it might be you ("!" once they're sure and on the radio)
/* The "?" over whoever has noticed you: a red ring fills round it as they make up their mind, then it snaps to a "!".
   One 96 px canvas, redrawn only when the shown fill moves a step (≈ 40 redraws per sighting), so it costs nothing. */
function susSprite() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 96; const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  s.scale.set(0.85, 0.85, 1); s.visible = false; s.renderOrder = 9;
  const st = s.userData = { f: 0, to: 0, sure: false, drawn: -1, pop: 0, tex };
  st.draw = () => {
    const f = st.f, sure = st.sure, key = sure ? 2 : Math.round(f * 48) / 48;
    if (key === st.drawn) return; st.drawn = key;
    g.clearRect(0, 0, 96, 96);
    g.fillStyle = "rgba(10,12,18,.82)"; g.beginPath(); g.arc(48, 48, 40, 0, Math.PI * 2); g.fill();
    g.lineWidth = 7; g.lineCap = "round";
    g.strokeStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.arc(48, 48, 40, 0, Math.PI * 2); g.stroke();
    const a = sure ? 1 : f;
    if (a > 0.005) {
      g.strokeStyle = sure ? "#ff3b30" : `rgb(255,${Math.round(150 - 110 * a)},${Math.round(60 - 30 * a)})`;
      g.shadowColor = "#ff2a1a"; g.shadowBlur = 6 + 10 * a;
      g.beginPath(); g.arc(48, 48, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a); g.stroke();
      g.shadowBlur = 0;
    }
    const ch = sure ? "!" : "?";
    g.fillStyle = sure ? "#ff4a3a" : `rgb(255,${Math.round(210 - 120 * f)},${Math.round(58 - 20 * f)})`;
    g.font = "900 54px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 48, 52);
    tex.needsUpdate = true;
  };
  // per frame: ease the shown fill toward the real one, pop when it turns to "!", a slow throb after
  st.tick = (dt, t) => {
    if (!s.visible) return;
    st.f += (st.to - st.f) * Math.min(1, dt * 6);
    if (st.pop > 0) st.pop = Math.max(0, st.pop - dt * 3.2);
    st.draw();
    const k = 0.85 * (1 + st.pop * 0.45 + (st.sure ? 0.06 * Math.sin(t * 9) : 0.03 * st.f * Math.sin(t * 6)));
    s.scale.set(k, k, 1);
  };
  return s;
}

export function inVisionCone(ox, oz, yaw, tx, tz, range, cosHalf, prox = 0) {
  const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz);
  if (d <= prox) return true;
  if (d > range || d < 1e-4) return false;
  const dot = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d;
  return dot >= cosHalf;
}

export class Police {
  constructor(o) {
    Object.assign(this, o);   // scene, world, player, peds, traffic, vehicles, life, hud, input, sfx, fx, arsenal, cops, camera, rig, root, outfit(), say(text, pd)
    this.level = 0; this.seen = false; this.last = new THREE.Vector3(); this.lastVel = new THREE.Vector3();
    this.evade = 0; this.kills = 0; this.copKills = 0; this.pending = [];
    this.units = [];          // { car, cops: [pd...], searchPt, swat }
    this.patrols = [];        // ambient 0-star patrol cruisers
    this.cops = o.cops || [];
    this.cops.forEach((pd, k) => { pd.k = k; });
    this.dispatchT = 0; this.patrolT = 3;
    // the chopper's wreck gets thrown about by blasts like a car shell does
    if (this.vehicles && this.vehicles.blastHooks) this.vehicles.blastHooks.push((x, y, z, size) => this.blastWreck(x, y, z, size));
    for (const pd of this.cops) {
      pd.gun = copGun(); pd.gun.visible = false; this.scene.add(pd.gun);
      pd.shotgun = shotgunModel(); pd.shotgun.visible = false; this.scene.add(pd.shotgun);
      pd.carbine = swatCarbine(); pd.carbine.visible = false; this.scene.add(pd.carbine);
      pd.taser = copTaser(); pd.taser.visible = false; this.scene.add(pd.taser);
      pd.baton = copBaton(); pd.baton.visible = false; this.scene.add(pd.baton);
    }
    this.strips = []; this.stripT = 0; this.searchTime = 0; this.recycleT = 0; this.rockets = [];
    this.heli = null; this.t = 0; this.lookT = 0; this.busted = 0; this.lastLine = -9;
    this.spotFill = 0; this.hotCar = null; this.hotOutfit = ""; this.carKnown = true;
    this.onLevel = null;      // (level) for stats
    this.radio = null;        // a sighting on its way to dispatch: { t, who, at }
    this.grid = null; this.perim = []; this.commandUp = false; this.recenterT = 0;
    this.susIcon = susSprite(); this.scene.add(this.susIcon);
  }
  get D() { return difficulty(); }
  // how far they can see: shorter at night and in heavy rain
  lightMul() {
    const sky = this.sky; if (!sky) return 1;
    const dark = Math.max(0, Math.min(1, ((sky.nightFactor || 0) - 0.45) / 0.4)), rain = Math.min(1, sky.rainLevel || 0);
    return 1 - (1 - this.D.lightMul) * Math.max(dark, rain * 0.7);
  }
  get wanted() { return this.level > 0; }

  setLevel(n) {
    n = Math.max(0, Math.min(MAX_LEVEL, n));
    if (n === this.level) return;
    const was = this.level; this.level = n;
    if (this.hud.setWanted) this.hud.setWanted(n);
    if (n > was) {
      this.seen = true; this.spotFill = 1; this.evade = 0; this.searchTime = 0; this.radio = null; this.susIcon.visible = false;
      if (this.grid) this.grid.clearAll();
      this.last.copy(this.player.pos); this.recordPlayerVel();
      this.hotCar = this.vehicles.car || null; this.hotOutfit = this.outfit ? this.outfit() : ""; this.carKnown = true;
      if (this.hud.searching) this.hud.searching(false);
      if (this.sfx.wantedUp) this.sfx.wantedUp(n);
      this.mobilizePatrols();
      for (const pd of this.cops) if (pd.active === "foot" && pd.state === "return") pd.state = "chase";   // heading back to the car: not any more
    }
    if (n === 0) this.standDown();
    if (n < 2) this.clearPerimeter();
    if (this.onLevel) this.onLevel(n);
  }
  recordPlayerVel() {
    const c = this.vehicles && this.vehicles.car;
    if (c) this.lastVel.set(c.vx ?? Math.sin(c.a) * (c.speed || 0), 0, c.vz ?? Math.cos(c.a) * (c.speed || 0));
    else if (this.player && this.player.vel) this.lastVel.set(this.player.vel.x, 0, this.player.vel.z);
    else this.lastVel.set(0, 0, 0);
  }
  // convert nearby ambient patrol cruisers into active pursuit units
  mobilizePatrols() {
    const P = this.player.pos;
    for (let i = this.patrols.length - 1; i >= 0; i--) {
      const c = this.patrols[i];
      if (!c.active || !c.cop || c.taken || c.wreck) { this.patrols.splice(i, 1); continue; }
      if (Math.hypot(c.x - P.x, c.z - P.z) > 190) continue;
      const free = this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap);
      if (free.length < 1) break;
      this.patrols.splice(i, 1);
      c.patrol = false; c.pursue = true; c.siren = true; c.v0 = 1.22; c.role = this.units.length % 2 ? "flank" : "lead";
      const crew = free.slice(0, COPS_PER_CAR);
      for (const pd of crew) { pd.active = "car"; if (this.peds.setSwat) this.peds.setSwat(pd, false); }
      this.units.push({ car: c, cops: crew, searchPt: null, swat: false });
      if (!c.sirenSfx && this.sfx.siren) c.sirenSfx = this.sfx.siren();
    }
  }

  /* a crime at `at` ({x, z}). kind: shots | assault | murder | copassault | copkill | carjack | copcar | explosion */
  crime(kind, at, info) {
    const P = this.player.pos, x = at ? at.x : P.x, z = at ? at.z : P.z;
    const byCop = this.copSees(x, z, 72, true);
    const witness = byCop || this.peds.peds.some((pd, i) => !pd.cop && !pd.dead && !pd.incap && !pd.ko && !pd.noPoliceCall && !pd.stowedIn && (i < this.peds.limit) && pd.h.group.visible && Math.hypot(pd.h.group.position.x - x, pd.h.group.position.z - z) < 45);
    if (kind === "murder") this.kills++;
    if (kind === "copkill") this.copKills++;
    this.crimeN = (this.crimeN || 0) + 1;
    if (!witness && !this.wanted) { if (kind === "shots" || kind === "explosion") this.noise(x, z, kind === "explosion" ? 120 : 60); return; }
    const target = { shots: 1, assault: 1, carjack: 1, copcar: 2, explosion: 2, murder: 2, copassault: 2, copkill: 3 }[kind] || 1;
    let n = Math.max(this.level, target);
    if (this.wanted && (kind === "murder" || kind === "copkill" || kind === "copassault")) {
      if (kind === "copkill" && this.copKills % 2 === 0) n = Math.max(n, this.level + 1);
      if (kind === "murder" && this.kills % 3 === 0) n = Math.max(n, this.level + 1);
    }
    n = Math.min(n, Math.max(5, this.level));   // the sixth star is earned from the drones, never from a crime count
    const go = (lvl = n) => {
      const wasWanted = this.wanted;
      this.setLevel(lvl);
      if (byCop) {
        this.seen = true; this.spotFill = 1; this.last.set(P.x, P.y, P.z); this.recordPlayerVel();
        this.evade = 0; this.searchTime = 0; this.radio = null;
        this.hotCar = this.vehicles.car || null; this.carKnown = true;
        if (this.hud.searching) this.hud.searching(false);
      } else if (wasWanted) {
        // already wanted and nobody saw it: it's called in / heard, so the search moves there (no free sighting)
        if (!this.seen) { this.last.set(x, 0, z); this.lastVel.set(0, 0, 0); this.evade = Math.max(0, this.evade - 3); this.startSearch(true); }
      } else {
        this.seen = false; this.spotFill = 0; this.last.set(x, 0, z); this.lastVel.set(0, 0, 0);
        this.searchTime = 0;
        if (this.hud.searching) this.hud.searching(true);
      }
    };
    if (byCop || this.wanted) { go(); return; }
    const ws = this.peds.witnesses ? this.peds.witnesses(x, z, 45) : [];
    if (!ws.length) return;
    /* Nobody reaches for the phone the moment it happens. Each person who saw it stops and takes it in first
       (a beat, longer the further off they were), then most just stare, mutter, walk on or run; only some call
       it in, and they do it after that beat. The worse it is (and the more of it they've seen today), the
       likelier a call. If nobody calls, small stuff goes unreported; a killing or a blast still gets called in
       later by somebody out of sight. Walking off quickly (or talking a caller down) still works. */
    /* Every line is put together from what they actually saw (witness.js), per person. Someone who's already
       taking in something from a moment ago (the shot, then the body) doesn't start over: what they saw just gets
       worse, and the call they make describes the worst of it. */
    const street = this.streetAt(x, z), now = this.t || 0;
    const ev = Object.assign({ kind, perp: this.perp || "man" }, info || {});
    if (kind === "copkill" || kind === "copassault") ev.victim = "cop";
    if (kind === "murder" || kind === "copkill") ev.dead = true;
    const sev = { shots: 0.42, assault: 0.26, carjack: 0.36, copcar: 0.55, explosion: 0.6, murder: 0.62, copassault: 0.7, copkill: 0.85 }[kind] ?? 0.4;
    const worse = Witness.severity(ev);
    const spree = Math.min(0.25, Math.max(0, this.crimeN - 1) * 0.05);
    const ok = (pd) => !pd.dead && !pd.incap && !pd.ko && !pd.noPoliceCall && !(pd.down > 0) && !pd.inCar;
    let callers = 0, muttered = false, shocked = 0;
    for (const pd of ws.slice(0, 5)) {
      if (pd.calling) continue;
      const w0 = pd.wit;
      if (w0 && now - w0.at < 14) {   // already reacting to this: it just got worse
        if (worse >= w0.worse) { w0.ev = ev; w0.worse = worse; w0.street = street; }
        w0.n = Math.max(w0.n, n); continue;
      }
      const g = pd.h.group.position, d = Math.hypot(g.x - x, g.z - z);
      const shaky = Math.min(1, 0.25 + (1 - (pd.brave ?? 0.5)) * 0.6 + worse * 0.35 + Math.random() * 0.2);
      const W = pd.wit = { ev, worse, street, n, at: now, shaky };
      // a moment for it to land (a startle), then the swear, the gasp, the "no no no", from the first couple of them
      const react = 0.12 + Math.random() * 0.55 + d * 0.012;
      const beat = 1.2 + Math.random() * 2.4 + d * 0.035 + shaky * 1.2;   // staring at it, taking it in
      if (this.peds.stare && !pd.fear) this.peds.stare(pd, x, z, react + beat + Math.random() * 1.2);
      if (shocked < 2 && d < 34 && this.peds.exclaim && Math.random() < 0.55 + worse * 0.4) {
        shocked++;
        this.pending.push({ t: react + shocked * (0.25 + Math.random() * 0.5), go: () => { if (ok(pd)) this.peds.exclaim(pd, Witness.shock(W.ev, W.shaky), W.worse); } });
      }
      const p = (sev + spree) * (d < 15 ? 1 : d < 30 ? 0.8 : 0.6) * (0.7 + pd.brave * 0.6) * (callers ? 0.3 : 1);
      if (Math.random() >= p) {
        if (!muttered && d < 22 && this.peds.mutter && Math.random() < 0.55) { muttered = true; this.pending.push({ t: react + beat * 0.8 + 0.6, go: () => { if (ok(pd)) this.peds.mutter(pd, pick(LOOK)); } }); }
        continue;
      }
      const first = !callers; callers++;
      // then the phone: out of the pocket and dialled (longer with shaking hands), and the call itself
      this.pending.push({ t: react + beat, go: () => {
        if (!ok(pd) || this.level >= W.n) return;
        const dial = 1.4 + Math.random() * 2.2 + W.shaky * 1.6;
        const lines = first || Math.random() < 0.4 ? Witness.call(W.ev, W.street, W.shaky) : [];
        const script = []; let t = dial + 0.4 + Math.random() * 0.8;   // a ring or two
        if (first && Math.random() < 0.45) script.push({ t: dial * (0.3 + Math.random() * 0.4), text: Witness.dialing() });
        for (const l of lines) { script.push({ t, text: l }); t += 0.9 + l.length * 0.062 + Math.random() * 0.7; }
        const secs = Math.max(t, dial + 3.5) + 0.5 + Math.random() * 1.5;
        this.peds.call(pd, script, secs, () => { if (ok(pd) && this.level < W.n) go(W.n); }, dial);
      } });
    }
    if (!callers && (sev >= 0.6 || this.crimeN > 4)) this.pending.push({ t: 9 + Math.random() * 9, go: () => { if (this.level < n) go(); } });
  }

  // directional vision cone + LOS check (for crimes, ambient patrols, pursuit, and stealth evasion)
  copSees(x, z, range = 75, loud = false) {
    const to = _vB.set(x, this.world.heightAt(x, z) + 1.3, z);
    const visMul = (!this.seen && !this.carKnown && !this.armed() && !loud ? 0.58 : 1.0) * (loud ? 1 : this.lightMul());
    const proxFoot = loud ? 22 : 8;
    const proxCar = loud ? 28 : 14;
    // on-foot officers
    for (const pd of this.cops) {
      if (pd.active !== "foot" || pd.dead || pd.incap) continue;
      const g = pd.h.group.position;
      if (!inVisionCone(g.x, g.z, pd.h.group.rotation.y, x, z, Math.min(range, 58) * visMul, 0.5, proxFoot)) continue;
      _vA.set(g.x, g.y + 1.6, g.z);
      if (this.world.grid.hit(_vA, to).t >= 1) return { pd };
    }
    // pursuing / roadblock / ambient patrol vehicles
    const cars = this.units.map((u) => u.car).concat(this.patrols);
    for (const c of cars) {
      if (!c || !c.active || c.wreck || c.deployed || c.taken || c === this.vehicles.car) continue;   // the cruiser you stole isn't watching you
      if (!inVisionCone(c.x, c.z, c.a, x, z, Math.min(range, 75) * visMul, 0.64, proxCar)) continue;
      _vA.set(c.x, (c.y || 0) + 1.4, c.z);
      if (this.world.grid.hit(_vA, to).t >= 1) return { car: c };
    }
    // helicopter: spots via its spotlight pool OR directly beneath when unoccluded
    const h = this.heli;
    if (h && h.visible && !h.crash && !h.leave) {
      const sp = h.userData.spotlight;
      const inLight = sp && !sp.blocked && Math.hypot(sp.hitPos.x - x, sp.hitPos.z - z) < 8.5;
      const under = Math.hypot(h.position.x - x, h.position.z - z) < 36 * visMul;
      if (inLight || under) {
        _vA.set(h.position.x, h.position.y - 1.6, h.position.z);
        if (this.world.grid.hit(_vA, to).t >= 1) return { heli: h };
      }
    }
    // 6★ hunter drones
    if (this.drones) { const d = this.drones.sees(x, z, to); if (d) return { drone: d }; }
    return null;
  }
  // is whoever saw you still able to get on the radio?
  spotterOk(s) {
    if (!s) return false;
    if (s.pd) return !s.pd.dead && !s.pd.incap && !!s.pd.active;
    if (s.car) { const c = s.car; if (!c.active || c.wreck || c.taken) return false; const u = this.units.find((q) => q.car === c); return !u || u.cops.some((pd) => !pd.dead && !pd.incap); }
    if (s.heli) return !s.heli.crash && s.heli.visible;
    if (s.drone) return !s.drone.leave && this.level >= 6;
    return false;
  }
  spotterPos(s, out) {
    if (s.pd) { const g = s.pd.h.group.position; return out.set(g.x, g.y + 2.35, g.z); }
    if (s.car) return out.set(s.car.x, (s.car.y || 0) + 2.6, s.car.z);
    if (s.drone) return out.set(s.drone.m.position.x, s.drone.m.position.y + 0.8, s.drone.m.position.z);
    return out.set(s.heli.position.x, s.heli.position.y - 2.5, s.heli.position.z);
  }

  showSus(spotter, sure) {
    const ic = this.susIcon, u = ic.userData;
    if (!ic.visible) { u.f = 0; u.drawn = -1; u.sure = false; }
    ic.visible = true;
    if (sure && !u.sure) u.pop = 1;
    u.sure = sure; u.to = Math.min(1, this.spotFill);
    this.spotterPos(spotter, ic.position);
  }

  /* ---------- the case: search cells, perimeter, noise ---------- */
  // lost them (or the case moved): cut the area into cells and hand them out
  startSearch(moved = false) {
    if (!this.grid) this.grid = new SearchGrid(this.traffic && this.traffic.lanes);
    const R = 55 + this.level * 22, drift = 4;
    const hx = this.last.x + this.lastVel.x * drift, hz = this.last.z + this.lastVel.z * drift;
    this.grid.build(this.last.x, this.last.z, R, hx, hz);
    this.searchTime = 0;
    for (let i = 0; i < this.units.length; i++) if (!this.units[i].perim) this.units[i].searchPt = this.pickSearchPoint(i);
    if (this.level >= 2) this.setPerimeter(R);
    if (moved) { const cop = this.cops.find((q) => q.active && !q.dead) || this.cops[0]; if (cop) this.line(radioLine("heard"), cop); }
  }
  // units clear the cells they pass through (cars 16 m, officers on foot 10 m, the heli's light 12 m)
  tickCells() {
    const G = this.grid; if (!G || !G.cells.length) return;
    let n = 0;
    for (const u of this.units) { const c = u.car; if (c.active && !c.wreck && (c.pursue || u.perim)) n += G.clearNear(c.x, c.z, 16); }
    for (const pd of this.cops) if (pd.active === "foot" && !pd.dead && !pd.incap) n += G.clearNear(pd.h.group.position.x, pd.h.group.position.z, 10);
    const h = this.heli, sp = h && h.userData.spotlight;
    if (sp && sp.beam && sp.beam.visible) n += G.clearNear(sp.hitPos.x, sp.hitPos.z, 12);
    if (n && Math.random() < 0.25) { const cop = this.cops.find((q) => q.active && !q.dead); if (cop) this.line(radioLine("cell"), cop); }
  }
  // from 2★: units drive out to posts on a ring and park there, watching the roads out
  setPerimeter(R) {
    this.clearPerimeter();
    const tierCap = this.cops.length >= 12 ? 4 : this.cops.length >= 6 ? 3 : 2;
    const n = Math.min(this.D.perim, tierCap, Math.max(0, this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap).length));
    if (!n || !this.grid) return;
    const posts = this.grid.posts(this.last.x, this.last.z, R, n), cam = this.camera;
    const unseen = (q) => { if (!cam) return true; const v = new THREE.Vector3(q.x, 1, q.z).project(cam); return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1; };
    for (const post of posts) {
      const free = this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap); if (!free.length) break;
      const car = this.traffic.spawnCop(post, post, { min: 40, max: 120, ok: unseen }); if (!car) continue;
      car.siren = false;
      const crew = free.slice(0, 1); for (const pd of crew) { pd.active = "car"; if (this.peds.setSwat) this.peds.setSwat(pd, false); }
      const u = { car, cops: crew, searchPt: null, swat: false, perim: true, post };
      this.units.push(u); this.perim.push(u);
    }
    if (this.perim.length) { const cop = this.cops.find((q) => q.active && !q.dead); if (cop) this.line(radioLine("perimeter"), cop); }
  }
  tickPerimeter() {
    for (const u of this.perim) {
      const c = u.car; if (!c.active || c.wreck || u.parked) continue;
      if (c.deployed) continue;
      c.target = u.post;
      if (c.speed >= 0.5) c.stuckT = 0;   // only a real, continuous stop counts as stuck
      if (Math.hypot(c.x - u.post.x, c.z - u.post.z) < 10 || (c.speed < 0.5 && (c.stuckT = (c.stuckT || 0) + 0.2) > 6)) {
        // parked on the post, nose toward the area they're holding
        u.parked = true; c.ai = false; c.pursue = false; c.speed = 0; c.target = null;
        c.a = Math.atan2(this.last.x - c.x, this.last.z - c.z); this.traffic.place(c);
        { c.obb = this.world.grid.obb(c.x, c.z, c.S ? c.S.hw : 0.95, c.S ? c.S.hl : 2.2, -c.a, (c.y || 0) + (c.m ? c.m.cab.roof : 1.5)); c.obb.car = c; }
      }
    }
  }
  clearPerimeter() {
    for (const u of this.perim) {
      const c = u.car;
      if (c.obb) { this.world.grid.remove(c.obb); c.obb = null; }
      if (c.active && c !== this.vehicles.car && !c.taken && !c.wreck) this.recall(u);
      else this.units = this.units.filter((q) => q !== u);
    }
    this.perim = [];
  }
  /* the bank job's three endings (heist.js) */
  // silent alarm: units roll up with no sirens and hold a ring round the bank; no stars until one of them sees you
  // while you're still hot (hot() = carrying the bag, or masked, or just out of the door)
  silentAlarm(at, hot) {
    if (this.level > 0) return;
    this.silent = { x: at.x, z: at.z, t: 150, hot };
    this.last.set(at.x, 0, at.z); this.lastVel.set(0, 0, 0);
    if (!this.grid) this.grid = new SearchGrid(this.traffic && this.traffic.lanes);
    this.grid.build(at.x, at.z, 70, at.x, at.z);
    this.setPerimeter(70);
    this.grid.clearAll();
  }
  tickSilent(dt) {
    const S = this.silent; if (!S) return;
    S.t -= dt;
    if ((this.silentT = (this.silentT || 0) - dt) <= 0) {
      this.silentT = 0.25; this.tickPerimeter();
      if (S.hot && S.hot() && this.copSees(this.player.pos.x, this.player.pos.z, 70, false)) {
        this.silent = null;
        this.setLevel(2);
        const cop = this.cops.find((q) => q.active && !q.dead); if (cop) this.line(pick(SAY.respot), cop);
        return;
      }
    }
    if (S.t <= 0) { this.silent = null; this.clearPerimeter(); }
  }
  // nobody noticed: the robbery is found later and called in; a patrol comes to the bank, nobody looks for you
  coldCase(at) {
    if (this.hud.subtitle) this.hud.subtitle("Police scanner: " + radioLine("cold"), { priority: true });
    this.noise(at.x, at.z, 400);
  }
  // a camera saw your face: officers recognise you faster for the rest of the day
  get faceKnown() { return performance.now() < (this.faceUntil || 0); }
  knowFace(ms = 48 * 60 * 1000) { this.faceUntil = performance.now() + ms; }

  // a noise nobody saw (gunfire, a blast): at 0★ the nearest patrol drives over to look
  noise(x, z, r) {
    if (this.level > 0) return;
    let best = null, bd = Infinity;
    for (const c of this.patrols) { if (!c.active || !c.patrol || c.investigate) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < r * 2.2 && d < bd) { bd = d; best = c; } }
    if (!best) return;
    best.investigate = 22; best.pursue = true; best.target = { x, z };
    if (this.hud.tip) this.hud.tip("A patrol heard that. It's coming to take a look.", 3500);
  }
  tickInvestigate(dt) {
    for (const c of this.patrols) {
      if (!c.investigate) continue;
      c.investigate -= dt;
      if (c.target && Math.hypot(c.x - c.target.x, c.z - c.target.z) < 12) c.investigate = Math.min(c.investigate, 6);   // there: look around a moment
      if (c.investigate <= 0 || this.level > 0) {
        c.investigate = 0;
        if (this.level === 0) { c.pursue = false; c.target = null; if (this.traffic.snapCop) this.traffic.snapCop(c); }
      }
    }
  }

  // honest LKP search point on the road network around last + lastVel (never peeks at live player position)
  pickSearchPoint(unitIdx = 0) {
    // the search cells first: the nearest one nobody has checked
    const u = this.units[unitIdx];
    if (this.grid && this.grid.cells.length) {
      const from = u && u.car ? u.car : this.last, cell = this.grid.assign(unitIdx, from.x, from.z);
      if (cell) return { x: cell.x, z: cell.z, cell };
    }
    const lanes = this.traffic && this.traffic.lanes;
    const spread = Math.min(115, 34 + this.searchTime * 2.4);
    const drift = Math.min(5.5, this.searchTime * 0.45);
    const cx = this.last.x + this.lastVel.x * drift;
    const cz = this.last.z + this.lastVel.z * drift;
    const ang = (unitIdx * 2.1 + Math.random() * 1.4) % 6.28;
    const rad = spread * (0.35 + Math.random() * 0.65);
    const tx = cx + Math.cos(ang) * rad, tz = cz + Math.sin(ang) * rad;
    if (!lanes || !lanes.length) return { x: tx, z: tz };
    let best = null, bd = Infinity;
    for (let k = 0; k < 24; k++) {
      const l = lanes[(Math.random() * lanes.length) | 0];
      const p = l.pts[(Math.random() * l.pts.length) | 0];
      const d = Math.hypot(p.x - tx, p.z - tz);
      if (d < bd) { bd = d; best = { x: p.x, z: p.z }; }
    }
    return best || { x: tx, z: tz };
  }

  // ambient 0-star patrols
  tickPatrols(dt) {
    const P = this.player.pos;
    for (let i = this.patrols.length - 1; i >= 0; i--) {
      const c = this.patrols[i];
      if (!c.active || !c.cop || !c.patrol || c.taken || c.wreck) { this.patrols.splice(i, 1); continue; }
      if (Math.hypot(c.x - P.x, c.z - P.z) > 220) {
        c.active = false; this.traffic.hide(c); this.traffic.uncop(c); this.patrols.splice(i, 1);
      }
    }
    const wantPatrols = this.level === 0 ? (this.cops.length <= 6 ? 1 : 2) : 0;
    if (wantPatrols > this.patrols.length && (this.patrolT -= dt) <= 0) {
      this.patrolT = 4;
      const cam = this.camera;
      const unseen = (q) => { if (!cam) return true; const v = new THREE.Vector3(q.x, 1, q.z).project(cam); return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1; };
      const c = this.traffic.spawnCop(P, null, { min: 65, max: 145, ok: unseen, patrol: true });
      if (c) this.patrols.push(c);
    }
  }

  // send cars (and SWAT vans at 4★+) until there are enough for the stars
  dispatch() {
    const want = CARS[this.level];
    this.units = this.units.filter((u) => u.car.active && u.car.cop);
    let live = this.units.filter((u) => !u.perim && (u.car.pursue || u.cops.some((pd) => pd.active && !pd.dead && !pd.incap))).length;
    const wantSwat = this.level >= 5 ? 2 : this.level >= 4 ? 1 : 0;
    let liveSwat = this.units.filter((u) => u.swat && (u.car.pursue || u.cops.some((pd) => pd.active && !pd.dead && !pd.incap))).length;
    while (live < want) {
      const free = this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap);
      if (free.length < 1) break;
      const sendSwat = liveSwat < wantSwat && free.length >= 2;
      const P = this.player.pos;
      const anchor = this.seen ? P : this.last;
      const mv = this.seen && this.vehicles.car ? { x: Math.sin(this.vehicles.car.a) * this.vehicles.car.speed, z: Math.cos(this.vehicles.car.a) * this.vehicles.car.speed } : { x: this.lastVel.x, z: this.lastVel.z };
      const ahead = { x: anchor.x + mv.x * 2.2, z: anchor.z + mv.z * 2.2 }, cam = this.camera;
      const unseen = (q) => { if (!cam) return true; const v = new THREE.Vector3(q.x, 1, q.z).project(cam); return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1; };
      const role = sendSwat ? "lead" : (live % 2 === 1 ? "flank" : "lead");
      const searchPt = this.seen ? null : this.pickSearchPoint(live);
      const car = this.traffic.spawnCop(ahead, searchPt, { min: 45, max: 115, ok: unseen, swat: sendSwat, role });
      if (!car) break;
      const count = sendSwat ? Math.min(3, free.length) : Math.min(COPS_PER_CAR, free.length);
      const crew = free.slice(0, count);
      for (const pd of crew) { pd.active = "car"; if (this.peds.setSwat) this.peds.setSwat(pd, sendSwat); }
      this.units.push({ car, cops: crew, searchPt, swat: sendSwat });
      live++; if (sendSwat) { liveSwat++; this.line(pick(SAY.swat), crew[0]); }
      if (!car.sirenSfx && this.sfx.siren) car.sirenSfx = this.sfx.siren();
    }
  }

  standDown() {
    for (const u of this.units) {
      const c = u.car; c.pursue = false; c.siren = false; c.target = null;
      if (c.sirenSfx) { c.sirenSfx.stop(); c.sirenSfx = null; }
      for (const pd of u.cops) { if (pd.active === "foot" && !pd.dead && !pd.incap) pd.state = "return"; else if (pd.active === "car") pd.active = false; }
    }
    for (const pd of this.cops) {
      if (pd.active === "foot" && !pd.unit && !pd.dead && !pd.incap) pd.state = "return";
    }
    this.kills = 0; this.copKills = 0; this.evade = 0; this.searchTime = 0; this.spotFill = 0;
    this.hotCar = null; this.carKnown = true; this.pending.length = 0;
    this.radio = null; this.susIcon.visible = false; if (this.grid) this.grid.clearAll(); this.clearPerimeter();
    if (this.heli) this.heli.leave = true;
    if (this.hud.searching) this.hud.searching(false);
    if (this.hud.searchArea) this.hud.searchArea(null);
    if (this.hud.policeStatus) this.hud.policeStatus("");
  }

  // Called when the player exits a building while wanted: cruisers roll in down the street and any indoor breach officers chase you out
  onExitBuilding(door, opt = {}) {
    if (!this.wanted || !door) return;
    const y = this.world.heightAt(door.x, door.z);
    this.seen = true; this.spotFill = 1; this.evade = 0; this.searchTime = 0;
    this.last.set(door.x, y, door.z); this.recordPlayerVel();
    if (this.hud.searching) this.hud.searching(false);
    if (this.hud.searchArea) this.hud.searchArea(null);

    // Defer cruiser spawning off the door-transition frame and keep a realistic approach distance (50-95m)
    this.pending.push({
      t: 0.35,
      go: () => {
        if (!this.wanted) return;
        this.units = this.units.filter((u) => u.car.active && u.car.cop);
        const wantNear = Math.min(CARS[this.level] || 1, this.level >= 2 ? 2 : 1);
        const nearNow = this.units.filter((u) => Math.hypot(u.car.x - door.x, u.car.z - door.z) < 95).length;
        for (let k = nearNow; k < wantNear; k++) {
          const free = this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap);
          if (!free.length) break;
          const sendSwat = this.level >= 4 && k === 1 && free.length >= 2;
          const car = this.traffic.spawnCop({ x: door.x, z: door.z }, null, { min: 50, max: 95, swat: sendSwat, role: k % 2 ? "flank" : "lead" });
          if (!car) break;
          const crew = free.slice(0, sendSwat ? Math.min(3, free.length) : Math.min(COPS_PER_CAR, free.length));
          for (const pd of crew) { pd.active = "car"; if (this.peds.setSwat) this.peds.setSwat(pd, sendSwat); }
          this.units.push({ car, cops: crew, searchPt: null, swat: sendSwat });
          if (!car.sirenSfx && this.sfx.siren) car.sirenSfx = this.sfx.siren();
        }
      }
    });

    // Only officers who were ALREADY inside chasing the player burst out the front door behind them
    const chaseCount = Math.min(3, opt.breachCount || 0);
    const outYaw = (door.yaw || 0) + Math.PI;
    const fx = Math.sin(outYaw), fz = Math.cos(outYaw);
    const rx = Math.cos(outYaw), rz = -Math.sin(outYaw);
    for (let i = 0; i < chaseCount; i++) {
      const delay = 1.8 + i * 0.65;
      const side = i === 0 ? 0 : (i % 2 ? 0.65 : -0.65);
      this.pending.push({
        t: delay,
        go: () => {
          if (!this.wanted) return;
          const pd = this.cops.find((q) => !q.active && !q.dead && !q.incap);
          if (!pd) return;
          const isSwat = this.level >= 4;
          if (this.peds.setSwat) this.peds.setSwat(pd, isSwat);
          pd.active = "foot"; pd.state = "chase"; pd.unit = null; pd.dead = false; pd.deadNoted = false;
          pd.hp = isSwat ? 160 : 100; pd.exiting = false;
          pd.arm = isSwat ? (i === 1 ? "shotgun" : "carbine") : (this.level >= 3 && i === 0 ? "shotgun" : "pistol");
          pd.mag = pd.arm === "carbine" ? 20 : pd.arm === "shotgun" ? 6 : 12;
          pd.burst = pd.arm === "carbine" ? 4 : pd.arm === "shotgun" ? 2 : 3;
          pd.reloadT = 0; pd.fireT = 0.75 + i * 0.25; pd.batonT = 0;
          pd.tactic = i % 2 === 0 ? "suppress" : "flank"; pd.coverPt = null; pd.coverT = 0;
          const sx = door.x + fx * 0.8 + rx * side, sz = door.z + fz * 0.8 + rz * side;
          const q = { x: sx, z: sz }; this.world.grid.resolve(q, 0.35, 0, 1.8);
          pd.h.group.position.set(q.x, this.world.heightAt(q.x, q.z), q.z);
          pd.h.group.rotation.y = outYaw;
          pd.h.group.visible = true;
          if (i === 0) {
            if (this.sfx.door) this.sfx.door();
            this.line(pick(["Suspect just bolted out the front door! After them!", "They're running out the exit! Stop right there!", "Suspect's outside! On foot, pursuing!"]), pd);
          }
        }
      });
    }
  }

  disposeObj(o) {
    if (!o) return;
    this.scene.remove(o);
    o.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) { const ms = Array.isArray(c.material) ? c.material : [c.material]; for (const m of ms) m.dispose(); }
    });
  }

  reset() {
    this.silent = null; this.clearPerimeter(); this.pending.length = 0; this.radio = null;   // nothing from before carries past a respawn
    this.setLevel(0);
    for (const u of this.units) { const c = u.car; if (c.sirenSfx) { c.sirenSfx.stop(); c.sirenSfx = null; } if (c.ai !== undefined && c.active && c.cop) { c.active = false; this.traffic.hide(c); this.traffic.uncop(c); if (c.obb) { this.world.grid.remove(c.obb); c.obb = null; } } }
    for (const c of this.patrols) { if (c.active && c.cop) { c.active = false; this.traffic.hide(c); this.traffic.uncop(c); } }
    this.patrols = [];
    for (const pd of this.cops) this.despawnCop(pd);
    this.units = [];
    if (this.heli) { this.heli.visible = false; this.heli.crash = null; setSpotlightVisible(this.heli.userData.spotlight, false); if (this.heliSfx) { this.heliSfx.stop(); this.heliSfx = null; } }
    if (this.wreck) { const w = this.wreck; this.disposeObj(w.h); if (w.h && w.h.userData && w.h.userData.spotlight) { this.disposeObj(w.h.userData.spotlight.beam); this.disposeObj(w.h.userData.spotlight.spot); } this.wreck = null; }
    for (const rk of this.rockets) this.disposeObj(rk.m); this.rockets = [];
    if (this.rLaser) this.rLaser.visible = false;
    if (this.rWarn) this.rWarn.classList.remove("on");
    this.rk = null; this.heliWaitNext = 0;
    for (const sp of this.strips) this.clearRoadblock(sp);
    this.strips = [];
    if (this.hud.policeStatus) this.hud.policeStatus("");
  }

  despawnCop(pd) {
    pd.active = false; pd.state = null; pd.h.group.visible = false;
    if (pd.gun) pd.gun.visible = false;
    if (pd.shotgun) pd.shotgun.visible = false;
    if (pd.carbine) pd.carbine.visible = false;
    if (pd.taser) pd.taser.visible = false;
    if (pd.baton) pd.baton.visible = false;
    if (this.peds && this.peds.clearBody) this.peds.clearBody(pd);
    pd.dead = false; pd.rag = null; pd.incap = null; pd.limp = null; pd.armHurt = 0;
    pd.legDmg = { L: 0, R: 0 }; pd.armDmg = { L: 0, R: 0 };
    if (this.peds.setSwat) this.peds.setSwat(pd, false);
    pd.hp = 100; pd.stagger = 0; pd.down = 0; pd.reloadT = 0; pd.burst = 0; pd.coverPt = null; pd.deadNoted = false;
  }

  doorFor(pd, c) {
    if (!c || !c.m || !this.vehicles.doorSpot || c.ai || Math.hypot(c.vx || 0, c.vz || 0) > 0.5) return null;
    const k = pd.unit ? pd.unit.cops.indexOf(pd) : 0; return this.vehicles.doorSpot(c, k % 2 === 1 ? -1 : 1);
  }
  climbIn(pd, c, done, rate = 1.3) {
    const k = pd.unit ? pd.unit.cops.indexOf(pd) : 0;
    if (!this.vehicles.copIn || k > 1) return false;
    if (pd.gun) pd.gun.visible = false; if (pd.shotgun) pd.shotgun.visible = false; if (pd.carbine) pd.carbine.visible = false; if (pd.taser) pd.taser.visible = false; if (pd.baton) pd.baton.visible = false;
    pd.boarding = true;
    return this.vehicles.copIn(c, pd, k === 1 ? -1 : 1, () => { pd.boarding = false; if (pd.active === "foot" && !pd.dead) done(); }, rate) || (pd.boarding = false);
  }

  carDestroyed(c) {
    for (const u of this.units) {
      if (u.car !== c) continue;
      for (const pd of u.cops) if (pd.active === "car" && !pd.exiting && !pd.dead) {
        // killed in the blast: counted, then back in the pool for the next unit (they used to stay dead until you did)
        this.copsDown = (this.copsDown || 0) + 1;
        this.despawnCop(pd);
      }
      if (c.sirenSfx) { c.sirenSfx.stop(); c.sirenSfx = null; }
    }
    this.units = this.units.filter((u) => u.car !== c || u.cops.some((pd) => pd.active === "foot" && !pd.dead));
  }

  deploy(u) {
    const c = u.car, lx = Math.cos(c.a), lz = -Math.sin(c.a), isSwat = !!u.swat;
    const onFoot = (pd, k) => {
      pd.active = "foot"; pd.state = "chase"; pd.unit = u; pd.dead = false; pd.deadNoted = false;
      pd.hp = isSwat ? 160 : 100; pd.exiting = false;
      pd.arm = isSwat ? (k === 1 ? "shotgun" : "carbine") : (this.level >= 3 && k === 0 ? "shotgun" : "pistol");
      pd.mag = pd.arm === "carbine" ? 20 : pd.arm === "shotgun" ? 6 : 12;
      pd.burst = pd.arm === "carbine" ? 4 : pd.arm === "shotgun" ? 2 : 3;
      pd.reloadT = 0; pd.fireT = 0.4 + Math.random() * 0.5; pd.batonT = 0;
      pd.tactic = k % 2 === 0 ? "suppress" : "flank"; pd.coverPt = null; pd.coverT = 0;
    };
    u.cops.forEach((pd, k) => {
      if (pd.active !== "car" || pd.exiting) return;
      const side = k % 2 === 0 ? 1 : -1;
      if (k < 2 && this.vehicles.copOut && this.vehicles.copOut(c, pd, side, () => { pd.exiting = false; if (pd.active === "car") onFoot(pd, k); else if (!pd.active) pd.h.group.visible = false; })) { pd.exiting = true; pd.unit = u; return; }
      const back = k >= 2 ? -2.2 : 0;
      const x = c.x + lx * 1.45 * side + Math.sin(c.a) * back, z = c.z + lz * 1.45 * side + Math.cos(c.a) * back;
      const g = pd.h.group; g.position.set(x, this.world.heightAt(x, z), z); g.rotation.y = c.a; g.visible = true;
      onFoot(pd, k);
    });
    c.ai = false; c.pursue = false; c.speed = 0; c.occ = null;
    if (!c.obb) { c.obb = this.world.grid.obb(c.x, c.z, c.S ? c.S.hw : 0.95, c.S ? c.S.hl : 2.2, -c.a, (c.y || 0) + (c.m ? c.m.cab.roof : 1.5)); c.obb.car = c; }
    if (this.say && u.cops[0]) this.line(isSwat ? pick(SAY.swat) : this.armed() ? pick(SAY.armed) : this.level <= 1 ? pick(SAY.stop) : pick(SAY.chase), u.cops[0]);
  }
  armed() { const w = this.arsenal && this.arsenal.weapon; return !!(w && !w.melee); }
  line(text, pd) { if (this.t - this.lastLine < 3.2) return; this.lastLine = this.t; if (this.say) this.say(text, pd); }

  update(dt) {
    this.t += dt;
    const P = this.player.pos, life = this.life;
    for (let i = this.pending.length - 1; i >= 0; i--) { const q = this.pending[i]; if ((q.t -= dt) <= 0) { this.pending.splice(i, 1); q.go(); } }
    if (life.dead || life.busted) {
      this.susIcon.visible = false; this.radio = null;
      if (this.rLaser) this.rLaser.visible = false;
      if (this.rWarn) this.rWarn.classList.remove("on");
      if (this.heliSfx) { this.heliSfx.stop(); this.heliSfx = null; }
      if (this.hud.policeStatus) this.hud.policeStatus("");
      return this.tickCops(dt);
    }

    // how many sit in each car (the renderer draws that many through the glass)
    for (const u of this.units) if (u.car) u.car.crew = u.cops.filter((pd) => pd.active === "car" && !pd.exiting && !pd.dead).length;
    for (const c of this.patrols) c.crew = COPS_PER_CAR;
    this.tickPatrols(dt); this.tickInvestigate(dt);
    if (this.level === 0) this.tickSilent(dt); else if (this.silent) this.silent = null;
    if (this.susIcon.visible && this.radio && this.spotterOk(this.radio.who)) this.spotterPos(this.radio.who, this.susIcon.position);
    this.susIcon.userData.tick(dt, this.t);

    if (this.level > 0) {
      // track hot-car / outfit swap while unseen
      const curCar = this.vehicles.car || null;
      const curOutfit = this.outfit ? this.outfit() : "";
      if (!this.seen && (curCar !== this.hotCar || (this.hotOutfit && curOutfit !== this.hotOutfit))) {
        this.carKnown = false;
      }

      // directional vision & gradual spot recognition: suspicious (?) first, then the radio call (!)
      if ((this.lookT -= dt) <= 0) {
        this.lookT = 0.2;
        const D = this.D, spotter = this.copSees(P.x, P.z, 82, false);
        this.spotBy = spotter || null;
        if (spotter) {
          const fast = this.seen || this.carKnown || this.armed() || !curCar;
          let inc = (fast ? 0.55 : 0.22) * (this.faceKnown && !(this.masked && this.masked()) ? 1.4 : 1);
          if (!this.seen) inc = Math.min(inc, 0.2 / D.spotMin);   // never sure faster than the difficulty allows
          const was = this.spotFill;
          this.spotFill = Math.min(1, this.spotFill + inc);
          if (this.seen) {
            this.last.copy(P); this.recordPlayerVel(); this.evade = 0; this.searchTime = 0;
            this.hotCar = curCar; this.hotOutfit = curOutfit; this.carKnown = true;
          } else if (this.spotFill >= 1) {
            if (!this.radio) {
              this.radio = { t: radioDelay(D), who: spotter, at: P.clone(), swapped: !this.carKnown && curCar && curCar !== this.hotCar };
              const cop = spotter.pd || (spotter.car && (this.units.find((u) => u.car === spotter.car) || { cops: [] }).cops[0]) || this.cops.find((q) => q.active && !q.dead);
              if (cop) this.line(radioLine("call"), cop);
            } else this.radio.at.copy(P);
          } else if (was === 0 && this.spotFill > 0) {
            const cop = spotter.pd || this.cops.find((q) => q.active && !q.dead);
            if (cop && Math.random() < 0.5) this.line(radioLine("sus"), cop);
          }
          if (!this.seen) this.showSus(spotter, this.spotFill >= 1);
        } else {
          this.spotFill = Math.max(0, this.spotFill - 0.25);
          if (!this.radio) this.susIcon.visible = false;
          if (this.seen && this.spotFill <= 0) {
            this.seen = false; this.searchTime = 0;
            if (this.hud.searching) this.hud.searching(true);
            this.startSearch();
            const cop = this.cops.find((q) => q.active && !q.dead) || this.cops[0];
            if (cop) this.line(pick(SAY.search), cop);
          }
        }
        if (!this.seen) this.tickCells();
        this.tickPerimeter();
      }
      // the sighting goes out on the radio after a beat, unless the one who saw you can't make the call
      if (this.radio) {
        const r = this.radio;
        if (!this.spotterOk(r.who)) {
          this.radio = null; this.spotFill = 0; this.susIcon.visible = false;
          if (this.hud.tip) this.hud.tip("The officer who saw you never made the call.", 2600);
        } else if ((r.t -= dt) <= 0) {
          this.radio = null; this.susIcon.visible = false;
          this.last.copy(r.at); this.recordPlayerVel();
          this.evade = 0; this.searchTime = 0;
          if (this.spotFill > 0) {
            this.seen = true; this.hotCar = curCar; this.hotOutfit = curOutfit; this.carKnown = true;
            if (this.grid) this.grid.clearAll();
            if (this.hud.searching) this.hud.searching(false);
            const cop = this.cops.find((q) => q.active && !q.dead) || this.cops[0];
            if (r.swapped) this.line(pick(SAY.swap).replace("{car}", describeCar(curCar)), cop);
            else this.line(pick(SAY.respot), cop);
          } else this.startSearch();   // they got the call out but you'd already slipped away: the search moves
        }
      }
      // 6★: the command drone keeps the case warm, re-centring the search on you every 10 s
      if (this.level >= 6 && this.commandUp && !this.seen && (this.recenterT -= dt) <= 0) {
        this.recenterT = 10; this.last.copy(P); this.recordPlayerVel(); this.startSearch();
      }

      if (!this.seen) {
        this.searchTime += dt;
        const R = 55 + this.level * 22;
        const out = Math.hypot(P.x - this.last.x, P.z - this.last.z) > R;
        if (this.hud.searchArea) this.hud.searchArea({ x: this.last.x, z: this.last.z, r: R, cells: this.grid && this.grid.cells.length ? this.grid.radar() : null });
        // outside search circle drains fast; hiding quietly inside circle (or in a clean car) drains slower;
        // a finished cell search, or running out of search time for the difficulty, ends it too
        const hiding = this.spotFill <= 0.05 && (!this.carKnown || this.player.speed < 2.2);
        const warm = this.level >= 6 && this.commandUp;
        if (!warm && !this.radio) {
          if (out) this.evade += dt;
          else if (hiding) this.evade += dt * 0.45;
          if (this.grid && this.grid.finished && hiding) this.evade += dt * 1.5;
        }
        if (!this.radio && !warm && (this.evade > 6 + Math.min(5, this.level) * 2.5 || this.searchTime > this.D.searchCap * Math.min(5, this.level))) {
          this.setLevel(0);
          if (this.cops[0]) this.line(pick(SAY.lost), this.cops[0]);
        }
      } else if (this.hud.searchArea) {
        this.hud.searchArea(null);
      }

      if ((this.dispatchT -= dt) <= 0) { this.dispatchT = 1.2; this.dispatch(); }

      // recycle stuck/distant pursuit cars
      if ((this.recycleT -= dt) <= 0) {
        this.recycleT = 1.5;
        for (const u of this.units) {
          const c = u.car; if (!c.active) continue;
          const d = Math.hypot(c.x - P.x, c.z - P.z);
          // a cruiser whose crew is gone (dead, down, or wandered off) and that's well behind you: back to the pool
          if (!c.pursue) { if (!u.perim && c !== this.vehicles.car && !c.taken && d > 150 && !u.cops.some((pd) => pd.active && !pd.dead && !pd.incap)) { if (c.obb) { this.world.grid.remove(c.obb); c.obb = null; } this.recall(u); } continue; }
          c.slow = c.speed < 2 ? (c.slow || 0) + 1.5 : 0;
          if (d > 210 || (c.slow > 18 && d > 50)) this.recall(u);
        }
      }

      this.tickRoadblocks(dt);

      // update pursuing / searching cars
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i], c = u.car;
        if (!c.pursue || u.perim) continue;
        // whoever is looking right at you doesn't wait for the radio: once they're fairly sure, that car comes for you
        const eyes = !this.seen && this.spotBy && this.spotFill >= 0.5 && (this.spotBy.car === c || (this.spotBy.pd && u.cops.includes(this.spotBy.pd)) || (this.spotFill >= 1 && Math.hypot(c.x - P.x, c.z - P.z) < 45));
        if (!this.seen && !eyes) {
          if (u.searchPt && u.searchPt.cell && Math.hypot(c.x - u.searchPt.x, c.z - u.searchPt.z) < 18) u.searchPt.cell.done = true;
          if (!u.searchPt || (u.searchPt.cell && u.searchPt.cell.done) || Math.hypot(c.x - u.searchPt.x, c.z - u.searchPt.z) < 18) u.searchPt = this.pickSearchPoint(i);
          c.target = u.searchPt;
        } else {
          c.target = null;
        }
        if (c.deployed || !c.ai) this.deploy(u);
        else if (this.level >= 3 && this.seen && c.mode === "direct" && u.cops.length > 1 && !c.wreck) {
          const d = Math.hypot(c.x - P.x, c.z - P.z); c.fireT = (c.fireT ?? 1.2) - dt;
          if (d < 24 && c.fireT <= 0) { c.fireT = 0.9 + Math.random() * 0.9; this.carShoot(c, d); }
        }
      }
    }

    // dispatch radio callouts while seen
    if (this.level > 0 && this.seen && (this.radioT = (this.radioT ?? 6) - dt) <= 0) {
      this.radioT = 13 + Math.random() * 8;
      const v = this.vehicles.car ? { x: this.vehicles.car.vx || 0, z: this.vehicles.car.vz || 0 } : this.player.vel;
      if (Math.hypot(v.x, v.z) > 2) {
        const a = Math.atan2(v.x, -v.z), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
        const cop = this.cops.find((q) => q.active && !q.dead) || this.cops[0];
        const carTxt = this.vehicles.car ? describeCar(this.vehicles.car) : "on foot";
        if (cop) this.line(pick(SAY.radio).replace("{dir}", dir).replace("{street}", this.streetAt(P.x, P.z)).replace("{car}", carTxt), cop);
      }
    }

    for (const u of this.units) { const c = u.car; if (c.sirenSfx) c.sirenSfx.set(Math.hypot(c.x - P.x, c.z - P.z), c.siren && c.active); }
    this.tickCops(dt); this.tickHeli(dt); this.tickWreck(dt);
    if (!this.heli && this.heliWaitNext > 0) this.heliWaitNext -= dt;

    // 1-star arrest / surrender logic & HUD status hint (non-lethal: tase, baton, arrest)
    let statusHint = "";
    if (this.level === 1) {
      const car = this.vehicles.driving ? this.vehicles.car : null;
      const close = this.cops.find((pd) => pd.active === "foot" && !pd.dead && !pd.incap && Math.hypot(pd.h.group.position.x - P.x, pd.h.group.position.z - P.z) < 9);
      const veryClose = close && Math.hypot(close.h.group.position.x - P.x, close.h.group.position.z - P.z) < (car ? 3.8 : 2.4);
      const holdingX = !car && !!(this.input && this.input.down("KeyX"));
      if (close && !car) statusHint = life.knock > 0 ? "Tased — being arrested!" : holdingX ? "Surrendering..." : "Hold [X] to surrender";
      else if (veryClose && car && Math.abs(car.speed) < 1.6) statusHint = "Police pulling you out!";
      if (close && holdingX) { this.busted += dt * 1.65; }
      else if (veryClose && (car ? Math.abs(car.speed) < 1.6 : (life.knock > 0 || this.player.speed < 1.35))) { this.busted += dt * (life.knock > 0 ? 1.45 : 0.95); }
      else this.busted = Math.max(0, this.busted - dt * 0.55);
      if (this.busted > 1.35) { this.busted = 0; life.bust(); }
    } else {
      this.busted = 0;
      if (this.level > 0 && !this.seen && !this.carKnown && this.vehicles.car) statusHint = "Unseen vehicle — slip past vision cones";
    }
    if (this.hud.policeStatus) this.hud.policeStatus(statusHint);
  }

  recall(u) {
    const c = u.car; if (c.sirenSfx) { c.sirenSfx.stop(); c.sirenSfx = null; }
    if (c.obb && u.perim) { this.world.grid.remove(c.obb); c.obb = null; }
    if (u.perim) this.perim = this.perim.filter((q) => q !== u);
    c.active = false; c.pursue = false; this.traffic.hide(c); this.traffic.uncop(c); if (c.body) c.body.group.visible = false;
    for (const pd of u.cops) if (pd.active === "car") pd.active = false;
    this.units = this.units.filter((q) => q !== u);
  }

  clearRoadblock(sp) {
    this.disposeObj(sp.mesh);
    if (sp.units) {
      for (const u of sp.units) {
        if (u && u.car.active && !u.car.ai && u.car !== this.vehicles.car && !u.car.taken) {
          if (u.car.obb) { this.world.grid.remove(u.car.obb); u.car.obb = null; }
          this.recall(u);
        }
      }
    }
  }

  /* dynamic roadblocks (3★+): angled dual cruisers (or SWAT van at 4★+), cones, red flares & spike strip */
  tickRoadblocks(dt) {
    const car = this.vehicles.car;
    for (let i = this.strips.length - 1; i >= 0; i--) {
      const sp = this.strips[i]; sp.t -= dt;
      if (sp.t <= 0 || this.level < 3) { this.clearRoadblock(sp); this.strips.splice(i, 1); continue; }
      const cars = (car ? [car] : []).concat(this.traffic.cars.filter((c) => c.active && c.ai && !c.cop));
      for (const c of cars) {
        if (c.flats) continue;
        const dx = c.x - sp.x, dz = c.z - sp.z, along = dx * sp.ux + dz * sp.uz, across = dx * sp.nx + dz * sp.nz;
        if (Math.abs(along) < sp.w / 2 + 0.6 && Math.abs(across) < 2.3) {
          c.flats = true;
          if (this.sfx.pop) { this.sfx.pop(Math.hypot(c.x - this.player.pos.x, c.z - this.player.pos.z)); setTimeout(() => this.sfx.pop && this.sfx.pop(Math.hypot(c.x - this.player.pos.x, c.z - this.player.pos.z)), 120); }
          if (this.fx) this.fx.sparks(new THREE.Vector3(c.x, 0.3, c.z), 18, new THREE.Vector3(0, 1, 0), 4, 0xffc070, 0.4);
          if (c === car && this.rig) this.rig.shake = Math.max(this.rig.shake, 0.5);
        }
      }
    }
    if (this.level < 3 || !this.seen || !car || Math.abs(car.speed) < 7 || this.strips.length >= 2) return;
    if ((this.stripT -= dt) > 0) return;
    this.stripT = 16 - this.level * 1.6;
    const fx = Math.sin(car.a), fz = Math.cos(car.a);
    let best = null, bs = Infinity;
    for (const l of this.traffic.lanes) for (let i = 1; i < l.pts.length - 1; i += 2) {
      const q = l.pts[i], dx = q.x - car.x, dz = q.z - car.z, d = Math.hypot(dx, dz);
      if (d < 75 || d > 125) continue; const c = (dx * fx + dz * fz) / d; if (c < 0.82) continue;
      const sc = Math.abs(d - 95) - c * 30; if (sc < bs) { bs = sc; best = { l, i }; }
    }
    if (!best) return;
    const l = best.l, q = l.pts[best.i], n = l.pts[best.i + 1], tx = n.x - q.x, tz = n.z - q.z, tl = Math.hypot(tx, tz) || 1;
    const nx = tx / tl, nz = tz / tl, ux = -nz, uz = nx, off = l.off || 2.5, w = (l.e ? l.e.w : off * 4) - 0.6;
    const cx = q.x - ux * off, cz = q.z - uz * off, gy = this.world.heightAt(cx, cz);
    const mesh = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x1a1a1c }), tooth = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });
    const coneMat = new THREE.MeshLambertMaterial({ color: 0xff621a }), flareMat = new THREE.MeshBasicMaterial({ color: 0xff2828 });
    // spike strip across the narrow center gap
    const sw = Math.min(w, 4.4);
    mesh.add(new THREE.Mesh(new THREE.BoxGeometry(sw, 0.05, 0.45), dark));
    for (let k = -sw / 2 + 0.2; k < sw / 2; k += 0.34) mesh.add(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 4).translate(k, 0.08, 0), tooth));
    // traffic cones & glowing red road flares ahead of the barricade
    for (const sx of [-w * 0.38, -1.6, 1.6, w * 0.38]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 6), coneMat); cone.position.set(sx, 0.28, -3.5); mesh.add(cone);
    }
    for (const sx of [-2.4, 2.4]) {
      const flare = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), flareMat); flare.position.set(sx, 0.14, -5.2); mesh.add(flare);
    }
    mesh.position.set(cx, gy + 0.03, cz); mesh.rotation.y = Math.atan2(ux, uz) - Math.PI / 2;
    this.scene.add(mesh);

    // place two angled barricade cars flanking the spike gap (SWAT van on one side at 4★+)
    const rbUnits = [];
    const sides = [-1, 1];
    for (let k = 0; k < sides.length; k++) {
      const s = sides[k], useSwat = this.level >= 4 && k === 0;
      const pt = { x: cx + ux * s * (w * 0.36) + nx * 1.8, z: cz + uz * s * (w * 0.36) + nz * 1.8 };
      this.world.grid.resolve(pt, 1.3, this.world.heightAt(pt.x, pt.z) + 0.2, 1.5);
      if (this.world.heightAt(pt.x, pt.z) <= -0.35) continue;
      const pc = this.traffic.spawnCop({ x: cx, z: cz }, null, { min: 0, max: 60, swat: useSwat });
      if (!pc) continue;
      pc.pursue = false; pc.ai = false; pc.siren = true; pc.speed = 0;
      pc.x = pt.x; pc.z = pt.z; pc.a = Math.atan2(ux * s, uz * s) + s * 0.28;
      pc.y = this.world.heightAt(pt.x, pt.z); this.traffic.place(pc);
      pc.obb = this.world.grid.obb(pc.x, pc.z, pc.S ? pc.S.hw : 0.95, pc.S ? pc.S.hl : 2.2, -pc.a, (pc.y || 0) + (pc.m ? pc.m.cab.roof : 1.5)); pc.obb.car = pc;
      const free = this.cops.filter((pd) => !pd.active && !pd.dead && !pd.incap);
      const crew = free.slice(0, 1);
      for (const pd of crew) { pd.active = "car"; if (this.peds.setSwat) this.peds.setSwat(pd, useSwat); }
      const u = { car: pc, cops: crew, swat: useSwat };
      this.units.push(u); rbUnits.push(u);
      if (crew.length) this.deploy(u);
    }
    this.strips.push({ mesh, x: cx, z: cz, ux, uz, nx, nz, w: sw, t: 45, units: rbUnits });
    if (this.say && this.cops[0]) this.line(pick(SAY.roadblock), this.cops[0]);
  }

  targets() {
    const h = this.heli; if (!h || !h.visible || h.crash) return [];
    return [{ c: h.position, r: 2.4, hit: (dmg, at) => this.heliHit(dmg, at) }];
  }
  heliHit(dmg, at) {
    const h = this.heli; if (!h || h.crash) return;
    h.hp -= dmg;
    if (this.fx) this.fx.sparks(at, 8, new THREE.Vector3(0, 1, 0), 4, 0xffc070, 0.3);
    if (this.sfx.punch) this.sfx.punch("car", Math.hypot(h.position.x - this.player.pos.x, h.position.z - this.player.pos.z));
    if (h.hp <= 0) {
      h.crash = { vy: 0, spin: 0, smoke: 0 }; setSpotlightVisible(h.userData.spotlight, false);
      this.crime("copkill", { x: h.position.x, z: h.position.z });
      if (this.cops[0]) this.line(pick(SAY.heli), this.cops[0]);
    }
  }

  // evaluate nearby cars (low cover to crouch & shoot over) or wall cover ONLY when reloading
  findCover(pd, tx, tz, allowWall = false) {
    const g = pd.h.group.position, P = this.player.pos;
    // 1. nearby non-wrecked cars (including own cruiser or roadblock cars)
    let best = null, bd = Infinity;
    const cars = this.units.map((u) => u.car);
    for (const car of cars) {
      if (!car || !car.active || car.wreck || !car.S) continue;
      const cd = Math.hypot(car.x - g.x, car.z - g.z), pdDist = Math.hypot(car.x - tx, car.z - tz);
      if (cd > 16 || pdDist < 6 || pdDist > 28) continue;
      const ax = car.x - tx, az = car.z - tz, al = Math.hypot(ax, az) || 1;
      const side = (pd.k % 2 === 0 ? 1 : -1);
      const sx = car.x + ax / al * (car.S.hw + 0.85) - az / al * side * 1.1;
      const sz = car.z + az / al * (car.S.hw + 0.85) + ax / al * side * 1.1;
      const d = Math.hypot(sx - g.x, sz - g.z);
      if (d < bd) { bd = d; best = { x: sx, z: sz, cover: true }; }
    }
    if (best || !allowWall) return best;
    // 2. while reloading only: probe nearby wall cover
    const eyeP = _vB.set(tx, P.y + 1.2, tz);
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4) + (pd.k % 3) * 0.25, r = 5 + (k % 2) * 3;
      const cx = g.x + Math.cos(a) * r, cz = g.z + Math.sin(a) * r;
      if (Math.hypot(cx - tx, cz - tz) < 6) continue;
      const probe = { x: cx, z: cz }; this.world.grid.resolve(probe, 0.4, g.y + 0.2, 1.6);
      _vA.set(probe.x, this.world.heightAt(probe.x, probe.z) + 1.1, probe.z);
      if (this.world.grid.hit(_vA, eyeP).t < 1) return { x: probe.x, z: probe.z, cover: true };
    }
    return null;
  }

  tickCops(dt) {
    const P = this.player.pos, driving = this.vehicles.car;
    // 1★ is strictly non-lethal (arrest, tase, baton beatdown); lethal firearms begin at 2★+
    const lethal = this.level >= 2;
    const A = new THREE.Vector3(), C = new THREE.Vector3(), F = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0), RT = new THREE.Vector3();

    // if the player aims a firearm directly at a patrolling cop cruiser at 0★, immediately escalate
    if (this.level === 0 && this.armed() && this.player.aimYaw !== null && !this.vehicles.driving) {
      for (const c of this.patrols) {
        if (!c.active || !c.cop) continue;
        const dx = c.x - P.x, dz = c.z - P.z, dd = Math.hypot(dx, dz);
        if (dd < 24 && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - this.player.aimYaw), Math.cos(Math.atan2(dx, dz) - this.player.aimYaw))) < 0.24) {
          this.crime("copassault", P); break;
        }
      }
    }

    // morale check: if a unit partner died or went down incapacitated, notify surviving unit mates
    for (const u of this.units) {
      for (const pd of u.cops) {
        if ((pd.dead || pd.incap) && !pd.deadNoted) {
          pd.deadNoted = true;
          const mate = u.cops.find((q) => q !== pd && q.active === "foot" && !q.dead && !q.incap);
          if (mate) { this.line(pick(SAY.down), mate); mate.tactic = "suppress"; mate.coverT = 0; }
        }
      }
    }

    const _lq = new THREE.Quaternion();
    const hideProps = (pd) => { if (pd.gun) pd.gun.visible = false; if (pd.shotgun) pd.shotgun.visible = false; if (pd.carbine) pd.carbine.visible = false; if (pd.taser) pd.taser.visible = false; if (pd.baton) pd.baton.visible = false; };
    for (const pd of this.cops) {
      if (pd.active !== "foot" || pd.boarding) continue;
      const g = pd.h.group;
      if (pd.dead || pd.incap) {
        hideProps(pd);
        const bp = pd.rag ? pd.rag.p[0] : g.position;
        if (Math.hypot(bp.x - P.x, bp.z - P.z) > 140) this.despawnCop(pd);
        continue;
      }
      if (pd.armHurt > 0) pd.armHurt = Math.max(0, pd.armHurt - dt);
      if (pd.swingT > 0) pd.swingT = Math.max(0, pd.swingT - dt);
      const targetX = this.seen ? (driving ? driving.x : P.x) : this.last.x;
      const targetZ = this.seen ? (driving ? driving.z : P.z) : this.last.z;
      const dx = targetX - g.position.x, dz = targetZ - g.position.z, d = Math.hypot(dx, dz) || 1;
      let goal = null, speed = 0, face = Math.atan2(dx, dz), aiming = false, usingTaser = false;
      const arrest = this.level === 1 && !driving;

      if (pd.state === "return" || this.level === 0) {
        const c = pd.unit && pd.unit.car;
        if (!c || !c.active || c.wreck || c === this.vehicles.car || c.taken) { this.despawnCop(pd); continue; }
        const door = this.doorFor(pd, c); goal = door || { x: c.x, z: c.z }; speed = pd.speed;
        const done = () => {
          pd.active = "car"; g.visible = false; hideProps(pd);
          if (pd.unit.cops.every((q) => q.active !== "foot" || q.dead || q.incap)) {
            if (c.obb) { this.world.grid.remove(c.obb); c.obb = null; }
            c.ai = true; c.siren = false; c.pursue = false; c.taken = false; c.occ = { shirt: 0x1d2a4a, own: true };
            this.snapToLane(c); for (const q of pd.unit.cops) if (!q.dead && !q.incap) q.active = false;
          }
        };
        if (Math.hypot(goal.x - g.position.x, goal.z - g.position.z) < (door ? 0.45 : 2.2)) { if (!this.climbIn(pd, c, done)) done(); continue; }
        face = Math.atan2(goal.x - g.position.x, goal.z - g.position.z);
      } else if (pd.state === "board") {
        const c = pd.unit && pd.unit.car;
        if (!c || !c.active || c.wreck || c === this.vehicles.car || c.taken) { pd.state = "chase"; continue; }
        const door = this.doorFor(pd, c); goal = door || { x: c.x, z: c.z }; speed = pd.run; face = Math.atan2(goal.x - g.position.x, goal.z - g.position.z);
        const done = () => {
          pd.active = "car"; g.visible = false; hideProps(pd);
          if (pd.unit.cops.every((q) => q.active !== "foot" || q.dead || q.incap)) {
            if (c.obb) { this.world.grid.remove(c.obb); c.obb = null; }
            c.ai = true; c.pursue = true; c.siren = true; c.deployed = false; c.mode = "direct"; c.taken = false; c.speed = 0; c.stopT = 0;
            c.occ = { shirt: c.swat ? 0x181b20 : 0x1d2a4a, own: true }; this.snapToLane(c);
          }
        };
        if (Math.hypot(goal.x - g.position.x, goal.z - g.position.z) < (door ? 0.5 : 2.4)) { if (!this.climbIn(pd, c, done, 1.5)) done(); continue; }
      } else {
        // re-board car if suspect escaped far away or drove off (or LKP search has been cold > 8s)
        const car0 = pd.unit && pd.unit.car;
        if (car0 && car0.active && !car0.wreck && ((this.seen && (d > 38 || (driving && d > 14))) || (!this.seen && this.searchTime > 8)) && Math.hypot(car0.x - g.position.x, car0.z - g.position.z) < 32) {
          for (const q of pd.unit.cops) if (q.active === "foot" && !q.dead && !q.incap) q.state = "board";
        }
        const sees = this.seen && this.world.grid.hit(A.set(g.position.x, g.position.y + 1.6, g.position.z), C.set(targetX, P.y + 1.2, targetZ)).t >= 1;
        const keep = arrest ? 1.25 : lethal ? (sees ? (pd.arm === "shotgun" ? 6 : pd.arm === "carbine" ? 13 : 10) + (pd.k % 3) : 2.5) : 3;

        // reload timer
        if (pd.reloadT > 0) {
          pd.reloadT -= dt;
          if (pd.reloadT <= 0) {
            pd.mag = pd.arm === "carbine" ? 20 : pd.arm === "shotgun" ? 6 : 12;
            pd.burst = pd.arm === "carbine" ? 4 : pd.arm === "shotgun" ? 2 : 3;
          }
        }

        // cover / flanking position (never run behind a blind wall unless reloading!)
        let spot = null;
        if (lethal && sees && !arrest) {
          if (pd.tactic === "suppress" || pd.reloadT > 0) {
            if (!pd.coverPt || (pd.coverT = (pd.coverT || 0) - dt) <= 0) {
              pd.coverPt = this.findCover(pd, targetX, targetZ, pd.reloadT > 0);
              pd.coverT = 3.5;
            }
            spot = pd.coverPt;
          }
          if (!spot && d > keep + 2.5) {
            const base = Math.atan2(g.position.x - targetX, g.position.z - targetZ);
            const flankDir = pd.tactic === "flank" ? (pd.k % 2 === 0 ? 0.45 : -0.45) : ((pd.k % 4) - 1.5) * 0.3;
            spot = { x: targetX + Math.sin(base + flankDir) * keep, z: targetZ + Math.cos(base + flankDir) * keep };
          }
        }
        const sd = spot ? Math.hypot(spot.x - g.position.x, spot.z - g.position.z) : 0;
        if (spot && sd > 0.9) { goal = spot; speed = sd > 6 ? pd.run : pd.speed * 1.45; }
        else if (!spot && d > keep) { goal = { x: targetX, z: targetZ }; speed = d > 10 ? pd.run * 1.06 : (arrest ? pd.run * 0.92 : pd.speed * 1.55); }
        pd.inCover = !!(spot && spot.cover && sd < 1.1);

        // 1-star taser at mid-range (2.3..8.5m) when player isn't already knocked down; baton at close range (<= 2.3m)!
        usingTaser = arrest && sees && d > 2.3 && d < 8.5 && this.life.knock <= 0;
        aiming = (usingTaser || (!arrest && lethal && sees && d < 48 && pd.reloadT <= 0));
        // only lower weapon when sprinting far away from the suspect (never turn back in a firefight)
        if (goal && aiming && !usingTaser && sd > 8) {
          const ga = Math.atan2(goal.x - g.position.x, goal.z - g.position.z), fa = Math.atan2(targetX - g.position.x, targetZ - g.position.z);
          if (Math.abs(Math.atan2(Math.sin(ga - fa), Math.cos(ga - fa))) > 1.35) aiming = false;
        }
        if (pd.inCover && Math.random() < dt * 0.14) this.line(pick(SAY.cover), pd);
        if (arrest && d < 5 && Math.random() < dt * 0.35) this.line(pick(SAY.arrest), pd);

        // 1-star non-lethal TASER shot at mid-range: zaps & knocks player down so cops rush in to arrest!
        if (usingTaser) {
          pd.taseT = (pd.taseT ?? (1.1 + Math.random() * 0.9)) - dt;
          if (pd.taseT <= 0) {
            pd.taseT = 4.4 + Math.random() * 2.0;
            this.line(pick(SAY.tase), pd);
            taseSound();
            const m = pd.muzzle || g.position.clone().setY(g.position.y + 1.35);
            const tdir = new THREE.Vector3(P.x - m.x, 0, P.z - m.z).normalize();
            if (this.fx) {
              this.fx.sparks(m, 6, tdir, 5.5, 0x66e8ff, 0.25);
              this.fx.sparks(new THREE.Vector3(P.x, P.y + 1.1, P.z), 12, tdir.clone().negate(), 3.2, 0x70f0ff, 0.38);
            }
            if (this.rig) this.rig.shake = Math.max(this.rig.shake || 0, 0.52);
            // non-lethal tase damage (never kills at 1★) + 1.85s stun knockdown!
            if (this.life.health > 15) this.life.damage(Math.min(6, this.life.health - 15), { point: P.clone().setY(P.y + 1.1), dir: tdir, force: 0, cause: "taser" });
            if (!this.life.dead && !this.life.busted) this.life.fling({ point: P.clone().setY(P.y + 1.1), dir: tdir, force: 3.5 }, 1.85);
            this.busted += 0.65;
          }
        }

        // 1-star non-lethal BATON beatdown at close range with animated overhead swing!
        if (arrest && sees && d <= 2.3) {
          pd.batonT = (pd.batonT || 0) - dt;
          if (pd.batonT <= 0) {
            pd.batonT = 0.95 + Math.random() * 0.25;
            pd.swingT = 0.42;
            if (Math.random() < 0.45) this.line(pick(SAY.baton), pd);
            const bdir = new THREE.Vector3(P.x - g.position.x, 0, P.z - g.position.z).normalize();
            this.player.vel.x += bdir.x * 3.4; this.player.vel.z += bdir.z * 3.4;
            if (this.rig) this.rig.shake = Math.max(this.rig.shake || 0, 0.35);
            if (this.sfx.punch) this.sfx.punch("bat", 0);
            if (this.life.health > 12) this.life.damage(Math.min(7, this.life.health - 12), { point: P.clone().setY(P.y + 1.2), dir: bdir, force: 1.5, cause: "baton" });
            this.busted += 0.55;
          }
        }

        // burst fire & reload cycle (2★+ lethal only, slowed if arm was shot!)
        if (lethal && aiming && pd.reloadT <= 0) {
          pd.fireT -= dt * (pd.armHurt > 0 ? 0.5 : 1);
          if (pd.fireT <= 0) {
            this.shoot(pd, d, !!driving);
            pd.mag = (pd.mag ?? 12) - 1;
            pd.burst = (pd.burst ?? 3) - 1;
            if (pd.mag <= 0) {
              pd.reloadT = pd.arm === "shotgun" ? 2.1 : 1.6;
              this.line(pick(SAY.reload), pd);
            } else if (pd.burst <= 0) {
              pd.burst = pd.arm === "carbine" ? 4 : pd.arm === "shotgun" ? 2 : 3;
              pd.fireT = (pd.arm === "shotgun" ? 1.45 : pd.arm === "carbine" ? 0.9 : 1.15) + Math.random() * 0.55;
            } else {
              pd.fireT = pd.arm === "carbine" ? 0.16 : pd.arm === "shotgun" ? 0.55 : 0.28;
            }
          }
        }
      }

      // movement & animation (injured leg halves speed & forces hobble gait)
      if (pd.limp) speed *= 0.52;
      if (goal) {
        const gx = goal.x - g.position.x, gz = goal.z - g.position.z, gd = Math.hypot(gx, gz) || 1, step = Math.min(gd, speed * dt);
        const q = { x: g.position.x + gx / gd * step, z: g.position.z + gz / gd * step }; this.world.grid.resolve(q, 0.3, g.position.y + 0.2, 1.6);
        { const wq = this.world.waterAt && this.world.waterAt(q.x, q.z); if (wq && wq.y - wq.bed > 0.9) { q.x = g.position.x; q.z = g.position.z; } }   // people stop at the water's edge (they don't swim)
        pd.vx = (q.x - g.position.x) / Math.max(dt, 1e-4); pd.vz = (q.z - g.position.z) / Math.max(dt, 1e-4);
        g.position.set(q.x, this.world.heightAt(q.x, q.z), q.z);
        if (!aiming) face = Math.atan2(gx, gz);
      } else { pd.vx = pd.vz = 0; }
      let dy = face - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y += dy * Math.min(1, dt * 9);
      const mv = goal && speed > 0, run = !pd.limp && mv && speed > pd.speed * 1.5, k = Math.min(1, dt * 8);
      pd.wW += ((mv && !run ? 1 : 0) - pd.wW) * k; pd.rW += ((run ? 1 : 0) - pd.rW) * k;
      const duck = (pd.inCover && !mv && (pd.fireT > 0.45 || pd.reloadT > 0)) ? 1 : 0;
      pd.cW = (pd.cW || 0) + (duck - (pd.cW || 0)) * k;
      if (pd.act.sneak_pose) pd.act.sneak_pose.setEffectiveWeight(pd.cW);
      pd.act.walk.setEffectiveWeight(pd.wW); pd.act.run.setEffectiveWeight(pd.rW); pd.act.idle.setEffectiveWeight(Math.max(0, 1 - pd.wW - pd.rW - pd.cW));
      pd.act.walk.timeScale = pd.limp ? 0.85 : 1.2; pd.act.run.timeScale = pd.run / 4.8;
      pd.mixer.update(dt);

      const B = pd.B || (pd.B = findBones(g)); g.updateMatrixWorld(true);
      if (B) {
        wpos(B.chest, C); F.set(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)); RT.set(-F.z, 0, F.x);
        if (pd.limp) {
          const sgn = pd.limp === "L" ? 1 : -1, st = Math.max(0, Math.sin((pd.act.walk ? pd.act.walk.time : this.t) * 5.2));
          _lq.setFromAxisAngle(F, sgn * (0.14 + st * 0.16)); turnWorld(B.spine, _lq);
          _lq.setFromAxisAngle(RT, 0.12 + st * 0.08); turnWorld(B.chest, _lq);
          const leg = pd.limp === "L" ? B.legL : B.legR;
          _lq.setFromAxisAngle(RT, 0.28 * st); turnWorld(leg[1], _lq);
        }
        const aimDir = A.set(targetX - C.x, (P.y + 1.1) - C.y, targetZ - C.z).normalize();
        pd.aimW = (pd.aimW || 0) + ((aiming ? 1 : 0) - (pd.aimW || 0)) * Math.min(1, dt * 8);
        if (pd.swingT > 0 && arrest && !usingTaser) {
          // animated overhead baton swing!
          const sw = Math.sin((1 - pd.swingT / 0.42) * Math.PI);
          const T = new THREE.Vector3().copy(C).addScaledVector(F, 0.35 + sw * 0.32).addScaledVector(U, 0.42 - sw * 0.58).addScaledVector(RT, -0.18 + sw * 0.22);
          ik(B.armR, T, new THREE.Vector3(0, -1, 0).addScaledVector(RT, -0.8), 1);
        } else if (pd.aimW > 0.02) {
          const T = new THREE.Vector3().copy(C).addScaledVector(aimDir, 0.5).addScaledVector(U, 0.12).addScaledVector(RT, -0.04);
          ik(B.armR, T, new THREE.Vector3(0, -1, 0).addScaledVector(RT, -0.8), pd.aimW);
          if (!usingTaser) ik(B.armL, T.clone().addScaledVector(RT, 0.05).addScaledVector(U, -0.03), new THREE.Vector3(0, -1, 0).addScaledVector(RT, 0.8), pd.aimW);
        }
        const hand = wpos(B.armR[2], new THREE.Vector3()), fing = wpos(B.armR[3], new THREE.Vector3()).sub(hand).normalize();
        const dir = fing.clone().lerp(aimDir, pd.aimW).normalize();
        hideProps(pd);
        const prop = usingTaser ? pd.taser : !lethal ? pd.baton : (pd.arm === "shotgun" ? pd.shotgun : pd.arm === "carbine" ? pd.carbine : pd.gun);
        const off = usingTaser ? 0.04 : !lethal ? 0.04 : (pd.arm === "shotgun" ? -0.12 : pd.arm === "carbine" ? -0.06 : 0.05);
        prop.position.copy(hand).addScaledVector(dir, off); prop.lookAt(prop.position.clone().add(dir)); prop.visible = true;
        pd.muzzle = prop.position.clone().addScaledVector(dir, pd.arm === "shotgun" ? 0.85 : pd.arm === "carbine" ? 0.65 : 0.18);
      }
    }
  }

  streetAt(x, z) {
    let best = null, bd = Infinity; const R = this.world.roads; if (!R) return "the street";
    for (const e of R.edges) { if (!e.name) continue; const pl = e.pl.pts; for (let i = 0; i < pl.length; i += 2) { const p = pl[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = e.name; } } }
    return best || "the street";
  }

  carShoot(c, d) {
    const P = this.player.pos, m = new THREE.Vector3(c.x, (c.y || 0) + 1.25, c.z), dir = new THREE.Vector3(P.x - m.x, 0, P.z - m.z).normalize();
    if (this.world.grid.hit(m, new THREE.Vector3(P.x, P.y + 1.1, P.z)).t < 1) return;
    if (this.sfx.shot) this.sfx.shot(d, 0);
    if (this.fx) this.fx.sparks(m.clone().addScaledVector(dir, 0.9), 4, dir, 2, 0xffd080, 0.08);
    const inCar = !!this.vehicles.car, odds = this.D.aim * 0.28 * Math.max(0.15, 1 - d / 30) * (inCar ? 0.8 : 1) * (this.player.speed > 3 ? 0.6 : 1);
    if (Math.random() < odds) {
      if (inCar) { const v = this.vehicles.car; this.vehicles.hurt(v, 5); this.vehicles.impactCar(v, P.x - dir.x, P.z - dir.z, dir.x, dir.z, 3); if (Math.random() < 0.2) this.life.damage(6, { dir, force: 0 }); }
      else this.life.damage(7 + this.level, { point: new THREE.Vector3(P.x, P.y + 1.2, P.z), dir, force: 1.5, cause: "cop" });
    }
  }

  shoot(pd, d, inCar) {
    const P = this.player.pos, m = pd.muzzle || pd.h.group.position.clone().setY(pd.h.group.position.y + 1.4);
    const sg = pd.arm === "shotgun", carb = pd.arm === "carbine";
    if (sg ? this.sfx.boom : this.sfx.shot) (sg ? this.sfx.boom : this.sfx.shot)(Math.hypot(m.x - P.x, m.z - P.z), 0);
    if (this.fx) { this.fx.puff(m, new THREE.Vector3(0, 0.3, 0), 0.25, 0.6, 0xb8b2a8, 0.3); this.fx.sparks(m, 3, new THREE.Vector3(Math.sin(pd.h.group.rotation.y), 0, Math.cos(pd.h.group.rotation.y)), 2, 0xffd080, 0.08); }
    if (Math.random() < 0.24) this.line(pick(SAY.shoot), pd);
    const baseOdds = sg ? (d < 25 ? 0.68 * (1 - d / 30) : 0.04) : carb ? 0.5 * Math.max(0.16, 1 - d / 65) : 0.44 * Math.max(0.12, 1 - d / 55);
    const odds = this.D.aim * baseOdds * (this.player.speed > 3 ? 0.55 : 1) * (inCar ? 0.65 : 1) * (pd.armHurt > 0 ? 0.48 : 1);
    const dir = new THREE.Vector3(P.x - m.x, 0, P.z - m.z).normalize();
    if (Math.random() < odds) {
      if (inCar) { const c = this.vehicles.car; this.vehicles.hurt(c, sg ? 9 : carb ? 6 : 4); this.vehicles.impactCar(c, P.x - dir.x, P.z - dir.z, dir.x, dir.z, 3); if (Math.random() < 0.25) this.life.damage(5, { dir, force: 0 }); }
      else this.life.damage(sg ? 14 + 14 * Math.max(0, 1 - d / 25) : carb ? 8 + this.level : 6 + this.level * 1.1, { point: new THREE.Vector3(P.x, P.y + 1.2, P.z), dir, force: sg ? 6 * Math.max(0, 1 - d / 15) : 1.5, cause: "cop" });
    } else if (this.fx) {
      const q = new THREE.Vector3(P.x + (Math.random() - 0.5) * 3, 0, P.z + (Math.random() - 0.5) * 3); q.y = this.world.heightAt(q.x, q.z);
      this.fx.puff(q, new THREE.Vector3(0, 0.6, 0), 0.25, 0.6, 0x9a948a, 0.5); this.fx.sparks(q, 4, new THREE.Vector3(0, 1, 0), 2, 0xffb050, 0.15);
      if (this.sfx.impact) this.sfx.impact("hard", 2 + Math.random() * 3, 0);
    }
  }

  /* helicopter with volumetric spotlight sweep (honest LKP search when player is unseen) */
  tickHeli(dt) {
    const want = this.level >= 3, P = this.player.pos;
    if (!this.heli && want && !(this.heliWaitNext > 0)) {
      this.heli = heliModel();
      this.scene.add(this.heli);
      this.scene.add(this.heli.userData.spotlight.beam);
      this.scene.add(this.heli.userData.spotlight.spot);
      this.heli.visible = false; setSpotlightVisible(this.heli.userData.spotlight, false);
      this.heliWait = 0;
    }
    const h = this.heli;
    if (!h) {
      if (this.rWarn) { this.rWarn.classList.remove("on"); if (this.rLaser) this.rLaser.visible = false; }
      if (this.rk) this.rk.state = "idle";
      this.tickRockets(dt);
      return;
    }
    if (!h.visible || h.crash) { if (this.rWarn) { this.rWarn.classList.remove("on"); this.rLaser.visible = false; } if (this.rk) this.rk.state = "idle"; this.tickRockets(dt); }
    if (this.heliWait > 0) this.heliWait -= dt;
    if (want && !h.visible && this.heliWait <= 0) {
      h.visible = true; h.leave = false; h.crash = null; h.hp = HELI_HP; h.rotorSpeed = 28; h.rotation.set(0, 0, 0);
      setSpotlightVisible(h.userData.spotlight, true);
      const a = Math.random() * 6.28; h.position.set(P.x + Math.cos(a) * 160, 60, P.z + Math.sin(a) * 160); this.heliA = a; this.gunT = 2;
      if (this.sfx.heli && !this.heliSfx) this.heliSfx = this.sfx.heli();
    }
    if (!h.visible) return;
    if (!h.crash) { if (!want && !h.leave) h.leave = true; else if (want && h.leave && this.level > 0) h.leave = false; }   // under 3 stars it peels off
    h.userData.rotor.rotation.y += dt * (h.rotorSpeed || 28);
    if (h.crash) return this.heliFall(h, dt);
    if (h.hp < HELI_HP * 0.45 && this.fx && Math.random() < dt * 14) this.fx.puff(h.position.clone().add(new THREE.Vector3(0, 0.6, -1)), new THREE.Vector3(0, 1.2, 0), 1.4, 1.6, h.hp < HELI_HP * 0.2 ? 0x2a2624 : 0x6a6660, 0.5);

    // orbit live player when seen; sweep honestly around last + lastVel when searching
    const drift = Math.min(5, this.searchTime * 0.4);
    const fx = this.seen ? P.x : this.last.x + this.lastVel.x * drift;
    const fz = this.seen ? P.z : this.last.z + this.lastVel.z * drift;
    const tgt = h.leave
      ? new THREE.Vector3(h.position.x + Math.cos(this.heliA) * 50, 70, h.position.z + Math.sin(this.heliA) * 50)
      : (this.heliA += dt * 0.32, new THREE.Vector3(fx + Math.cos(this.heliA) * 34, 38, fz + Math.sin(this.heliA) * 34));
    const v = tgt.sub(h.position), dist = v.length(), mv = Math.min(dist, 26 * dt);
    if (dist > 1e-4) h.position.addScaledVector(v.normalize(), mv);
    h.rotation.y = Math.atan2(v.x, v.z); h.rotation.z = Math.sin(this.t * 0.7) * 0.05; h.rotation.x = Math.min(0.25, dist / 200);

    // volumetric spotlight: tracks player when seen, sweeps search figure-8 over LKP when unseen
    const spRig = h.userData.spotlight;
    setSpotlightVisible(spRig, !h.leave);
    if (!h.leave) {
      _spOrigin.set(h.position.x, h.position.y - 1.2, h.position.z);
      const sx = this.seen ? P.x : fx + Math.sin(this.t * 0.6) * 24;
      const sz = this.seen ? P.z : fz + Math.cos(this.t * 0.42) * 24;
      _spTarget.set(sx, this.world.heightAt(sx, sz), sz);
      updateSpotlight(spRig, _spOrigin, _spTarget, this.world, 3.6);
    }

    if (this.heliSfx) this.heliSfx.set(Math.hypot(h.position.x - P.x, h.position.z - P.z), h.position.y);
    const hd = h.position.distanceTo(new THREE.Vector3(P.x, P.y + 1, P.z));
    this.rocketLock(h, dt);
    if (this.level >= 4 && this.seen && !h.leave && !(this.rk && this.rk.state === "lock") && (this.gunT -= dt) <= 0) {
      this.gunT = 1.1 + Math.random() * 0.8;
      if (this.sfx.shot) this.sfx.shot(Math.hypot(h.position.x - P.x, h.position.z - P.z), 0);
      if (this.fx) this.fx.sparks(h.position.clone().add(new THREE.Vector3(0, -0.8, 0)), 4, new THREE.Vector3(0, -1, 0), 2, 0xffd080, 0.1);
      const dir = new THREE.Vector3(P.x - h.position.x, 0, P.z - h.position.z).normalize();
      if (Math.random() < 0.22 * Math.max(0.2, 1 - hd / 90) * (this.player.speed > 3 ? 0.6 : 1)) {
        if (this.vehicles.car) this.vehicles.hurt(this.vehicles.car, 5);
        else this.life.damage(7, { point: new THREE.Vector3(P.x, P.y + 1.3, P.z), dir, force: 1, cause: "cop" });
      } else if (this.fx) {
        const q = new THREE.Vector3(P.x + (Math.random() - 0.5) * 4, 0, P.z + (Math.random() - 0.5) * 4); q.y = this.world.heightAt(q.x, q.z);
        this.fx.puff(q, new THREE.Vector3(0, 0.6, 0), 0.25, 0.6, 0x9a948a, 0.5);
      }
    }
    if (h.leave && Math.hypot(h.position.x - P.x, h.position.z - P.z) > 260) {
      h.visible = false; setSpotlightVisible(spRig, false);
      if (this.heliSfx) { this.heliSfx.stop(); this.heliSfx = null; }
    }
  }

  rocketLock(h, dt) {
    const P = this.player.pos, rk = this.rk || (this.rk = { state: "idle", t: 0, cd: 6, beepT: 0 });
    if (!this.rLaser) {
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
      this.rLaser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.85, depthWrite: false })); this.rLaser.frustumCulled = false; this.scene.add(this.rLaser);
      this.rWarn = document.createElement("div"); this.rWarn.className = "drone-warn heli"; this.rWarn.textContent = "HELICOPTER LOCKED ON"; if (this.hud.root || this.root) (this.hud.root || this.root).appendChild(this.rWarn);
    }
    const car = this.vehicles.car, T = car ? new THREE.Vector3(car.x, (car.y || 0) + 0.9, car.z) : new THREE.Vector3(P.x, P.y + 1, P.z);
    const sees = this.seen && this.world.grid.hit(h.position, T).t >= 1;
    if (rk.secondT > 0) {
      rk.secondT -= dt;
      if (rk.secondT <= 0 && h.visible && !h.crash && !h.leave && this.level >= 4) { this.fireRocket(h, rk.secondTarget || T, 1); rk.secondTarget = null; }
    }
    if (rk.state === "idle") {
      rk.cd -= dt;
      if (this.level >= 4 && !h.leave && !h.crash && sees && rk.cd <= 0) { rk.state = "lock"; rk.t = 0; }
    } else if (rk.state === "lock") {
      if (!sees || h.leave || h.crash || this.level < 4) { rk.lost = (rk.lost || 0) + dt; if (rk.lost > 0.6) { rk.state = "idle"; rk.cd = 2; rk.lost = 0; } }
      else { rk.lost = 0; rk.t += dt; }
      const p = rk.t / 2.0; rk.beepT -= dt; if (rk.beepT <= 0) { rk.beepT = Math.max(0.08, 0.4 * (1 - p)); if (this.sfx.beep) this.sfx.beep(0, p > 0.7); }
      if (rk.t >= 2.0) { rk.state = "idle"; rk.cd = 7 + Math.random() * 4; this.fireRocket(h, T, 0); rk.secondT = 0.38; rk.secondTarget = T.clone(); this.line(pick(["Firing!", "Rockets away!", "Light them up!"]), this.cops[0]); }
    }
    const on = rk.state === "lock";
    this.rLaser.visible = on; this.rWarn.classList.toggle("on", on);
    if (on) { const a = this.rLaser.geometry.attributes.position; a.setXYZ(0, h.position.x, h.position.y - 1.1, h.position.z); a.setXYZ(1, T.x, T.y, T.z); a.needsUpdate = true; }
    this.tickRockets(dt);
  }

  fireRocket(h, T, k) {
    const P = this.player.pos, car = this.vehicles.car, v = car ? new THREE.Vector3(car.vx || 0, 0, car.vz || 0) : this.player.vel.clone().setY(0);
    const from = h.position.clone().add(new THREE.Vector3(k ? -0.9 : 0.9, -1.1, 0)), d0 = from.distanceTo(T), tHit = d0 / 48;
    const a = Math.random() * 6.28, r = (k ? 2.2 : 1.4) + Math.random() * 2.2, err = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), aim = T.clone().addScaledVector(v, tHit * 0.6).add(err);
    const m = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xd8d4c8 }));
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.15), new THREE.MeshLambertMaterial({ color: 0x3a3a3e })); fin.position.z = -0.4; const fin2 = fin.clone(); fin2.rotation.z = Math.PI / 2;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb040 })); flame.position.z = -0.65;
    m.add(body, fin, fin2, flame); m.position.copy(from); this.scene.add(m);
    (this.rockets || (this.rockets = [])).push({ m, v: aim.sub(from).normalize().multiplyScalar(48), t: 0, err });
    if (this.sfx.boom) this.sfx.boom(Math.hypot(from.x - P.x, from.z - P.z) * 0.6, 0);
  }

  tickRockets(dt) {
    if (!this.rockets) return; const P = this.player.pos, car = this.vehicles.car;
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i], m = r.m; r.t += dt;
      const T = car ? new THREE.Vector3(car.x, (car.y || 0) + 0.9, car.z) : new THREE.Vector3(P.x, P.y + 1, P.z);
      const want = T.clone().add(r.err).sub(m.position).normalize().multiplyScalar(48); if (m.position.distanceTo(T) > 14) r.v.lerp(want, Math.min(1, dt * 0.5)).setLength(48);
      const prev = m.position.clone(); m.position.addScaledVector(r.v, dt); m.lookAt(m.position.clone().add(r.v));
      if (this.fx && Math.random() < dt * 40) this.fx.puff(prev, new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.3, (Math.random() - 0.5) * 0.3), 0.5, 1.4, 0xb8b2a8, 0.45);
      const gy = this.world.heightAt(m.position.x, m.position.z) + 0.2, wall = this.world.grid.hit(prev, m.position).t < 1;
      if (m.position.distanceTo(T) < 1.6 || m.position.y < gy || wall || r.t > 5) {
        this.disposeObj(m); this.rockets.splice(i, 1);
        if (this.vehicles.blast) this.vehicles.blast(m.position.x, Math.max(gy, m.position.y), m.position.z, 0.9, null, 0.55);
      }
    }
  }

  heliFall(h, dt) {
    const k = h.crash, P = this.player.pos;
    h.rotorSpeed = Math.max(0, h.rotorSpeed - dt * 11);
    k.spin = Math.min(5, k.spin + dt * 2.6); h.rotation.y += k.spin * dt;
    h.rotation.z = Math.min(0.6, h.rotation.z + dt * 0.25); h.rotation.x = Math.min(0.5, h.rotation.x + dt * 0.2);
    k.vy -= 9.8 * dt * 0.75; k.vx = Math.sin(h.rotation.y) * 3; k.vz = Math.cos(h.rotation.y) * 3;
    h.position.y += k.vy * dt; h.position.x += k.vx * dt; h.position.z += k.vz * dt;
    if (this.fx && (k.smoke -= dt) <= 0) { k.smoke = 0.05; this.fx.puff(h.position.clone(), new THREE.Vector3(0, 1.5, 0), 1.8, 2.2, 0x1e1c1a, 0.65); if (Math.random() < 0.4) this.fx.sparks(h.position.clone(), 5, new THREE.Vector3(0, -1, 0), 3, 0xff9040, 0.3); }
    if (this.heliSfx) this.heliSfx.set(Math.hypot(h.position.x - P.x, h.position.z - P.z), h.position.y);
    const g = this.world.heightAt(h.position.x, h.position.z);
    if (h.position.y < g + 1.1) {
      h.position.y = g + 1.1; h.rotation.z = 0.5; h.rotorSpeed = 0;
      if (this.vehicles.blast) { this.vehicles.blast(h.position.x, g + 1, h.position.z, 1.8); setTimeout(() => this.vehicles.blast && this.vehicles.blast(h.position.x + 1.5, g + 1, h.position.z - 1, 1.1), 260); }
      if (this.heliSfx) { this.heliSfx.stop(); this.heliSfx = null; }
      // it hits, bounces, rolls on: a wreck with its own momentum (tickWreck), not a prop stuck in the road
      const ra = Math.random() * 6.283;
      if (this.wreck) { const o = this.wreck.h; this.disposeObj(o); if (o.userData && o.userData.spotlight) { this.disposeObj(o.userData.spotlight.beam); this.disposeObj(o.userData.spotlight.spot); } }
      this.wreck = { h, t: 150, vx: (k.vx || 0) * 1.4 + Math.cos(ra) * 2, vz: (k.vz || 0) * 1.4 + Math.sin(ra) * 2, vy: 3 + Math.random() * 2.5, spin: k.spin * 0.6,
        rollV: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2.5), pitchV: (Math.random() - 0.5) * 2, smokeT: 0, hitT: 0 };
      h.crash = null; this.heli = null;
      this.heliWaitNext = 30;
    }
  }

  tickWreck(dt) {
    const w = this.wreck; if (!w) return;
    const h = w.h, p = h.position, P = this.player.pos;
    w.t -= dt; w.hitT -= dt;
    if (this.fx && Math.random() < dt * (w.t > 110 ? 10 : 4)) this.fx.puff(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2)), new THREE.Vector3(0, 2.2, 0), 2, 2.5, w.t > 120 && Math.random() < 0.4 ? 0xff7a30 : 0x2a2624, 0.55);
    // ballistic, tumbling
    w.vy -= 9.8 * dt; p.x += w.vx * dt; p.y += w.vy * dt; p.z += w.vz * dt;
    h.rotation.y += w.spin * dt; h.rotation.z += w.rollV * dt; h.rotation.x += w.pitchV * dt;
    const g = this.world.heightAt(p.x, p.z), sz = Math.abs(Math.sin(h.rotation.z)), rest = 1.1 * (1 - sz) + 0.95 * sz;
    if (p.y < g + rest) {
      const vin = -w.vy; p.y = g + rest;
      if (vin > 2.5) {   // a hard landing: scrape, sparks, a thump
        if (this.fx) this.fx.sparks(p.clone().setY(g + 0.2), 18, new THREE.Vector3(w.vx, 1, w.vz).normalize(), 4, 0xffc070, 0.5);
        if (this.sfx.crash) this.sfx.crash(Math.min(1, vin / 10) / (1 + Math.hypot(p.x - P.x, p.z - P.z) / 30));
        w.rollV += (Math.random() - 0.5) * vin * 0.5;
      }
      w.vy = vin > 1.5 ? vin * 0.28 : 0;
      // skids or side on the ground: friction, the spin dies off, it rocks onto skids, side or roof
      const sp = Math.hypot(w.vx, w.vz), dec = Math.min(sp, 5.5 * dt); if (sp > 1e-4) { w.vx -= w.vx / sp * dec; w.vz -= w.vz / sp * dec; }
      if (sp > 2.5 && this.fx && Math.random() < dt * 20) this.fx.sparks(p.clone().setY(g + 0.15), 3, new THREE.Vector3(-w.vx, 1, -w.vz).normalize(), 3, 0xffc070, 0.3);
      w.spin *= Math.exp(-2.6 * dt);
      const q = Math.PI / 2, tgt = Math.round(h.rotation.z / q) * q;
      w.rollV += (tgt - h.rotation.z) * 22 * dt; w.rollV *= Math.exp(-5 * dt);
      w.pitchV += -h.rotation.x * 16 * dt; w.pitchV *= Math.exp(-5 * dt);
    }
    // walls and buildings stop it
    _vA.copy(p); this.world.grid.resolve(_vA, 2.0, p.y - 0.6, 1.4, (o) => !!o.car);
    const mx = _vA.x - p.x, mz = _vA.z - p.z, ml = Math.hypot(mx, mz);
    if (ml > 1e-4) { const nx = mx / ml, nz = mz / ml, vn = w.vx * nx + w.vz * nz; if (vn < 0) { w.vx -= nx * vn * 1.35; w.vz -= nz * vn * 1.35; } p.x = _vA.x; p.z = _vA.z; }
    // cars shove it (and it shoves them): ram the wreck and it goes
    const V = this.vehicles;
    if (V && V.all) for (const c of V.all()) {
      if (c.hidden || !c.S) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = 2.2 + c.S.hw * 0.9;
      if (d > R || d < 1e-3 || Math.abs((c.y || 0) - p.y) > 3) continue;
      const nx = dx / d, nz = dz / d, cvx = c.vx !== undefined ? c.vx : Math.sin(c.a) * (c.speed || 0), cvz = c.vz !== undefined ? c.vz : Math.cos(c.a) * (c.speed || 0);
      const vrel = (cvx - w.vx) * nx + (cvz - w.vz) * nz, pen = R - d;
      p.x += nx * pen * 0.6; p.z += nz * pen * 0.6;
      if (vrel > 0) {
        w.vx += nx * vrel * 0.85; w.vz += nz * vrel * 0.85; w.spin += (Math.random() - 0.5) * vrel * 0.35; if (vrel > 6) w.vy = Math.max(w.vy, vrel * 0.18);
        if (c.vx !== undefined && !c.ai) { if (V.wake && c !== V.car) V.wake(c); c.vx -= nx * vrel * 0.4; c.vz -= nz * vrel * 0.4; }
        else if (c.speed !== undefined) c.speed *= 0.5;
        if (vrel > 2.5 && w.hitT <= 0) {
          w.hitT = 0.25;
          if (V.impactCar) V.impactCar(c, c.x + nx * c.S.hw, c.z + nz * c.S.hw, -nx, -nz, Math.min(14, vrel));
          if (this.fx) this.fx.sparks(new THREE.Vector3(c.x + nx * (d - 1.6), p.y, c.z + nz * (d - 1.6)), 14, new THREE.Vector3(nx, 0.6, nz), 3.5, 0xffc070, 0.4);
          if (c === V.car && this.rig) this.rig.shake = Math.max(this.rig.shake || 0, Math.min(1, vrel / 12));
        }
      }
    }
    // gone once it's long cold, or far behind you
    if (w.t <= 0 || Math.hypot(p.x - P.x, p.z - P.z) > 280) {
      this.disposeObj(w.h);
      if (w.h.userData && w.h.userData.spotlight) { this.disposeObj(w.h.userData.spotlight.beam); this.disposeObj(w.h.userData.spotlight.spot); }
      this.wreck = null;
    }
  }
  // a blast near the wreck throws it
  blastWreck(x, y, z, size) {
    const w = this.wreck; if (!w) return;
    const p = w.h.position, d = Math.hypot(p.x - x, p.z - z); if (d > 11 * size) return;
    const k = 1 - d / (11 * size), nx = (p.x - x) / (d || 1), nz = (p.z - z) / (d || 1);
    w.vx += nx * 11 * k; w.vz += nz * 11 * k; w.vy = Math.max(w.vy, 3 + 7 * k);
    w.rollV += (Math.random() - 0.5) * 8 * k; w.pitchV += (Math.random() - 0.5) * 4 * k; w.spin += (Math.random() - 0.5) * 4 * k; w.t = Math.max(w.t, 60);
  }

  snapToLane(c) {
    let best = null, bd = Infinity;
    for (const l of this.traffic.lanes) for (let i = 0; i < l.pts.length; i += 2) { const p = l.pts[i], d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = { l, s: l.cum[i] }; } }
    if (best) { c.w = best.l; c.s = best.s; c.next = null; c.go = false; c.wait = 0; }
  }

  // radar blips: patrols, pursuing/searching units + vision cones, heli + searchlight pool, roadblocks, witnesses
  blips() {
    const out = [];
    const showSearchCones = this.level > 0 && !this.seen;
    const visMul = showSearchCones && !this.carKnown && !this.armed() ? 0.58 : 1.0;
    // ambient patrol cruisers (with subtle blue vision cones)
    for (const c of this.patrols) {
      if (c.active && c.cop && c.patrol) {
        out.push({ x: c.x, z: c.z, patrol: true, investigate: !!c.investigate, cone: { yaw: c.a, fov: 0.78, range: 52, patrol: true } });
      }
    }
    // active witnesses calling 911
    if (this.peds && this.peds.peds) {
      for (const pd of this.peds.peds) {
        if (pd.calling && !pd.dead && pd.h && pd.h.group.visible) {
          out.push({ x: pd.h.group.position.x, z: pd.h.group.position.z, witness: true });
        }
      }
    }
    if (!this.level) return out;
    for (const sp of this.strips) out.push({ x: sp.x, z: sp.z, roadblock: true });
    for (const u of this.units) {
      if (!u.car.active || (!u.car.pursue && !u.perim)) continue;
      const b = { x: u.car.x, z: u.car.z, cop: true, swat: !!u.swat, state: u.perim ? "contain" : this.seen ? "pursue" : "search" };
      if (u.perim && u.parked) { b.cone = { yaw: u.car.a, fov: 0.85, range: 70 * visMul * this.lightMul(), perim: true }; out.push(b); continue; }
      if (showSearchCones) b.cone = { yaw: u.car.a, fov: 0.85, range: 70 * visMul };
      out.push(b);
    }
    for (const pd of this.cops) {
      if (pd.active !== "foot" || pd.dead || pd.incap) continue;
      const b = { x: pd.h.group.position.x, z: pd.h.group.position.z, cop: true, foot: true, swat: !!pd.swat };
      if (showSearchCones) b.cone = { yaw: pd.h.group.rotation.y, fov: 1.0, range: 52 * visMul };
      out.push(b);
    }
    if (this.heli && this.heli.visible) {
      const sp = this.heli.userData.spotlight;
      const b = { x: this.heli.position.x, z: this.heli.position.z, cop: true, heli: true };
      if (sp && sp.beam.visible) b.spot = { x: sp.hitPos.x, z: sp.hitPos.z, r: 8.5 };
      out.push(b);
    }
    return out;
  }
}

// (STATION is found on the nearest pavement at respawn; lanePoint is used by Life)
void lanePoint;
