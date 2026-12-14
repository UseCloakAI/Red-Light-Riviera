/* LGE: Pulse Instinct 2 — the animation-matching brain (male + female, Mac + Chromebook sizes).
   Mirrors tools/pulse-instinct/v2/core.py line for line (the trainer): the ragdoll keeps playing the clip the
   person was in when they got hit (idle, walk, run, agree, headShake, from instinct-motion.json, the same Mixamo
   clips human.js plays), the network adds a correction on top of the clip's own muscle targets, and after a
   hit it fights to stay up (rec 1 -> 0 over 1.6 s), then settles back into the clip and hands back to the animation.
   Same interface as Instinct (instinct.js): rig.js calls pre() / solve(), peds.js reads settled / t / standing(). */
import { Instinct, POINTS, injuryOf } from "./instinct.js?v=dev";

const H = 1 / 90, SUB = 3, DT = SUB * H, NA = 16, NOBS = 281, NG = 6, NS = 18;
const RAG = Object.fromEntries(POINTS.map((n, i) => [n, i]));
const FEET = [RAG.anL, RAG.toL, RAG.anR, RAG.toR];
const REC_T = 1.6;
// view() smoothing time constants (s) per point, POINTS order: hips, spine, chest, neck, top, arms, legs (toes the most)
const VIEW_ANIM = 0.65;   // most of the clip view() blends into the upper body when calm
const VIEW_TAU = [0.08, 0.08, 0.08, 0.08, 0.096, 0.08, 0.096, 0.112, 0.08, 0.096, 0.112, 0.08, 0.08, 0.08, 0.144, 0.08, 0.08, 0.08, 0.144];

