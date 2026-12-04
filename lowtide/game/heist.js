/* Keys Federal: a bank you can rob whenever you like, no mission, no setup screen.

   Open 8 AM to 6 PM (tellers, the manager, a guard by the door, a few customers); after hours it's locked,
   with one night guard in the security room and the cameras on. How you get in, who sees you and whether an
   alarm goes off decide how the escape plays:

   - Suspicion: staff, the guard and the cameras fill a meter when they see something wrong (a gun out, you
     behind the counter or in a staff room during the day, a body, anything at all after hours). Full = they react:
     the guard draws (and radios it in if you don't put him down), tellers reach for the silent alarm.
   - Silent alarm: police roll up with no sirens and hold a ring round the bank. No stars until one sees you leave.
   - Loud (the guard gets on the radio, shots, the panel times out at night): the klaxon, 3 stars, 4 after a kill.
   - Unseen: walk out with 0 stars. It's found a few minutes later and called in as a cold case at the bank.
   - Cameras: shoot them out, or wipe the feed in the security room. Seen unmasked = police know your face
     today. A mask (Hardware or the Surf Shop) goes on by itself inside the bank once you're up to something.
   - Loot: teller drawers, and the vault carts behind the time-locked door (the manager's keycard: lift it,
     take it at gunpoint, or off him; after hours, drill the lock). The cash rides in a bag (no sprinting) and
     only pays out when you get it home. Busted or dead with it, it's gone.
   - After a job the bank stays shut for a day (shutters; the staff door still works) and reopens with
     its guard on edge. */
import * as THREE from "three";
import { findBones, wpos } from "./rig.js?v=dev";
import { pistolModel } from "./weapons.js?v=dev";
const _gA = new THREE.Vector3(), _gB = new THREE.Vector3(), _gZ = new THREE.Vector3(0, 0, 1), _gD = new THREE.Vector3();

const OPEN = 8 * 60, CLOSE = 18 * 60, SHUT_MS = 48 * 60 * 1000, KEY = "lowtide_heist";
const rnd = (a, b) => a + Math.random() * (b - a), pick = (L) => L[(Math.random() * L.length) | 0];
const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
const SAY = {
  guard: ["Security! Drop the weapon!", "Hey! Hands where I can see them!", "Don't you move!"],
  guardUp: ["Okay, okay! I'm not paid enough for this!", "Easy! I'm putting it down!"],
  manager: ["Please! Take the card, take it! The vault's in the back!", "The keycard, here, just don't shoot!"],
  teller: ["Please don't hurt anyone!", "Okay, okay, I'm not moving!", "I have kids, please!"],
  customer: ["Oh my God!", "Everybody down!", "Please, please..."],
  lift: ["Didn't feel a thing.", ""],
  drill: ["The drill's loud. Keep an eye out."]
};

function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }

