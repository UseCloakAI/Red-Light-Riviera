/* Mental State (Honor) System:
   Tracks the player's psychological composure from -100 (Fractured) to +100 (Lucid),
   deliberately slow to reach extremes so it genuinely reflects how the player plays.
   Features a spring-damped high-fidelity HUD meter, subtle micro-tip notifications,
   dread vignette pulses, and escalating horror/violin SFX on severe acts. */

const STORAGE_KEY = "lowtide_mental";

const TIERS = [
  { min: 60,   label: "Lucid",     color: "#5eead4", accent: "rgba(94,234,212,.55)" },
  { min: 20,   label: "Composed",  color: "#9fd8d2", accent: "rgba(159,216,210,.45)" },
  { min: -19,  label: "Steady",    color: "#e6dfd3", accent: "rgba(230,223,211,.35)" },
  { min: -49,  label: "Frayed",    color: "#e09f56", accent: "rgba(224,159,86,.45)" },
  { min: -79,  label: "Unstable",  color: "#d94a4a", accent: "rgba(217,74,74,.55)" },
  { min: -100, label: "Fractured", color: "#b51824", accent: "rgba(181,24,36,.75)" }
];

export function mentalTier(score) {
  for (const t of TIERS) if (score >= t.min) return t;
  return TIERS[TIERS.length - 1];
}

export class MentalState {
  constructor({ root, hud, sfx, rig }) {
    this.root = root; this.hud = hud; this.sfx = sfx || {}; this.rig = rig;
    this.score = 0;
    try {
      const saved = parseFloat(localStorage.getItem(STORAGE_KEY));
      if (Number.isFinite(saved)) this.score = Math.max(-100, Math.min(100, saved));
    } catch (e) { /* private mode */ }
    this.shown = this.score;
    this.vel = 0;
    this.hideT = 0;
    this.raf = 0;
    this.lastT = 0;
    this.headStreak = 0;
    this.lastHeadAt = -99;
    this.lastSoundAt = -99;
    this.tipped = false;
    this._buildDom();
  }

  _buildDom() {
    if (!this.root) return;
    // Dread edge vignette pulse (for severe/extreme acts)
    const dread = document.createElement("div");
    dread.className = "mental-dread";
    dread.setAttribute("aria-hidden", "true");
    this.root.appendChild(dread);
    this.dreadEl = dread;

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
    try { localStorage.setItem(STORAGE_KEY, this.score.toFixed(2)); } catch (e) { /* */ }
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

  // apply a mental state shift with animation, subtle notification, and escalating horror SFX
  shift(delta, { reason = "", severity = 0 } = {}) {
    if (!delta) return;
    const prev = this.score;
    // Slight resistance near the extremes so reaching +/-100 requires sustained behavior
    const extremity = Math.abs(this.score) / 100;
    const sameSide = (delta > 0 && this.score > 0) || (delta < 0 && this.score < 0);
    const scaled = sameSide ? delta * (1 - 0.35 * extremity) : delta;
    this.score = Math.max(-100, Math.min(100, this.score + scaled));
    this._save();

    const tier = mentalTier(this.score);
    const isNeg = delta < 0;
    const nowSec = performance.now() / 1000;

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
    this.shift(1.6, { reason: kind === "ko" ? "Restraint — knocked out, not killed" : "Restraint — disabled non-lethally", severity: 1 });
  }

  recordDefuse(pd) {
    if (!pd || pd.mentalDefused) return;
    pd.mentalDefused = true;
    this.shift(2.0, { reason: "De-escalated — talked them down", severity: 1 });
  }

  recordHeadshot(pd) {
    const now = performance.now() / 1000;
    if (now - this.lastHeadAt > 24) this.headStreak = 0;
    this.lastHeadAt = now;
    this.headStreak++;
    if (this.headStreak === 3) {
      this.shift(-3.5, { reason: "Cold precision — 3 headshots in a row", severity: 1 });
    } else if (this.headStreak >= 4) {
      this.shift(-2.8, { reason: `Unflinching — ${this.headStreak}x headshot streak`, severity: 2 });
    }
  }

  recordGore(pd, kind, hackCount = 1) {
    if (kind === "shotgun_decap") {
      this.shift(-7.5, { reason: "Brutal — head blown clean off", severity: 3 });
    } else if (kind === "blade_decap") {
      this.shift(-6.5, { reason: "Vicious — decapitation", severity: 3 });
    } else if (kind === "torso_bisect") {
      this.shift(-11.0, { reason: "Unhinged — body cleaved in two", severity: 4 });
    } else if (kind === "limb_sever") {
      if (hackCount <= 1) this.shift(-4.0, { reason: "Cruel — limb severed", severity: 2 });
      else if (hackCount === 2) this.shift(-8.0, { reason: "Butchery — dismembering a body", severity: 3 });
      else this.shift(-12.5, { reason: "Sadistic — hacking a body to pieces", severity: 4 });
    } else if (kind === "corpse_hack") {
      if (hackCount >= 2) this.shift(-10.0, { reason: "Deranged — mutilating the remains", severity: 4 });
    }
  }

  recordStow(kind) {
    if (kind === "body") this.shift(-1.2, { reason: "Calculated — body stowed in trunk", severity: 1 });
    else if (kind === "part") this.shift(-0.8, { reason: "Cold — remains stowed in trunk", severity: 1 });
  }
}