function bytes(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

/* int8 network (train.py export_student): weights dequantized once at load, per-row scale */
export class Model2 {
  constructor(doc) {
    this.doc = doc; this.sex = doc.sex; this.tier = doc.tier; this.smooth = doc.smooth || 0.5; this.rest = doc.rest;
    this.mean = Float32Array.from(doc.norm.mean); this.std = Float32Array.from(doc.norm.std);
    this.L = doc.layers.map((l) => {
      const q = new Int8Array(bytes(l.w).buffer), w = new Float32Array(q.length);
      for (let r = 0; r < l.out; r++) { const s = l.s[r], off = r * l.inp; for (let c = 0; c < l.inp; c++) w[off + c] = q[off + c] * s; }
      return { i: l.inp, o: l.out, w, b: Float32Array.from(l.b), relu: l.act === "relu" };
    });
    const big = Math.max(NOBS, ...this.L.map((l) => l.o));
    this.x = new Float32Array(big); this.y = new Float32Array(big);
    this.macs = this.L.reduce((s, l) => s + l.i * l.o, 0);
  }
  run(obs, out) {
    let x = this.x, y = this.y;
    for (let k = 0; k < NOBS; k++) { const v = (obs[k] - this.mean[k]) / this.std[k]; x[k] = v > 8 ? 8 : v < -8 ? -8 : v; }
    for (let li = 0; li < this.L.length; li++) {
      const { i: n, o: m, w, b, relu } = this.L[li];
      for (let r = 0; r < m; r++) {
        let s = b[r]; const off = r * n;
        for (let c = 0; c < n; c++) s += w[off + c] * x[c];
        y[r] = relu ? (s > 0 ? s : 0) : Math.tanh(s);
      }
      const t = x; x = y; y = t;
    }
    for (let k = 0; k < NA; k++) out[k] = x[k];
    return out;
  }
}

/* the clips as targets (motion.py export_bank) */
export class Motion {
  constructor(doc) {
    this.segs = doc.segs.map(([a, b]) => [RAG[a], RAG[b]]);
    this.clips = {}; this.names = Object.keys(doc.clips);
    for (const n of this.names) { const c = doc.clips[n]; this.clips[n] = { fps: c.fps, n: c.frames, speed: c.speed, dirs: Float32Array.from(c.dirs), hy: Float32Array.from(c.hipsY), act: Float32Array.from(c.act) }; }
  }
}

const cache = {};
function load(file, make) {
  if (!cache[file]) cache[file] = fetch(new URL(`./${file}?v=dev`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(make).catch((e) => { console.warn("Pulse Instinct 2: no " + file, e); return null; });
  return cache[file];
}
export const loadMotion = () => load("instinct-motion.json", (d) => new Motion(d));
export const loadModel2 = (sex, tier) => load(`instinct2-${sex}-${tier}.json`, (d) => new Model2(d));

function frame(P, a0, a1, b0, b1, F) {
  let rx = P[b1].x - P[b0].x, ry = P[b1].y - P[b0].y, rz = P[b1].z - P[b0].z, l = Math.hypot(rx, ry, rz);
  if (l < 1e-3) { rx = 1; ry = 0; rz = 0; } else { rx /= l; ry /= l; rz /= l; }
  let ux = P[a1].x - P[a0].x, uy = P[a1].y - P[a0].y, uz = P[a1].z - P[a0].z; l = Math.hypot(ux, uy, uz);
  if (l < 1e-3) { ux = 0; uy = 1; uz = 0; } else { ux /= l; uy /= l; uz /= l; }
  let fx = uy * rz - uz * ry, fy = uz * rx - ux * rz, fz = ux * ry - uy * rx; l = Math.hypot(fx, fy, fz);
  if (l < 1e-3) { fx = 0; fy = 0; fz = 1; } else { fx /= l; fy /= l; fz /= l; }
  F[0] = rx; F[1] = ry; F[2] = rz; F[3] = ux; F[4] = uy; F[5] = uz; F[6] = fx; F[7] = fy; F[8] = fz;
  return F;
}

export class Instinct2 extends Instinct {
  /* opts as Instinct, plus clip { name, phase (frames), speed (m/s), yaw (rad, forward = (sin, cos)) } — what the
     person's animation was doing when they got hit. Missing: idle at the body's own heading. */
  constructor(model, motion, rag, opts = {}) {
    super(model, rag, opts);
    this.mo = motion; this.obs = new Float32Array(NOBS); this.ract = new Float32Array(NA);
    this.REF = [new Float32Array(57), new Float32Array(57), new Float32Array(57)];
    const P = rag.p;
    this.lens = new Float32Array(NS); motion.segs.forEach(([a, b], s) => { this.lens[s] = P[a].distanceTo(P[b]); });
    this.hgt = Math.max(1.4, Math.min(2.1, P[RAG.thL].distanceTo(P[RAG.knL]) / 0.24));
    this.hip0 = 0.558 * this.hgt;
    const c = opts.clip || {};
    let yaw = c.yaw;
    if (yaw === undefined) { const F = frame(P, 0, 1, RAG.thL, RAG.thR, this.Fp); yaw = Math.atan2(F[6], F[8]); }
    this.yaw = yaw; this.yawr = 0; this.rec = 1;
    this.setClip(c.name && motion.clips[c.name] ? c.name : "idle", c.phase || 0, c.speed || 0);
    this.err = 0; this.calm = 0;
  }
  setClip(name, phase, speed) {
    const c = this.mo.clips[name]; this.clip = name;
    const ts = c.speed > 0 ? Math.max(0.5, Math.min(1.6, (speed || c.speed) / c.speed)) : 1;
    this.speed = c.speed > 0 ? c.speed * ts : 0; this.rate = c.fps / 30 * ts; this.phase = phase;
  }
  // core.py clip_dir / ref_pose: the target pose dt from now (offsets from the target hips; [1] = target hips height)
  refPose(dt, out) {
    const c = this.mo.clips[this.clip], ph = this.phase + this.rate * dt * 30, yaw = this.yaw + this.yawr * dt;
    const n = c.n, fl = Math.floor(ph), f0 = ((fl % n) + n) % n, f1 = (f0 + 1) % n, w = ph - fl;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), D = c.dirs;
    out[0] = 0; out[1] = 0; out[2] = 0;
    for (let s = 0; s < NS; s++) {
      const i0 = (f0 * NS + s) * 3, i1 = (f1 * NS + s) * 3;
      let x = D[i0] * (1 - w) + D[i1] * w, y = D[i0 + 1] * (1 - w) + D[i1 + 1] * w, z = D[i0 + 2] * (1 - w) + D[i1 + 2] * w;
      const l = Math.hypot(x, y, z); if (l < 1e-3) { x = 0; y = 1; z = 0; } else { x /= l; y /= l; z /= l; }
      const wx = x * cy + z * sy, wz = -x * sy + z * cy, [a, b] = this.mo.segs[s], L = this.lens[s];
      out[b * 3] = out[a * 3] + wx * L; out[b * 3 + 1] = out[a * 3 + 1] + y * L; out[b * 3 + 2] = out[a * 3 + 2] + wz * L;
    }
    let h = 0; for (let q = 0; q < 4; q++) { const i = FEET[q]; h = Math.max(h, this.rag.rad[i] - out[i * 3 + 1]); }
    out[1] = h;
    return out;
  }
  refAct(out) {
    const c = this.mo.clips[this.clip], n = c.n, fl = Math.floor(this.phase), f0 = ((fl % n) + n) % n, f1 = (f0 + 1) % n, w = this.phase - fl;
    for (let k = 0; k < NA; k++) out[k] = c.act[f0 * NA + k] * (1 - w) + c.act[f1 * NA + k] * w;
    return out;
  }
  // core.py observe (without the critic's extras)
  observe() {
    const r = this.rag, P = r.p, O = r.o, o = this.obs, Fp = frame(P, 0, 1, RAG.thL, RAG.thR, this.Fp), Fr = frame(P, 1, 3, RAG.shL, RAG.shR, this.Fr);
    let hx = Fp[6], hz = Fp[8], l = Math.hypot(hx, hz);
    if (l < 1e-3) { hx = -Fp[2]; hz = Fp[0]; l = Math.hypot(hx, hz); if (l < 1e-6) { hx = 0; hz = 1; l = 1; } }
    hx /= l; hz /= l;
    const ox = P[0].x, oz = P[0].z, g = r.w.heightAt(ox, oz);
    let k = 0;
    for (let i = 0; i < 19; i++) { const dx = P[i].x - ox, dz = P[i].z - oz; o[k++] = -hz * dx + hx * dz; o[k++] = P[i].y - g; o[k++] = hx * dx + hz * dz; }
    for (let i = 0; i < 19; i++) { const vx = (P[i].x - O[i].x) / H, vy = (P[i].y - O[i].y) / H, vz = (P[i].z - O[i].z) / H; o[k++] = -hz * vx + hx * vz; o[k++] = vy; o[k++] = hx * vx + hz * vz; }
    for (const F of [Fp, Fr]) { o[k++] = -hz * F[3] + hx * F[5]; o[k++] = F[4]; o[k++] = hx * F[3] + hz * F[5]; }
    for (const i of FEET) o[k++] = r.pen[i] > 0 ? 1 : 0;
    for (let i = 0; i < NG; i++) o[k++] = this.str[i];
    o[k++] = this.pain; o[k++] = this.blood;
    for (let i = 0; i < NA; i++) o[k++] = this.clean[i];
    for (let s = 1; s <= 2; s++) {
      const R = this.refPose(s === 1 ? DT : 4 * DT, this.REF[s]);
      for (let i = 1; i < 19; i++) { const x = R[i * 3], z = R[i * 3 + 2]; o[k++] = -hz * x + hx * z; o[k++] = R[i * 3 + 1]; o[k++] = hx * x + hz * z; }
    }
    o[k++] = this.REF[1][1] - (P[0].y - g);
    const vx = Math.sin(this.yaw) * this.speed, vz = Math.cos(this.yaw) * this.speed;
    o[k++] = -hz * vx + hx * vz; o[k++] = hx * vx + hz * vz;
    const tfx = Math.sin(this.yaw), tfz = Math.cos(this.yaw);
    o[k++] = hx * tfz - hz * tfx; o[k++] = hx * tfx + hz * tfz;
    o[k++] = this.yawr;
    this.refAct(this.ract); for (let i = 0; i < NA; i++) o[k++] = this.ract[i];
    o[k++] = this.rec;
    o[k++] = this.hgt - 1.75; o[k++] = this.hip0 - 0.98;
    return o;
  }
  hurt(zone, amount, pain) { super.hurt(zone, amount, pain); this.rec = Math.max(this.rec, 0.7); this.settled = false; this.calm = 0; this.vhit = this.rag.t; }
  // how far the body is from the clip right now (core.py perr: summed squared point offsets, m^2)
  trackErr() {
    const P = this.rag.p, R = this.refPose(0, this.REF[0]); let e = 0;
    for (let i = 1; i < 19; i++) { const dx = P[i].x - P[0].x - R[i * 3], dy = P[i].y - P[0].y - R[i * 3 + 1], dz = P[i].z - P[0].z - R[i * 3 + 2]; e += dx * dx + dy * dy + dz * dz; }
    return e;
  }
  pre() {
    const r = this.rag;
    if ((r.ctl && r.ctl.on) || r.beh) { this.detach(); return; }
    if (this.k++ % SUB === 0) {
      const P = r.p, g = r.w.heightAt(P[0].x, P[0].z);
      let down = P[0].y - g < 0.55 * this.hip0;
      for (const i of [0, 1, 2, 3, 4, 5, 8]) if (r.pen[i] > 0) down = true;
      if (down) { this.detach(); if (this.onFall) this.onFall(r); return; }
      if (this.k > 1) {   // the clip moves on between decisions (core.py env_step, after the substeps)
        this.phase += this.rate; this.yaw += this.yawr * DT; this.rec = Math.max(0, this.rec - DT / REC_T); this.t += DT;
      }
      // back in the clip: calm, close to it, for half a second -> settled (peds.js hands back to the animation)
      this.err = this.trackErr();
      this.calm = this.rec < 0.05 && this.err < 0.12 ? this.calm + DT : 0;
      if (this.calm > 0.5) this.settled = true;
      if (this.src) this.setInjury(injuryOf(this.src));
      this.prev.set(this.clean);
      this.m.run(this.observe(), this.raw);
      const sm = this.m.smooth; for (let i = 0; i < NA; i++) this.clean[i] = this.prev[i] + sm * (this.raw[i] - this.prev[i]);
      for (let i = 0; i < NA; i++) this.act[i] = this.ract[i] + this.clean[i];
      if (this.pain > 0) for (let i = 0; i < NA; i++) { const sh = this.shake[i] = this.shake[i] * 0.85 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.12 * 0.53; this.act[i] += sh * this.pain; }
      if (this.k <= SUB * 6) { const e = Math.min(1, this.k / (SUB * 6)); FEET.forEach((i, j) => { r.rad[i] = this.oldRad[j] + (this.radTo[j] - this.oldRad[j]) * e; }); }
    }
    this.muscles(0);
  }
  /* What the player sees (rig.js pose() draws this instead of the raw points). The physics and the brain are untouched:
     the 19 points are filtered relative to the hips, each with its own time constant (VIEW_TAU), so the 90 Hz solver's
     buzz doesn't reach the bones. Cheap: 19 points, once per drawn frame. */
  view(rag) {
    const P = rag.p, dt = Math.min(0.1, Math.max(0, rag.t - (this.vt ?? rag.t))); this.vt = rag.t;
    if (!this.vw) { if (rag.brain !== this) return null; this.vw = P.map((p) => p.clone()); return this.vw; }
    // let go (fell, or something else took the body): ease onto the raw points over 0.3 s instead of popping
    let fade = 1; if (rag.brain !== this) { fade = 1 - (rag.t - this.vdet) / 0.3; if (fade <= 0) { if (rag.fade === this) rag.fade = null; return null; } }
    // world space, so a planted foot stays planted even when the hips buzz; the same lag for every point keeps the shape
    const V = this.vw, vh = V[0], snap = (rag.t - (this.vhit ?? -9) < 0.25 ? 0.35 : 1) * Math.max(0.02, fade);   // a fresh hit lands crisp, then it smooths again
    for (let i = 0; i < 19; i++) {
      if (i === RAG.toL || i === RAG.toR) continue;
      const a = 1 - Math.exp(-dt / (VIEW_TAU[i] * snap)), v = V[i], p = P[i];
      v.x += (p.x - v.x) * a; v.y += (p.y - v.y) * a; v.z += (p.z - v.z) * a;
    }
    // toes ride on their ankle and only their angle is smoothed (the foot's ground contact buzz was the worst flicker)
    for (const [t, an, pa] of this.vtoe || (this.vtoe = [[RAG.toL, RAG.anL, new P[0].constructor().subVectors(P[RAG.toL], P[RAG.anL])], [RAG.toR, RAG.anR, new P[0].constructor().subVectors(P[RAG.toR], P[RAG.anR])]])) {
      const a = 1 - Math.exp(-dt / (VIEW_TAU[t] * snap));
      pa.x += (P[t].x - P[an].x - pa.x) * a; pa.y += (P[t].y - P[an].y - pa.y) * a; pa.z += (P[t].z - P[an].z - pa.z) * a;
      V[t].copy(V[an]).add(pa);
    }
    /* When they're calm and walking with the clip, lean the upper body toward the clip itself (the same Mixamo pose the
       animation would show), so standing and walking read like the animation; after a hit it fades out fast and the raw
       physics shows. The legs stay physical, so the feet never slide. */
    const want = this.up ? VIEW_ANIM * Math.max(0, 1 - this.rec / 0.3) * Math.max(0, Math.min(1, (0.45 - this.err) / 0.2)) : 0;
    this.va = (this.va || 0) + (want - (this.va || 0)) * (1 - Math.exp(-dt / (want < (this.va || 0) ? 0.06 : 0.5)));
    if (this.va > 0.01) {
      const R = this.refPose(0, this.REFv || (this.REFv = new Float32Array(57))), w = this.va;
      for (let i = 1; i <= 10; i++) { const k = i <= 4 ? w : w * 0.8, v = V[i]; v.x += (vh.x + R[i * 3] - v.x) * k; v.y += (vh.y + R[i * 3 + 1] - v.y) * k; v.z += (vh.z + R[i * 3 + 2] - v.z) * k; }
    }
    return V;
  }
  detach() { const r = this.rag, mine = r.brain === this; super.detach(); if (mine && this.vw) { this.vdet = r.t; r.fade = this; } }
  // where the animation should pick up (peds.js sets the mixer here when it hands back)
  handback() { return { clip: this.clip, phase: this.phase, yaw: this.yaw }; }
}