export class Heist {
  constructor(o) {
    Object.assign(this, o);   // interiors, police, player, hud, sfx, scene, world, arsenal, life, input, getClock(), say(text, pd), root
    this.st = load();
    this.bag = 0; this.keycard = false; this.job = null; this.room = null; this.leftAt = -1e9;
    this.mask = { on: false, offT: 0 };
    this.hold = null; this.dt = 0; this.cold = null; this.powerCut = false;
    this.ui();
    this.maskMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.27, 0.24), new THREE.MeshLambertMaterial({ color: 0x1a1a1e }));
    this.maskMesh.visible = false; this.scene.add(this.maskMesh);
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ hitAt: this.st.hitAt || 0, hits: this.st.hits || 0, mask: !!this.st.mask })); } catch (e) { /* */ } }
  get hasMask() { return !!this.st.mask; }
  buyMask() { this.st.mask = true; this.save(); }
  shut() { return !!this.st.hitAt && Date.now() - this.st.hitAt < SHUT_MS; }
  closedText() { return this.shut() ? "Keys Federal: shuttered after the robbery" : "Keys Federal: closed, opens 8 AM"; }
  isOpen() { const m = this.getClock ? this.getClock() : 12 * 60; return m >= OPEN && m < CLOSE && !this.shut(); }
  hot() { return this.bag > 0 || this.mask.on || performance.now() - this.leftAt < 60000; }

  /* ---------- the on-screen meter ---------- */
  ui() {
    const el = this.el = document.createElement("div");
    el.style.cssText = "position:fixed;left:50%;top:64px;transform:translateX(-50%);min-width:230px;padding:7px 12px 9px;background:rgba(10,14,22,.82);border:1px solid rgba(255,255,255,.2);color:#f7f2ea;font:700 12px/1.25 Archivo,sans-serif;letter-spacing:.08em;text-transform:uppercase;pointer-events:none;z-index:18;display:none;text-align:center";
    el.innerHTML = '<div class="hz-t"></div><div style="height:6px;margin-top:6px;background:rgba(255,255,255,.14)"><i style="display:block;height:100%;width:0;background:#ffd23a"></i></div><div class="hz-s" style="margin-top:5px;font-weight:600;color:#cfd6e0"></div>';
    this.elT = el.querySelector(".hz-t"); this.elBar = el.querySelector("i"); this.elS = el.querySelector(".hz-s");
    (this.root || document.body).appendChild(el);
  }
  showUI(title, k, sub, col) {
    if (!title) { if (this.uiOn) { this.el.style.display = "none"; this.uiOn = false; } return; }
    if (!this.uiOn) { this.el.style.display = "block"; this.uiOn = true; }
    if (this._t !== title) this.elT.textContent = this._t = title;
    if (this._s !== sub) this.elS.textContent = this._s = sub || "";
    this.elBar.parentElement.style.display = k == null ? "none" : "block";
    if (k != null) { this.elBar.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + "%"; this.elBar.style.background = col || "#ffd23a"; }
  }

  /* ---------- in and out ---------- */
  onEnter(I) {
    if (I && I.e && I.e.home && this.bag > 0) {   // home with the bag: now it's money
      const n = this.bag; this.bag = 0; if (this.player) this.player.bag = false;
      this.hud.addCash(n); this.hud.subtitle("Stashed the bag at home: +" + money(n), { priority: true });
      if (this.sfx.cash) this.sfx.cash();
    }
  }
  entered(I) {
    const SB = I.bank; if (!SB) return;
    const ox = I.ox, oz = I.oz, W = (x, z, y = 0) => new THREE.Vector3(ox + x, y, oz + z);
    const night = !this.isOpen();
    const R = this.room = {
      I, night, meter: 0, cams: [], drawers: SB.drawers.map(([x, z]) => ({ p: W(x, z, 1.1), cash: night ? 0 : Math.round(rnd(300, 700)), taken: false })),
      carts: SB.carts.map(([x, z]) => ({ p: W(x, z, 0.6), cash: Math.round(rnd(3000, 7000)), taken: false })),
      vault: { state: "shut", t: 0, open: 0, pad: W(SB.vault.pad[0], SB.vault.pad[1], 1.3) },
      desk: W(SB.sec.desk[0], SB.sec.desk[1] - 0.4, 1.0), back: W(SB.back[0], SB.back[1], 1.0), panel: W(SB.panel[0], SB.panel[1], 1.3),
      feedCut: this.powerCut, panelT: 0, meshes: [], solids: [], seenBy: null, shotsSeen: I.lastCrimeT || 0
    };
    // the vault door: a live steel slab in the gap, solid until it swings
    const vg = new THREE.Group(), steel = new THREE.MeshLambertMaterial({ color: 0x8a9098 }), dark = new THREE.MeshLambertMaterial({ color: 0x3a3e44 });
    const gw = SB.vault.g1 - SB.vault.g0;
    vg.add(new THREE.Mesh(new THREE.BoxGeometry(gw, 2.38, 0.34).translate(gw / 2, 1.19, 0.15), steel));
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 12), dark); wheel.position.set(gw / 2, 1.25, -0.04); vg.add(wheel);
    for (const y of [0.5, 2.0]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), dark); h.position.set(0.02, y, 0.15); vg.add(h); }
    vg.position.set(ox + SB.vault.g0, 0, oz + SB.vault.z - 0.02);
    this.scene.add(vg); R.meshes.push(vg); R.vault.g = vg;
    R.vault.solid = this.world.grid.box(ox + SB.vault.g0, oz + SB.vault.z, ox + SB.vault.g1, oz + SB.vault.z + 0.3, 2.6);
    // the cameras: a box and a lens on a short arm, a red light when they're live
    const camMat = new THREE.MeshLambertMaterial({ color: 0xd8d8dc }), led = new THREE.MeshBasicMaterial({ color: 0xff2a2a }), off = new THREE.MeshBasicMaterial({ color: 0x302020 });
    for (const [x, y, z, yaw] of SB.cams) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.32).translate(0, 0, 0.1), camMat));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8).rotateX(Math.PI / 2).translate(0, 0, 0.28), dark));
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.02).translate(0.05, 0.05, 0.27), R.feedCut ? off : led); g.add(l);
      g.position.set(ox + x, y, oz + z); g.rotation.set(0.42, yaw, 0, "YXZ");
      this.scene.add(g); R.meshes.push(g);
      R.cams.push({ g, l, off, p: g.position.clone(), yaw, alive: true });
    }
    // after hours, in by the staff door: you start at the back, and the alarm panel's counting down unless the power's cut
    if (this.entryBack) {
      this.entryBack = false;
      const P = this.player; P.pos.set(R.back.x, 0, R.back.z - 0.4); P.yaw = Math.PI; if (this.interiors.rig) this.interiors.rig.yaw = 0;
      this.startJob();
      if (!this.powerCut) { R.panelT = 15; this.hud.subtitle("The alarm panel's beeping. Bypass it before it trips.", { priority: true }); }
    }
    if (night) for (const pd of this.interiors.people) if (pd.bankRole === "guard") { const g = SB.sec; pd.h.group.position.set(ox + g.desk[0] - 1.0, 0, oz + g.desk[1] - 0.6); pd.h.group.rotation.y = 0; }
  }
  startJob() { if (!this.job) this.job = { seen: false, silent: false, loud: false, faceSeen: false, loot: 0, killed: false }; }
  clearRoom() {
    const R = this.room; if (!R) return;
    for (const m of R.meshes) { this.scene.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    if (R.vault.solid) this.world.grid.remove(R.vault.solid);
    this.room = null; this.hold = null; this.showUI(null);
  }
  left(out) {
    const J = this.job; this.job = null; this.keycard = false;
    if (!J) return;
    this.leftAt = performance.now();
    const P = this.police, at = { x: out.x, z: out.z };
    if (J.loot > 0) { this.st.hitAt = Date.now(); this.st.hits = (this.st.hits || 0) + 1; this.save(); }
    if (J.faceSeen && P) P.knowFace();
    if (!P) return;
    if (P.level > 0 || J.loud) { if (J.killed && P.level < 4) P.setLevel(4); return; }   // the alarm's already brought them
    if (J.silent) { P.silentAlarm(at, () => this.hot()); this.hud.tip("Quiet out here. Too quiet.", 3000); return; }
    if (J.loot > 0 || J.seen) this.cold = { t: rnd(120, 240), at };
  }

  /* ---------- inside: who sees what ---------- */
  people() { return this.interiors.people.filter((pd) => pd.bankRole || !pd.breachCop); }
  zoneOf(P) {   // "lobby" | "staff" | "vault" | "sec"
    const I = this.room.I, SB = I.bank, x = P.x - I.ox, z = P.z - I.oz;
    if (z > SB.vault.z && x < SB.vault.x1) return "vault";
    if (z > SB.sec.z && x > SB.sec.x0) return "sec";
    if (z > SB.counterZ + 0.05) return "staff";
    return "lobby";
  }
  gunOut() { const A = this.arsenal; return !!(A && A.weapon && !A.weapon.melee && A.aim > 0.3); }
  wrong(P) {
    const R = this.room, z = this.zoneOf(P);
    if (R.night || this.gunOut()) return 1;
    if (z !== "lobby") return 0.9;
    if (this.interiors.people.some((pd) => (pd.dead || pd.incap) && Math.hypot(pd.h.group.position.x - P.x, pd.h.group.position.z - P.z) < 6)) return 0.8;
    if (this.mask.on) return 0.45;
    return 0;
  }
  sees(from, yaw, P, range, cosHalf) {
    const dx = P.x - from.x, dz = P.z - from.z, d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 2.2 && (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d < cosHalf) return false;
    return this.world.grid.hit(new THREE.Vector3(from.x, from.y || 1.55, from.z), new THREE.Vector3(P.x, 1.25, P.z)).t >= 0.97;
  }

  // the guards' sidearms: on the right hip, in the hand once they draw
  guardGuns() {
    const R = this.room, P = this.player.pos;
    for (const pd of this.interiors.people) {
      if (pd.bankRole !== "guard") continue;
      let G = pd.bankGun;
      if (!G) { G = pd.bankGun = pistolModel(); G.scale.setScalar(1.3); this.scene.add(G); R.meshes.push(G); }
      const B = pd.bankB || (pd.bankB = findBones(pd.h.group));
      G.visible = !!B && pd.h.group.visible && !pd.dead;
      if (!G.visible) continue;
      if (pd.armed && !pd.surrender && !pd.incap) {
        // in the right hand, at you (watch mode holds the aim pose)
        pd.mode = "watch";
        wpos(B.armR[2], _gA); _gD.set(P.x, P.y + 1.2, P.z).sub(_gA).normalize();
        G.quaternion.setFromUnitVectors(_gZ, _gD); G.position.copy(_gA).addScaledVector(_gD, 0.05);
      } else {
        // holstered: barrel down at the right hip
        wpos(B.hips, _gA); const yaw = pd.h.group.rotation.y, rx = -Math.cos(yaw), rz = Math.sin(yaw);
        G.position.set(_gA.x + rx * 0.19, _gA.y - 0.08, _gA.z + rz * 0.19);
        G.rotation.set(Math.PI / 2, yaw, 0, "YXZ");
      }
    }
  }
  tick(dt, ctx) {
    const R = this.room; if (!R) return false;
    this.dt = dt;
    const I = R.I, P = this.player.pos, now = performance.now() / 1000;
    this.guardGuns();
    const ppl = this.interiors.people.filter((pd) => !pd.breachCop);
    const live = (pd) => !pd.dead && !pd.incap && !(pd.down > 0);
    const role = (r) => ppl.filter((pd) => pd.bankRole === r && live(pd));
    // anything shady starts the job
    const w = this.wrong(P);
    if (w && !this.job) this.startJob();
    const J = this.job;
    // mask: on once you're up to something in here (and you own one)
    if (J && this.hasMask && !this.mask.on) { this.mask.on = true; this.hud.tip("Mask on.", 1500); }

    // aiming at people: they put their hands up; a teller you're covering can't reach the alarm
    if (ctx.aimingGun) {
      for (const pd of ppl) {
        if (!live(pd) || pd.armed) continue;
        const g = pd.h.group.position, dx = g.x - P.x, dz = g.z - P.z, d = Math.hypot(dx, dz);
        if (d > 11 || (ctx.look.x * dx + ctx.look.z * dz) / d < 0.86) continue;
        if (!pd.surrender) {
          pd.surrender = true;
          if (this.say) this.say(pd.bankRole === "guard" ? pick(SAY.guardUp) : pd.bankRole === "teller" ? pick(SAY.teller) : pd.bankRole === "manager" ? "Okay! Okay!" : pick(SAY.customer), pd);
        }
        pd.coveredT = 2.5;
        if (pd.bankRole === "manager" && !this.keycard && (pd.handT = (pd.handT || 0) + dt) > 2.5) {
          this.keycard = true; if (this.say) this.say(pick(SAY.manager), pd); this.hud.tip("You've got the vault keycard.", 2500);
        }
      }
    }
    for (const pd of ppl) if (pd.coveredT > 0) pd.coveredT -= dt;

    // the suspicion meter (5 Hz): people first, then the cameras
    if ((R.lookT = (R.lookT || 0) - dt) <= 0) {
      R.lookT = 0.2;
      let fill = 0;
      if (w) {
        for (const pd of ppl) {
          if (!live(pd)) continue;
          const g = pd.h.group.position;
          if (this.sees({ x: g.x, y: 1.55, z: g.z }, pd.h.group.rotation.y, P, R.night ? 16 : 14, 0.35)) fill += 0.5;
        }
        fill = Math.min(1.2, fill);
        if (!R.feedCut) for (const c of R.cams) if (c.alive && this.sees({ x: c.p.x, y: c.p.y - 0.2, z: c.p.z }, c.yaw, P, 16, 0.5)) { fill += 0.22; if (!this.mask.on && J) J.faceSeen = true; }
      }
      R.meter = fill > 0 ? Math.min(1, R.meter + fill * w * 0.2) : Math.max(0, R.meter - 0.1 * 0.2);
      if (R.meter >= 1 && J && !J.seen) this.react(role);
    }
    // shots or a body in here: that's loud whoever saw it (unless nobody's left standing to call it)
    if (I.lastCrimeT && I.lastCrimeT !== R.shotsSeen) {
      R.shotsSeen = I.lastCrimeT; this.startJob();
      if (I.crimeKind === "murder" || I.crimeKind === "copkill") this.job.killed = true;
      if (I.crimeKind === "assault") R.meter = Math.min(1, R.meter + 0.35);   // a quiet takedown: only loud if someone sees it
      else if (ppl.some(live) && !this.job.loud) this.goLoud(null);
    }
    // the guard you didn't put down gets on the radio
    for (const g of role("guard")) if (g.armed && (g.radioT -= dt) <= 0 && !this.job.loud) { if (this.say) this.say("Dispatch, armed robbery at Keys Federal!", g); this.goLoud(g); }
    // tellers who saw it reach for the silent alarm, unless you're covering them
    for (const t of role("teller")) {
      if (t.alarmT == null || this.job.silent || this.job.loud) continue;
      if (t.coveredT > 0) { t.alarmT = Math.max(t.alarmT, 1.5); continue; }
      if ((t.alarmT -= dt) <= 0) { this.job.silent = true; this.hud.tip("A teller's hand dropped under the counter. Silent alarm.", 3500); }
    }
    // the vault's time lock / the drill
    const V = R.vault;
    if (V.state === "timelock" && (V.t -= dt) <= 0) this.openVault();
    if (V.state === "open" && V.open < 1) { V.open = Math.min(1, V.open + dt * 0.6); V.g.rotation.y = -V.open * 1.7; }
    // after hours: the panel by the staff door
    if (R.panelT > 0 && (R.panelT -= dt) <= 0) { this.hud.subtitle("The panel tripped. The alarm's going.", { priority: true }); this.goLoud(null); }
    // the HUD: the meter while it matters, the clocks when they run
    const sub = V.state === "timelock" ? "Vault time lock 0:" + String(Math.ceil(V.t)).padStart(2, "0") : R.panelT > 0 ? "Alarm panel 0:" + String(Math.ceil(R.panelT)).padStart(2, "0") : this.bag ? "Bag: " + money(this.bag) : R.feedCut ? "Cameras: off" : "";
    if (J || R.meter > 0.02) this.showUI(this.job && this.job.loud ? "Alarm" : this.job && (this.job.seen || this.job.silent) ? "Spotted" : "Suspicion", this.job && this.job.loud ? 1 : R.meter, sub, this.job && this.job.loud ? "#ff4a3a" : R.meter > 0.66 ? "#ff8a3a" : "#ffd23a");
    else this.showUI(null);
    this.panic = !!(J && (J.seen || J.loud || ppl.some((pd) => pd.surrender)));
    return this.panic;
  }
  react(role) {
    const J = this.job; J.seen = true;
    for (const g of role("guard")) {
      if (g.surrender && g.coveredT > 0) continue;   // you got the drop on him
      g.surrender = false; g.armed = true; g.fireT = 1.8; g.radioT = 3.0;
      if (this.say) this.say(pick(SAY.guard), g);
    }
    for (const t of role("teller")) t.alarmT = rnd(2.5, 5.5);
    for (const m of role("manager")) if (!m.surrender && this.say && Math.random() < 0.5) this.say("Stay calm, everyone!", m);
  }
  goLoud(caller) {
    const J = this.job; if (!J || J.loud) return;
    J.loud = true; J.seen = true;
    this.interiors.triggerBuildingAlarm("alarm", caller, J.killed ? 4 : 3);
  }
  openVault() {
    const V = this.room.vault; V.state = "open"; V.open = 0;
    if (V.solid) { this.world.grid.remove(V.solid); V.solid = null; }
    if (this.sfx.door) this.sfx.door();
    this.hud.tip("The vault's open.", 2000);
  }

  /* ---------- prompts: E to do it, or hold E ---------- */
  holdE(key, need, input, done) {
    if (!input.down || !input.down("KeyE")) { if (this.hold && this.hold.key === key) this.hold = null; return false; }
    if (!this.hold || this.hold.key !== key) this.hold = { key, t: 0 };
    this.hold.t += Math.min(0.1, this.dt || 0.016);
    if (this.hold.t >= need) { this.hold = null; done(); }
    return true;
  }
  prompt(input, camera) {
    if (!this.room) return this.outsidePrompt(input, camera);
    const R = this.room, P = this.player.pos, I = R.I, near = (v, r = 1.3) => Math.hypot(P.x - v.x, P.z - v.z) < r;
    const show = (v, name, k) => { this.interiors.showPrompt({ x: v.x, z: v.z, seat: true, name: k != null ? name + " " + Math.round(k * 100) + "%" : name }, camera); };
    const V = R.vault, zone = this.zoneOf(P);
    // after hours: the alarm panel
    if (R.panelT > 0 && near(R.panel, 1.6)) {
      show(R.panel, "Bypass the alarm panel (hold E)", this.hold && this.hold.key === "panel" ? this.hold.t / 4 : null);
      return this.holdE("panel", 4, input, () => { R.panelT = 0; this.hud.tip("Panel bypassed.", 1800); });
    }
    // the vault: keycard swipe (20 s time lock), or after hours, drill the lock
    if (V.state === "shut" && near(V.pad, 1.4)) {
      if (this.keycard) { show(V.pad, "Swipe the keycard (vault)"); if (input.hit("KeyE")) { this.startJob(); V.state = "timelock"; V.t = 20; if (this.sfx.click) this.sfx.click(); return true; } return false; }
      if (R.night) {
        show(V.pad, "Drill the vault lock (hold E)", this.hold && this.hold.key === "drill" ? this.hold.t / 25 : null);
        const r = this.holdE("drill", 25, input, () => this.openVault());
        if (r) { this.startJob(); for (const g of this.interiors.people) if (g.bankRole === "guard" && !g.dead && !g.incap && g.h.group.position.distanceTo(P) < 14) { g.h.group.rotation.y = Math.atan2(P.x - g.h.group.position.x, P.z - g.h.group.position.z); R.meter = Math.min(1, R.meter + 0.02); } }
        return r;
      }
      show(V.pad, "Vault: needs the manager's keycard"); return false;
    }
    // the carts in an open vault
    for (const c of R.carts) if (!c.taken && V.state === "open" && near(c.p, 1.3)) {
      show(c.p, "Grab the cash (hold E)", this.hold && this.hold.key === c ? this.hold.t / 3 : null);
      return this.holdE(c, 3, input, () => this.take(c));
    }
    // teller drawers, from behind the counter
    if (zone === "staff") for (const dw of R.drawers) if (!dw.taken && dw.cash > 0 && near(dw.p, 1.1)) {
      show(dw.p, "Empty the drawer");
      if (input.hit("KeyE")) { this.take(dw); return true; }
      return false;
    }
    // the keycard: lift it from behind, or off him
    if (!this.keycard) for (const pd of this.interiors.people) {
      if (pd.bankRole !== "manager") continue;
      const g = pd.h.group.position, d = Math.hypot(g.x - P.x, g.z - P.z);
      if (d > 1.3) continue;
      const down = pd.dead || pd.incap;
      const behind = Math.sin(pd.h.group.rotation.y) * (P.x - g.x) + Math.cos(pd.h.group.rotation.y) * (P.z - g.z) < 0;
      if (!down && !behind) continue;
      show(g, down ? "Take the keycard" : "Lift the keycard");
      if (input.hit("KeyE")) {
        this.keycard = true; this.startJob();
        if (!down) { R.meter = Math.min(1, R.meter + (R.meter > 0.3 ? 0.4 : 0.1)); this.hud.tip("Lifted the vault keycard.", 2200); }
        if (this.sfx.click) this.sfx.click(); return true;
      }
      return false;
    }
    // the security room: wipe the footage and kill the feed
    if (!R.feedCut && near(R.desk, 1.4)) {
      show(R.desk, "Wipe the cameras (hold E)", this.hold && this.hold.key === "feed" ? this.hold.t / 2.5 : null);
      return this.holdE("feed", 2.5, input, () => { this.cutFeed(); this.startJob(); if (this.job) this.job.faceSeen = false; this.hud.tip("Footage wiped. Cameras are dead.", 2200); });
    }
    // out the staff door
    if (near(R.back, 1.3)) {
      show(R.back, "Leave by the staff door");
      if (input.hit("KeyE")) { const out = this.backOut(I.e); if (out) { this.interiors.leaveVia = out; this.interiors.cut(() => { if (this.interiors.inside) this.interiors.leave(); }); } else this.hud.tip("It won't open from here.", 1500); return true; }
      return false;
    }
    return null;
  }
  cutFeed() { const R = this.room; if (!R) return; R.feedCut = true; for (const c of R.cams) c.l.material = c.off; }
  take(spot) {
    spot.taken = true; this.startJob();
    const n = spot.cash; spot.cash = 0; this.bag += n; this.job.loot += n;
    if (this.player) this.player.bag = true;
    if (this.sfx.cash) this.sfx.cash();
    this.hud.subtitle("Into the bag: +" + money(n) + " (" + money(this.bag) + " total). Get it home to get paid.");
  }

  /* ---------- outside: the staff door and the power box, after hours ---------- */
  bankDoor() { return this.interiors.list && this.interiors.list.find((e) => e.kind === "bank"); }
  framePt(e, u, v) { const f = e.frame; return { x: f.ox + f.tx * u + f.nx * v, z: f.oz + f.tz * u + f.nz * v }; }
  // a free spot behind the building (or round the side) for the staff door
  backOut(e) {
    if (!e || !e.frame) return null;
    if (this._back && this._back.e === e) return this._back.p;
    const W = e.u1 - e.u0, D = e.depth, tries = [[W / 2, D + 1.6], [-1.6, D - 2], [W + 1.6, D - 2], [W / 2, D + 3.2]];
    let p = null;
    for (const [u, v] of tries) {
      const q = this.framePt(e, u, v), q0 = { ...q };
      this.world.grid.resolve(q, 0.4, (this.interiors.heightAt0 ? this.interiors.heightAt0(q.x, q.z) : 0) + 0.2, 1.6);
      if (Math.hypot(q.x - q0.x, q.z - q0.z) < 0.3 && (this.interiors.heightAt0 ? this.interiors.heightAt0(q.x, q.z) : 0) > -0.3) { p = { x: q.x, z: q.z, yaw: Math.atan2(q.x - this.framePt(e, W / 2, D / 2).x, q.z - this.framePt(e, W / 2, D / 2).z) }; break; }
    }
    this._back = { e, p }; return p;
  }
  outsidePrompt(input, camera) {
    if (this.interiors.inside || this.isOpen() && !this.shut()) return null;
    const e = this.bankDoor(); if (!e) return null;
    const back = this.backOut(e); if (!back) return null;
    const P = this.player.pos, show = (v, name, k) => this.interiors.showPrompt({ x: v.x, z: v.z, name: k != null ? name + " " + Math.round(k * 100) + "%" : name }, camera);
    if (!this.powerCut) {
      const box = this.framePt(e, (e.u1 - e.u0) / 2 + 2.2, e.depth + 0.9);
      if (Math.hypot(P.x - box.x, P.z - box.z) < 1.4) {
        show(box, "Cut the bank's power (hold E)", this.hold && this.hold.key === "power" ? this.hold.t / 3 : null);
        return this.holdE("power", 3, input, () => { this.powerCut = true; this.hud.tip("Power's out at Keys Federal: no alarm panel, no cameras.", 3000); });
      }
    }
    if (Math.hypot(P.x - back.x, P.z - back.z) < 1.5) {
      if (this.police && this.police.wanted) { show(back, "Not with the cops on you"); return false; }
      show(back, "Pry the staff door (hold E)", this.hold && this.hold.key === "pry" ? this.hold.t / 5 : null);
      return this.holdE("pry", 5, input, () => { this.entryBack = true; this.interiors.cut(() => { if (!this.interiors.inside) this.interiors.enter(e); }); });
    }
    return null;
  }

  /* ---------- every frame, in or out ---------- */
  update(dt) {
    this.dt = dt;
    const L = this.life;
    if (L && (L.dead || L.busted) && this.bag > 0) { this.hud.subtitle("The bag's gone.", { priority: true }); this.bag = 0; if (this.player) this.player.bag = false; }
    if (this.cold && (this.cold.t -= dt) <= 0) { const c = this.cold; this.cold = null; if (this.police && this.police.level === 0) this.police.coldCase(c.at); }
    if (this.powerCut && this.isOpen()) this.powerCut = false;   // fixed by morning
    // the mask comes off a minute after you're out (or the moment you're home)
    if (this.mask.on && !this.room) { this.mask.offT += dt; if (this.mask.offT > 60 && !(this.police && this.police.level > 0)) { this.mask.on = false; this.mask.offT = 0; } }
    else this.mask.offT = 0;
    const m = this.maskMesh, mdl = this.player && this.player.model;
    m.visible = !!(this.mask.on && mdl && mdl.visible);
    if (m.visible) {
      const B = this._B || (this._B = findBones(mdl));
      if (B && B.head) { wpos(B.head, m.position); m.position.y += 0.1; m.rotation.set(0, this.player.yaw, 0); }
      else m.visible = false;
    }
    if (!this.room) this.showUI(this.bag > 0 ? "Bag" : null, null, this.bag > 0 ? money(this.bag) + " · get it home" : "");
  }
  // the cameras can be shot out
  targets() {
    const R = this.room; if (!R) return [];
    return R.cams.filter((c) => c.alive).map((c) => ({ c: c.p, r: 0.28, hit: () => { c.alive = false; c.l.material = c.off; c.g.rotation.x = 1.2; } }));
  }
}
