/* Mental State (Honor) System:
   Tracks the player's psychological composure from -100 (Fractured) to +100 (Lucid),
   deliberately difficult to push to extremes so it genuinely reflects sustained behavior.
   Features:
   - Spring-damped on-brand HUD meter, micro-tip notifications, and escalating horror SFX
   - Dynamic crime memory, agitation, passive composure recovery, and spree tracking
   - Progressive psychological visuals (vignette, cold desaturation, chromatic glitch pulses)
   - Contextual creepy eSpeak hallucination voices panned in stereo
   - Pooled 3D shadow apparitions that appear in peripheral vision and vanish when looked at */
import * as THREE from "three";

const STORAGE_KEY = "lowtide_mental";
const MEM_KEY = "lowtide_mental_mem";

const TIERS = [
  { min: 60,   label: "Lucid",     color: "#5eead4", accent: "rgba(94,234,212,.55)" },
  { min: 20,   label: "Composed",  color: "#9fd8d2", accent: "rgba(159,216,210,.45)" },
  { min: -19,  label: "Steady",    color: "#e6dfd3", accent: "rgba(230,223,211,.35)" },
  { min: -49,  label: "Frayed",    color: "#e09f56", accent: "rgba(224,159,86,.45)" },
  { min: -79,  label: "Unstable",  color: "#d94a4a", accent: "rgba(217,74,74,.55)" },
  { min: -100, label: "Fractured", color: "#b51824", accent: "rgba(181,24,36,.75)" }
];

const LINES_PARANOIA = [
  "Behind you.",
  "Did you hear that?",
  "Someone is watching.",
  "Turn around.",
  "Do not look back.",
  "You are not alone."
];

const LINES_INNOCENT = [
  "Why did you do it?",
  "I did not even know you.",
  "You did not have to shoot.",
  "Look at what you did.",
  "I had nowhere to run.",
  "We were just walking home."
];

const LINES_GORE = [
  "Put me back together.",
  "Where are my hands?",
  "You kept cutting.",
  "It still hurts.",
  "I cannot feel my face."
];

const LINES_STOWED = [
  "Let me out of the trunk.",
  "It is so dark in here.",
  "Do not close the lid.",
  "I can still breathe."
];

const LINES_HELPLESS = [
  "I was already down.",
  "My hands were up.",
  "You looked right at me.",
  "I begged you to stop."
];

const LINES_ROADKILL = [
  "You did not even brake.",
  "Under the wheels.",
  "You never looked back."
];

const LINES_FRACTURED = [
  "They all know what you are.",
  "Your hands will not come clean.",
  "Do it again.",
  "We are still right behind you.",
  "Nobody is coming to save them.",
  "Listen to them."
];

const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function mentalTier(score) {
  for (const t of TIERS) if (score >= t.min) return t;
  return TIERS[TIERS.length - 1];
}

export class MentalState {
  constructor({ root, hud, sfx, rig, scene, world, player, camera, voice, peds, canvas } = {}) {
    this.root = root; this.hud = hud; this.sfx = sfx || {}; this.rig = rig;
    this.scene = scene || null; this.world = world || null; this.player = player || null;
    this.camera = camera || null; this.voice = voice || null; this.peds = peds || null;
    this.canvas = canvas || null;

    this.score = 0;
    try {
      const saved = parseFloat(localStorage.getItem(STORAGE_KEY));
      if (Number.isFinite(saved)) this.score = Math.max(-100, Math.min(100, saved));
    } catch (e) { /* private mode */ }

    this.mem = { innocents: 0, decaps: 0, dismembers: 0, stowed: 0, helpless: 0, roadkills: 0, headshots: 0 };
    try {
      const m = JSON.parse(localStorage.getItem(MEM_KEY) || "null");
      if (m && typeof m === "object") Object.assign(this.mem, m);
    } catch (e) { /* */ }

    this.shown = this.score;
    this.vel = 0;
    this.hideT = 0;
    this.raf = 0;
    this.lastT = 0;

    // Dynamic streak & agitation state
    this.headStreak = 0;
    this.lastHeadAt = -99;
    this.lastHeadPd = null;
    this.killSpree = 0;
    this.lastKillAt = -99;
    this.lastGorePd = null;
    this.lastGoreAt = -99;
    this.lastSoundAt = -99;
    this.lastViolenceAt = -99;
    this.agitation = 0;        // 0..1 temporary spike after violent acts
    this.calmAccum = 0;        // seconds of uninterrupted calm for slow passive steadying
    this.tipped = false;

    // Hallucination & visual state
    this._t = 0;
    this._voiceCd = 18;
    this._appCd = 24;
    this._lastLine = "";
    this._filterOn = false;
    this._app = null;          // lazy-built pooled 3D shadow apparition
    this._vFwd = new THREE.Vector3();
    this._vRight = new THREE.Vector3();
    this._vTo = new THREE.Vector3();

    this._buildDom();
  }

  _buildDom() {
    if (!this.root) return;
    // Persistent psychological vignette (activates only at deep negative mental states)
    const psyche = document.createElement("div");
    psyche.className = "mental-psyche";
    psyche.setAttribute("aria-hidden", "true");
    this.root.appendChild(psyche);
    this.psycheEl = psyche;

    // Dread edge vignette pulse (for severe/extreme acts)
    const dread = document.createElement("div");
    dread.className = "mental-dread";
    dread.setAttribute("aria-hidden", "true");
    this.root.appendChild(dread);
    this.dreadEl = dread;

    // Subtle ghostly peripheral whisper text (only at Unstable / Fractured when a voice speaks)
    const echo = document.createElement("div");
    echo.className = "mental-whisper-echo";
    echo.setAttribute("aria-hidden", "true");
    this.root.appendChild(echo);
    this.echoEl = echo;

    // On-brand top-right HUD widget placed right near the cash counter (.hud-tr)
    const tr = this.root.querySelector(".hud-tr") || this.root;
    const wrap = document.createElement("div");
    wrap.className = "mental-hud";
    wrap.setAttribute("aria-live", "polite");
    wrap.innerHTML =
      '<div class="mental-head">' +
        '<span class="mental-delta"></span>' +
        '<b class="mental-tier">Steady</b>' +
      '</div>' +
      '<div class="mental-bar">' +
        '<i class="mental-fill-low"></i>' +
        '<i class="mental-fill-high"></i>' +
        '<i class="mental-ticks"></i>' +
        '<i class="mental-mid"></i>' +
        '<i class="mental-trail"></i>' +
        '<i class="mental-pin"></i>' +
      '</div>' +
      '<div class="mental-note"></div>';
    const cashWrap = tr.querySelector(".cash-wrap");
    if (cashWrap && cashWrap.nextSibling) tr.insertBefore(wrap, cashWrap.nextSibling);
    else tr.appendChild(wrap);
    this.el = wrap;
    this.noteEl = wrap.querySelector(".mental-note");
    this.trailEl = wrap.querySelector(".mental-trail");
    this.pinEl = wrap.querySelector(".mental-pin");
    this.fillLowEl = wrap.querySelector(".mental-fill-low");
    this.fillHighEl = wrap.querySelector(".mental-fill-high");
    this.tierEl = wrap.querySelector(".mental-tier");
    this.deltaEl = wrap.querySelector(".mental-delta");
    this._placePin(this.score);
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, this.score.toFixed(2));
      localStorage.setItem(MEM_KEY, JSON.stringify(this.mem));
    } catch (e) { /* */ }
  }

  _placePin(val) {
    if (!this.pinEl) return;
    const pct = ((val + 100) / 200) * 100;
    this.pinEl.style.left = pct.toFixed(3) + "%";
    if (this.fillLowEl) {
      const w = val < 0 ? Math.min(50, (-val / 100) * 50) : 0;
      this.fillLowEl.style.width = w.toFixed(3) + "%";
    }
    if (this.fillHighEl) {
      const w = val > 0 ? Math.min(50, (val / 100) * 50) : 0;
      this.fillHighEl.style.width = w.toFixed(3) + "%";
    }
  }

  getState() {
    const tier = mentalTier(this.score);
    return {
      score: Math.round(this.score),
      raw: this.score,
      label: tier.label,
      color: tier.color,
      pct: Math.max(0, Math.min(100, Math.round(((this.score + 100) / 200) * 100)))
    };
  }

  // apply a mental state shift with progressive extremity resistance, animation, and escalating horror SFX
  shift(delta, { reason = "", severity = 0, silent = false } = {}) {
    if (!delta) return;
    const prev = this.score;
    const extremity = Math.abs(this.score) / 100;
    const sameSide = (delta > 0 && this.score > 0) || (delta < 0 && this.score < 0);
    // Stronger resistance as you push deeper into either extreme so reaching Unstable/Fractured or Lucid takes sustained play
    const resist = sameSide ? Math.max(0.24, 1 - 0.72 * extremity * extremity) : 1;
    const scaled = delta * resist;
    this.score = Math.max(-100, Math.min(100, this.score + scaled));
    this._save();

    const isNeg = delta < 0;
    const nowSec = performance.now() / 1000;
    if (isNeg) {
      this.lastViolenceAt = nowSec;
      this.calmAccum = 0;
      this.agitation = Math.min(1, this.agitation + 0.14 + (severity || 1) * 0.11);
    } else {
      this.agitation = Math.max(0, this.agitation - 0.22);
    }

    if (silent) {
      this.shown = this.score;
      this._placePin(this.score);
      return;
    }

    const tier = mentalTier(this.score);

    // One-time subtle tip explaining the system
    if (!this.tipped && this.hud && this.hud.tipOnce) {
      this.tipped = true;
      this.hud.tipOnce("mental", "Your Mental State shifts with how you handle people. Restraint steadies it; brutality fractures it.");
    }

    // Audio impact (throttled slightly on rapid multi-pellet hits so screeches don't stack harshly)
    if (this.sfx && this.sfx.mental && (nowSec - this.lastSoundAt > (severity >= 3 ? 0.55 : 0.25))) {
      this.lastSoundAt = nowSec;
      this.sfx.mental(delta, severity, this.score);
    }

    // Physical/camera impact on severe/extreme acts
    if (isNeg && severity >= 3 && this.rig) {
      this.rig.shake = Math.max(this.rig.shake || 0, severity >= 4 ? 0.42 : 0.26);
    }

    // Dread edge vignette pulse for severe/extreme acts
    if (isNeg && severity >= 3 && this.dreadEl) {
      this.dreadEl.classList.remove("pulse", "extreme");
      void this.dreadEl.offsetWidth;
      this.dreadEl.classList.add("pulse");
      if (severity >= 4) this.dreadEl.classList.add("extreme");
    }

    if (!this.el) return;
    this.el.classList.remove("pos", "neg", "sev3", "sev4", "bump");
    void this.el.offsetWidth;
    this.el.classList.add("on", "bump", isNeg ? "neg" : "pos");
    if (isNeg && severity >= 3) this.el.classList.add("sev3");
    if (isNeg && severity >= 4) this.el.classList.add("sev4");
    this.el.style.setProperty("--m-col", tier.color);
    this.el.style.setProperty("--m-glow", tier.accent);

    if (this.noteEl) this.noteEl.textContent = reason;
    if (this.tierEl) { this.tierEl.textContent = tier.label; this.tierEl.style.color = tier.color; }
    if (this.deltaEl) {
      const arrows = Math.min(3, Math.max(1, severity || 1));
      this.deltaEl.textContent = isNeg ? "\u25BC".repeat(arrows) : "\u25B2";
      this.deltaEl.style.color = isNeg ? "#FF6B6B" : "#7CE3A1";
    }

    // Sharp delta sweep bar spanning from previous value to target value
    if (this.trailEl) {
      const p0 = ((prev + 100) / 200) * 100;
      const p1 = ((this.score + 100) / 200) * 100;
      this.trailEl.style.left = Math.min(p0, p1).toFixed(3) + "%";
      this.trailEl.style.width = Math.max(1.4, Math.abs(p1 - p0)).toFixed(3) + "%";
      this.trailEl.style.opacity = "1";
    }

    this.hideT = severity >= 3 ? 4.8 : 3.8;
    if (!this.raf) {
      this.lastT = performance.now();
      this.raf = requestAnimationFrame((now) => this._tick(now));
    }
  }

  _tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
    this.lastT = now;
    // Critically-damped spring toward target score
    const diff = this.score - this.shown;
    this.vel += diff * 120 * dt;
    this.vel *= Math.exp(-15 * dt);
    this.shown += this.vel * dt;
    if (Math.abs(diff) < 0.04 && Math.abs(this.vel) < 0.04) { this.shown = this.score; this.vel = 0; }
    this._placePin(this.shown);

    // Fade trail smoothly once pin catches up
    if (this.trailEl && Math.abs(diff) < 0.8) {
      const op = Math.max(0, (parseFloat(this.trailEl.style.opacity) || 0) - dt * 1.6);
      this.trailEl.style.opacity = op.toFixed(3);
    }

    this.hideT -= dt;
    if (this.hideT <= 0 && Math.abs(diff) < 0.1) {
      this.raf = 0;
      if (this.el) this.el.classList.remove("on", "sev3", "sev4");
      return;
    }
    this.raf = requestAnimationFrame((n) => this._tick(n));
  }

  /* ---- gameplay event hooks ---- */
  recordDisable(pd, kind) {
    if (!pd || pd.mentalCounted) return;
    pd.mentalCounted = true;
    this.shift(1.5, { reason: kind === "ko" ? "Restraint — knocked out, not killed" : "Restraint — disabled non-lethally", severity: 1 });
  }

  recordDefuse(pd) {
    if (!pd || pd.mentalDefused) return;
    pd.mentalDefused = true;
    this.shift(1.8, { reason: "De-escalated — talked them down", severity: 1 });
  }

  recordHeadshot(pd) {
    const now = performance.now() / 1000;
    if (now - this.lastHeadAt > 24) this.headStreak = 0;
    this.lastHeadAt = now;
    this.lastHeadPd = pd || null;
    this.headStreak++;
    this.mem.headshots++;
    if (this.headStreak === 3) {
      this.shift(-3.0, { reason: "Cold precision — 3 headshots in a row", severity: 1 });
    } else if (this.headStreak >= 4) {
      this.shift(-2.5, { reason: `Unflinching — ${this.headStreak}x headshot streak`, severity: 2 });
    }
  }

  recordGore(pd, kind, hackCount = 1) {
    this.lastGorePd = pd || null;
    this.lastGoreAt = performance.now() / 1000;
    if (kind === "shotgun_decap") {
      this.mem.decaps++;
      this.shift(-6.5, { reason: "Brutal — head blown clean off", severity: 3 });
    } else if (kind === "blade_decap") {
      this.mem.decaps++;
      this.shift(-5.8, { reason: "Vicious — decapitation", severity: 3 });
    } else if (kind === "torso_bisect") {
      this.mem.dismembers++;
      this.shift(-9.5, { reason: "Unhinged — body cleaved in two", severity: 4 });
    } else if (kind === "limb_sever") {
      this.mem.dismembers++;
      if (hackCount <= 1) this.shift(-3.5, { reason: "Cruel — limb severed", severity: 2 });
      else if (hackCount === 2) this.shift(-7.0, { reason: "Butchery — dismembering a body", severity: 3 });
      else this.shift(-10.5, { reason: "Sadistic — hacking a body to pieces", severity: 4 });
    } else if (kind === "corpse_hack") {
      this.mem.dismembers++;
      if (hackCount >= 2) this.shift(-8.5, { reason: "Deranged — mutilating the remains", severity: 4 });
    }
  }

  recordKill(pd, { hostile = false, helpless = false, car = false } = {}) {
    if (!pd) return;
    const now = performance.now() / 1000;
    if (now - this.lastKillAt > 30) this.killSpree = 0;

    if (!hostile) {
      this.killSpree++;
      this.lastKillAt = now;
      this.mem.innocents++;
      if (car) this.mem.roadkills++;
    }
    if (helpless) this.mem.helpless++;

    // Keep spree & memory updated without overwriting a simultaneous severe gore ding
    if (this.lastGorePd === pd && now - this.lastGoreAt < 0.2) { this._save(); return; }

    // Avoid double-popping on a 3x headshot streak unless the spree has escalated to Massacre+
    if (this.lastHeadPd === pd && now - this.lastHeadAt < 0.25 && this.headStreak >= 3 && this.killSpree < 4) {
      this._save();
      return;
    }

    if (!hostile && this.killSpree >= 5) {
      this.shift(-6.2, { reason: `Rampage — ${this.killSpree} innocents slaughtered`, severity: 4 });
      return;
    }
    if (!hostile && this.killSpree === 4) {
      this.shift(-4.8, { reason: "Massacre — 4 innocents dead", severity: 3 });
      return;
    }
    if (helpless) {
      this.shift(-3.8, { reason: "Merciless — executed the helpless", severity: 2 });
      return;
    }
    if (!hostile) {
      if (this.killSpree === 1) {
        this.shift(-1.4, { reason: car ? "Reckless — ran down an innocent" : "Cold — killed an innocent", severity: 1 });
      } else if (this.killSpree === 2) {
        this.shift(-2.0, { reason: car ? "Callous — vehicular slaughter" : "Ruthless — unprovoked killing", severity: 1 });
      } else if (this.killSpree === 3) {
        this.shift(-3.2, { reason: "Killing spree — 3 innocents dead", severity: 2 });
      }
    }
  }

  recordStow(kind) {
    this.mem.stowed++;
    if (kind === "body") this.shift(-1.2, { reason: "Calculated — body stowed in trunk", severity: 1 });
    else if (kind === "part") this.shift(-0.8, { reason: "Cold — remains stowed in trunk", severity: 1 });
  }

  /* ---- dynamic frame update: visuals, creepy hallucination voices, 3D shadow apparitions ---- */
  update(dt, { indoors = false, paused = false, inCar = false } = {}) {
    if (!dt || dt <= 0) return;
    this._t += dt;

    // 1. Decay temporary agitation and allow very slow passive steadying after long calm periods
    this.agitation = Math.max(0, this.agitation - dt * 0.028);
    const nowSec = performance.now() / 1000;
    if (!paused && nowSec - this.lastViolenceAt > 50 && this.score < -18) {
      this.calmAccum += dt;
      if (this.calmAccum >= 28) {
        this.calmAccum = 0;
        this.shift(0.35, { silent: true });
      }
    }

    // 2. Psychological intensity curves (gated high so they are NOT easy to reach!)
    //    Stage 1 (score <= -38): subtle peripheral vignette + rare distant whispers
    //    Stage 2 (score <= -58): 3D shadow apparitions + contextual creepy voices + chromatic/cold visual tint
    //    Stage 3 (score <= -80): intense fractured hallucinations + layered whispers + deeper visual dread
    const depth = Math.max(0, Math.min(1, (-this.score - 36) / 64)); // 0 above -36, 1 at -100
    const effDepth = Math.min(1, depth * (1 + this.agitation * 0.25));

    // Update persistent vignette & subtle canvas desaturation
    if (this.psycheEl) {
      if (effDepth > 0.01 && !paused) {
        const pulse = 0.85 + 0.15 * Math.sin(this._t * (1.2 + effDepth * 2.4));
        const op = Math.min(0.82, effDepth * 0.72 * pulse);
        this.psycheEl.style.opacity = op.toFixed(3);
      } else {
        this.psycheEl.style.opacity = "0";
      }
    }
    if (this.canvas) {
      if (this.score <= -45 && !paused) {
        const k = Math.max(0, Math.min(1, (-this.score - 45) / 55));
        const sat = (1 - k * 0.34).toFixed(3);
        const con = (1 + k * 0.11).toFixed(3);
        this.canvas.style.filter = `saturate(${sat}) contrast(${con})`;
        this._filterOn = true;
      } else if (this._filterOn) {
        this.canvas.style.filter = "";
        this._filterOn = false;
      }
    }

    if (paused) {
      this._hideApparition();
      return;
    }

    // 3. Update active 3D shadow apparition (or spawn one when deeply Unstable / Fractured)
    if (this._app && this._app.active) {
      this._updateApparition(dt, indoors || inCar);
    } else if (this.score <= -56 && !indoors && !inCar) {
      this._appCd -= dt * (1 + this.agitation * 0.55);
      if (this._appCd <= 0) {
        if (this._spawnApparition(effDepth)) {
          this._appCd = (this.score <= -80 ? 18 : 28) + Math.random() * 18;
        } else {
          this._appCd = 6;
        }
      }
    }

    // 4. Contextual creepy hallucination voices (only when score <= -38)
    if (this.score <= -38) {
      // Lingering near fresh bodies while unstable makes voices arrive slightly sooner
      const nearDead = this._nearCorpse();
      this._voiceCd -= dt * (1 + this.agitation * 0.45 + (nearDead ? 0.35 : 0));
      if (this._voiceCd <= 0) {
        this._triggerWhisper(effDepth, null);
        const base = this.score <= -80 ? 11 : this.score <= -58 ? 17 : 27;
        this._voiceCd = base + Math.random() * (base * 0.65);
      }
    }
  }

  _nearCorpse() {
    if (!this.peds || !this.peds.peds || !this.player) return false;
    const px = this.player.pos.x, pz = this.player.pos.z, list = this.peds.peds;
    for (let i = 0; i < list.length; i++) {
      const pd = list[i];
      if (!pd || !pd.dead || pd.stowedIn) continue;
      const g = pd.rag ? pd.rag.p[0] : pd.h && pd.h.group && pd.h.group.position;
      if (!g) continue;
      const dx = g.x - px, dz = g.z - pz;
      if (dx * dx + dz * dz < 100) return true;
    }
    return false;
  }

  _pickHallucinationLine() {
    const pool = [...LINES_PARANOIA];
    if (this.mem.innocents > 0) pool.push(...LINES_INNOCENT);
    if (this.mem.dismembers > 0 || this.mem.decaps > 0) pool.push(...LINES_GORE);
    if (this.mem.stowed > 0) pool.push(...LINES_STOWED);
    if (this.mem.helpless > 0) pool.push(...LINES_HELPLESS);
    if (this.mem.roadkills > 0) pool.push(...LINES_ROADKILL);
    if (this.score <= -78) pool.push(...LINES_FRACTURED);
    let line = pick(pool);
    if (line === this._lastLine && pool.length > 1) line = pick(pool);
    this._lastLine = line;
    return line;
  }

  _pulseGlitch(strong = false) {
    if (this.psycheEl) {
      this.psycheEl.classList.remove("glitch");
      void this.psycheEl.offsetWidth;
      this.psycheEl.classList.add("glitch");
    }
    if (strong && this.rig) {
      this.rig.shake = Math.max(this.rig.shake || 0, 0.14);
    }
  }

  _showWhisperEcho(text, pan) {
    if (!this.echoEl || this.score > -58) return;
    // Place subtly in peripheral left/right region matching the stereo ear of the voice
    const xPct = pan < -0.15 ? 20 + Math.random() * 14 : pan > 0.15 ? 66 + Math.random() * 14 : 38 + Math.random() * 24;
    const yPct = 24 + Math.random() * 48;
    this.echoEl.textContent = text;
    this.echoEl.style.left = xPct.toFixed(1) + "%";
    this.echoEl.style.top = yPct.toFixed(1) + "%";
    this.echoEl.style.setProperty("--wx", "-50%");
    this.echoEl.style.setProperty("--wy", "-50%");
    this.echoEl.style.setProperty("--wdx", ((pan || 0) * 18).toFixed(1) + "px");
    this.echoEl.classList.remove("show");
    void this.echoEl.offsetWidth;
    this.echoEl.classList.add("show");
  }

  _triggerWhisper(depth, forcedPan) {
    if (!this.voice || !this.voice.speakHallucination) return;
    const line = this._pickHallucinationLine();
    const pan = typeof forcedPan === "number" ? forcedPan : (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.45);
    this.voice.speakHallucination(line, {
      depth,
      pan,
      onPlay: () => {
        if (this.score <= -58) this._pulseGlitch(false);
        this._showWhisperEcho(line, pan);
      }
    });
  }

  /* ---- 3D Shadow Apparition (single pooled lightweight rig, zero leftover parts) ---- */
  _ensureApparition() {
    if (this._app || !this.scene) return this._app;
    const g = new THREE.Group();
    g.visible = false;
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0x050509, transparent: true, opacity: 0, depthWrite: false, fog: true });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xdce6ee, transparent: true, opacity: 0, depthWrite: false, fog: false });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.22), bodyMat);
    torso.position.y = 1.18;
    const head = new THREE.Group();
    head.position.y = 1.66;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.24), bodyMat);
    const eyeL = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.018), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.018), eyeMat);
    eyeL.position.set(-0.055, 0.02, 0.125);
    eyeR.position.set(0.055, 0.02, 0.125);
    head.add(skull, eyeL, eyeR);

    const armGeo = new THREE.BoxGeometry(0.11, 0.68, 0.11);
    const armL = new THREE.Mesh(armGeo, bodyMat); armL.position.set(-0.29, 1.12, 0);
    const armR = new THREE.Mesh(armGeo, bodyMat); armR.position.set(0.29, 1.12, 0);
    const legGeo = new THREE.BoxGeometry(0.14, 0.84, 0.15);
    const legL = new THREE.Mesh(legGeo, bodyMat); legL.position.set(-0.11, 0.42, 0);
    const legR = new THREE.Mesh(legGeo, bodyMat); legR.position.set(0.11, 0.42, 0);

    g.add(torso, head, armL, armR, legL, legR);
    this.scene.add(g);
    this._app = {
      group: g, head, bodyMat, eyeMat,
      active: false, vanishing: false, vanishT: 0,
      life: 0, maxLife: 12, stareT: 0, depth: 0.5,
      baseX: 0, baseZ: 0, spoke: false
    };
    return this._app;
  }

  _hideApparition() {
    if (!this._app) return;
    this._app.active = false;
    this._app.vanishing = false;
    this._app.group.visible = false;
  }

  _spawnApparition(depth) {
    if (!this.scene || !this.player || !this.camera || !this.world) return false;
    const app = this._ensureApparition();
    if (!app) return false;

    this.camera.getWorldDirection(this._vFwd);
    this._vFwd.y = 0;
    if (this._vFwd.lengthSq() < 0.001) return false;
    this._vFwd.normalize();

    const baseAng = Math.atan2(this._vFwd.x, this._vFwd.z);
    // Spawn in peripheral vision (50°–125° off center) so you catch it out of the corner of your eye
    const side = Math.random() < 0.5 ? -1 : 1;
    const off = side * (0.88 + Math.random() * 1.25);
    const dist = (this.score <= -80 ? 10 : 13) + Math.random() * 10;
    const x = this.player.pos.x + Math.sin(baseAng + off) * dist;
    const z = this.player.pos.z + Math.cos(baseAng + off) * dist;
    const y = this.world.heightAt ? this.world.heightAt(x, z) : this.player.pos.y;   // on the ground there (world.ground never existed)
    if (this.world.grid) { const q = { x, z }; this.world.grid.resolve(q, 0.3, y + 0.5, 1.6); if (Math.hypot(q.x - x, q.z - z) > 0.05) return false; }   // not inside a wall or a car

    app.baseX = x; app.baseZ = z;
    app.group.position.set(x, y, z);
    app.group.rotation.y = Math.atan2(this.player.pos.x - x, this.player.pos.z - z);
    app.head.rotation.set(0, 0, (Math.random() - 0.5) * 0.36);
    app.active = true;
    app.vanishing = false;
    app.vanishT = 0;
    app.life = 0;
    app.maxLife = 10 + Math.random() * 5;
    app.stareT = 0;
    app.depth = depth;
    app.spoke = false;
    app.bodyMat.opacity = 0;
    app.eyeMat.opacity = 0;
    app.group.visible = true;
    return true;
  }

  _panTo(x, z) {
    if (!this.camera || !this.player) return 0;
    this.camera.getWorldDirection(this._vFwd);
    this._vFwd.y = 0;
    if (this._vFwd.lengthSq() < 0.001) return 0;
    this._vFwd.normalize();
    this._vRight.set(-this._vFwd.z, 0, this._vFwd.x);
    this._vTo.set(x - this.player.pos.x, 0, z - this.player.pos.z).normalize();
    return Math.max(-0.9, Math.min(0.9, this._vTo.dot(this._vRight)));
  }

  _updateApparition(dt, forceHide) {
    const app = this._app;
    if (!app || !app.active) return;
    if (forceHide || !this.player || !this.camera) { this._hideApparition(); return; }

    app.life += dt;
    const dx = app.baseX - this.player.pos.x, dz = app.baseZ - this.player.pos.z;
    const dist = Math.hypot(dx, dz);

    // Always turn to silently watch the player, with eerie slight head tilt/twitch
    app.group.rotation.y = Math.atan2(-dx, -dz);
    if (!app.vanishing) {
      const fadeIn = Math.min(1, app.life / 0.9);
      const fadeOut = app.life > app.maxLife - 1.2 ? Math.max(0, (app.maxLife - app.life) / 1.2) : 1;
      const alpha = fadeIn * fadeOut * (0.62 + app.depth * 0.24);
      app.bodyMat.opacity = alpha;
      app.eyeMat.opacity = alpha * (0.45 + 0.35 * Math.sin(this._t * 5.2));
      app.group.position.x = app.baseX;
      app.group.position.z = app.baseZ;
      if (Math.random() < dt * 1.4) {
        app.head.rotation.z = (Math.random() - 0.5) * 0.42;
      }

      // Speak a creepy voice from the apparition's direction shortly after appearing
      if (!app.spoke && app.life > 1.1) {
        app.spoke = true;
        this._triggerWhisper(app.depth, this._panTo(app.baseX, app.baseZ));
        this._voiceCd = Math.max(this._voiceCd, 11);
      }

      // Check if player turned to look directly at it or got too close
      this.camera.getWorldDirection(this._vFwd);
      this._vFwd.y = 0; this._vFwd.normalize();
      this._vTo.set(dx, 0, dz).normalize();
      const lookDot = this._vFwd.dot(this._vTo);
      if (lookDot > 0.87 && dist < 30) app.stareT += dt;
      else app.stareT = Math.max(0, app.stareT - dt * 2);

      if (app.stareT > 0.22 || dist < 6.5) {
        app.vanishing = true;
        app.vanishT = 0;
        const pan = this._panTo(app.baseX, app.baseZ);
        if (this.sfx && this.sfx.hallucinationSting) this.sfx.hallucinationSting(0.55 + app.depth * 0.45, pan);
        this._pulseGlitch(true);
      } else if (app.life >= app.maxLife) {
        this._hideApparition();
      }
    } else {
      // Brief glitch-stutter vanish
      app.vanishT += dt;
      const k = Math.max(0, 1 - app.vanishT / 0.26);
      const flick = (Math.floor(app.vanishT * 42) % 2) ? 1 : 0.2;
      app.bodyMat.opacity = k * 0.8 * flick;
      app.eyeMat.opacity = k * flick;
      app.group.position.x = app.baseX + (Math.random() - 0.5) * 0.35;
      app.group.position.z = app.baseZ + (Math.random() - 0.5) * 0.35;
      if (app.vanishT >= 0.26) this._hideApparition();
    }
  }
}
