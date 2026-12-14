/* How the cars of Vela Keys move. A rigid body on the ground plane (x, z, heading a, velocity vx/vz, yaw rate om)
   on four tyres, each one simulated on its own. The aim is the middle ground between a sim and an arcade racer: the
   forces are real, and on top of them sits a light layer of driver aids so it stays fun on a keyboard.

   The physical layer:
   - Four tyres, each with its own load: the weight moves front/back under throttle and brakes and side to side in
     corners (split front/rear by each model's anti-roll balance), plus a little downforce on the fast ones. Grip is
     load-sensitive (a tyre that's overloaded gives less per kilo), so how the weight moves sets the balance: lift
     mid-corner and the nose tucks in, floor it and the tail steps out.
   - Lateral force from the slip angle on a magic-formula curve, longitudinal from the drive and the brakes, the two
     sharing one friction ellipse. A tyre past its limit slides (wheelspin, a locked wheel) and loses side grip.
   - Drivetrain: rear-, front- or all-wheel drive per model, a limited-slip diff on the sporty ones, a torque curve
     through a five-speed automatic that holds its gear while you're sideways, kicks down when you floor it, and
     bounces off the limiter.
   - Brakes: the pedal builds pressure over a moment, force is shared by the load on each wheel (EBD), and ABS keeps
     each wheel just under lock (the rears further under), so a car stopped hard stays straight and still steers. The
     handbrake locks the rears: sliding rubber, force against the way the contact patch moves.
   - Suspension: per-model ride frequency and damping; pitch, roll and heave on springs, kicked by kerbs and bumps
     under each wheel (which also unload that tyre for a moment, so a kerb mid-corner unsettles the car).

   The arcade layer (strength per model):
   - Stability (ESC): trims yaw rate back toward what the steering asks for when the car over-rotates and you're not
     trying to slide it. Strong on the van, nearly off on the Barracuda.
   - Drift assist: once a slide is on (handbrake flick, power-over, a lift-off snap), it holds the angle the throttle
     asks for, damps the swing so it doesn't snap back or spin, and gives back some of the speed sideways rubber
     scrubs off. Steering into the slide tightens it, counter-steer straightens it out.

   Frame: +z forward, +x the car's left (the driver's side), a turns +z toward +x. Steer > 0 turns left.
   The contact point at local (x, z) moves at lateral v + om*z, longitudinal u - om*x. */

export const G = 9.81;
const RATIOS = [3.3, 2.05, 1.45, 1.08, 0.85], REV_RATIO = 3.1, IDLE = 850, REDLINE = 6500, UP = 5900, DOWN = 2600;
const B_F = 13.5, B_R = 14.8, C_LAT = 1.42, CRR = 0.013;   // the rear tyres slightly stiffer: crisp turn-in with stable road-car balance
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* how each model drives. drive: rwd|fwd|awd; tcs: traction control (0 off .. 1 strong); esc: stability aid; drift:
   how much the drift assist helps; rd: front share of roll stiffness (higher = more understeer); lsd: diff lock;
   down: downforce coefficient; fz: ride frequency (Hz); zeta: damping ratio. A model's phys.handling overrides these. */
const HANDLING = {
  marlin:    { drive: "rwd", tcs: 0.7, esc: 0.6, drift: 0.65, rd: 0.55, lsd: 0.25, down: 0, fz: 1.35, zeta: 0.45 },
  cab:       { drive: "rwd", tcs: 0.75, esc: 0.65, drift: 0.55, rd: 0.56, lsd: 0.15, down: 0, fz: 1.3, zeta: 0.42 },
  cruiser:   { drive: "rwd", tcs: 0.5, esc: 0.55, drift: 0.75, rd: 0.53, lsd: 0.45, down: 0.05, fz: 1.55, zeta: 0.5 },
  skiff:     { drive: "fwd", tcs: 0.6, esc: 0.55, drift: 0.55, rd: 0.47, lsd: 0, down: 0, fz: 1.5, zeta: 0.45 },
  heron:     { drive: "fwd", tcs: 0.7, esc: 0.7, drift: 0.45, rd: 0.53, lsd: 0, down: 0, fz: 1.3, zeta: 0.42 },
  tarpon:    { drive: "rwd", tcs: 0.55, esc: 0.55, drift: 0.7, rd: 0.5, lsd: 0.35, down: 0, fz: 1.2, zeta: 0.38 },
  barracuda: { drive: "rwd", tcs: 0, esc: 0.22, drift: 1, rd: 0.48, lsd: 0.7, down: 0.35, fz: 1.8, zeta: 0.55 },
  pelican:   { drive: "rwd", tcs: 0.9, esc: 0.85, drift: 0.3, rd: 0.6, lsd: 0, down: 0, fz: 1.15, zeta: 0.4 },
  swat:      { drive: "awd", tcs: 0.8, esc: 0.8, drift: 0.4, rd: 0.58, lsd: 0.5, down: 0, fz: 1.25, zeta: 0.45 }
};

// everything derived from a model, once
const SPEC = new Map();
export function spec(m) {
  let s = SPEC.get(m); if (s) return s;
  const p = m.phys, mass = p.mass, L = m.axle[0] - m.axle[1], cz = (m.axle[0] + m.axle[1]) / 2 + 0.06 * L;
  const af = m.axle[0] - cz, br = cz - m.axle[1], R = m.wheelR, P = p.power * 1000;
  const hd = Object.assign({}, HANDLING[m.id] || HANDLING.marlin, p.handling || {});
  // final drive: top speed at a little under the redline in top gear
  const final = (6100 * 2 * Math.PI / 60) * R / (p.top * RATIOS[RATIOS.length - 1]);
  // drag: at top speed, the power that reaches the road all goes into drag and rolling
  const kd = Math.max(0.15, (P * 0.86 - CRR * mass * G * p.top) / (p.top ** 3));
  // peak torque: the power at 5600 rpm on the curve below
  const tq = P / (5600 * 2 * Math.PI / 60) / curve(5600);
  const fz = hd.fz * 1.3, zeta = Math.max(0.58, hd.zeta * 1.25);   // firmer than they were: less float, quicker to settle
  const soft = (1.35 / fz) ** 2;   // softer springs, more lean
  s = { mass, L, cz, af, br, R, final, kd, tq, fwd: hd.drive === "fwd", drive: hd.drive, h: p.cg, Iz: mass * ((m.L ** 2) + (m.W ** 2)) / 12 * 0.95,
    mu: 1.52 * p.grip, brake: p.brake, hw: m.W / 2, hl: m.L / 2, track: m.track,
    tcs: hd.tcs, esc: hd.esc, driftA: hd.drift, rd: hd.rd, lsd: hd.lsd, down: hd.down * kd, fz, zeta,
    pitchK: 0.0058 * (p.cg / 0.52) * soft, rollK: 0.009 * (p.cg / 0.52) * soft,
    // the wheels: FL, FR, RL, RR at (x, z), and the share of drive each axle takes
    wx: [m.track / 2, -m.track / 2, m.track / 2, -m.track / 2], wz: [af, af, -br, -br],
    dF: hd.drive === "fwd" ? 1 : hd.drive === "awd" ? 0.4 : 0 };
  SPEC.set(m, s); return s;
}
/* the garage's tune on one car (c.mods.engine / brakes / tyres, 0..3): a copy of the model's spec with more torque,
   stronger brakes, more grip. Stock (or no mods) puts the shared spec back */
// suspension firmness (c.mods.firm): 0 stock, 1 soft, 2 sport, 3 race. Spring rate, damping, and the lean that follows
export const FIRM = [{ f: 1, z: 1 }, { f: 0.8, z: 0.88 }, { f: 1.2, z: 1.12 }, { f: 1.42, z: 1.25 }];
export function tune(c) {
  const base = spec(c.m), d = c.mods || {}, e = d.engine | 0, b = d.brakes | 0, t = d.tyres | 0, fm = FIRM[d.firm | 0] || FIRM[0];
  if (!e && !b && !t && fm === FIRM[0]) { c.S = base; return; }
  const k = 1 / (fm.f * fm.f);
  c.S = Object.assign({}, base, { tq: base.tq * (1 + 0.11 * e), kd: base.kd * (1 - 0.03 * e), brake: base.brake * (1 + 0.14 * b), mu: base.mu * (1 + 0.045 * t),
    fz: base.fz * fm.f, zeta: base.zeta * fm.z, rollK: base.rollK * k, pitchK: base.pitchK * k, tune: true });
}
function curve(rpm) { const x = (rpm - 4300) / 4300; return Math.max(0.35, 1 - 0.5 * x * x); }
// the magic formula (lateral): 0 at no slip, peak near 0.14 rad, settling a little below it as the tyre slides
const mf = (a, B) => Math.sin(C_LAT * Math.atan(B * a - 0.6 * (B * a - Math.atan(B * a))));

export function initPhys(c, m) {
  c.m = m; c.S = spec(m);
  Object.assign(c, { vx: c.vx || 0, vz: c.vz || 0, om: c.om || 0, vy: 0, gear: 1, rpm: IDLE, shift: 0, slipF: 0, slipR: 0, spinR: 0, airT: 0,
    pitch: 0, pv: 0, roll: c.roll || 0, rv: 0, heave: 0, hv: 0, gp: 0, gr: 0, axF: 0, ayF: 0, wheelRot: 0, steer: c.steer || 0, rest: 0,
    bp: 0, drift: 0, abs: 0, limiter: 0, psi: null, ayS: 0, tip: 0, tipV: 0, lp: 0, lpV: 0, spinRot: 0, spinAx: 0, burnT: 0, launchT: 0, spin: [0, 0, 0, 0], bump: [0, 0, 0, 0], load: [0, 0, 0, 0] });
  c.gy = c.y || 0; c.y = c.y || 0;
}
// forward speed (signed) from the velocity
export const fwdSpeed = (c) => c.vx * Math.sin(c.a) + c.vz * Math.cos(c.a);

/* one step of the full model. ctl: { thr 0..1, brk 0..1, steer (rad, + left), hand bool, rev bool (wants reverse),
   want -1..1 (the driver's raw steering intent, optional), park bool }
   env: { surface(x, z) -> grip multiplier, wetness 0..1 } */
const _Fz = [0, 0, 0, 0];
export function step(c, ctl, h, env) {
  const S = c.S, sn = Math.sin(c.a), cs = Math.cos(c.a);
  if (!c.spin) { c.spin = [0, 0, 0, 0]; c.bump = c.bump || [0, 0, 0, 0]; c.load = [0, 0, 0, 0]; c.bp = 0; c.drift = 0; }
  // velocity in the car's frame: u forward, v toward +x (left)
  let u = c.vx * sn + c.vz * cs, v = c.vx * cs - c.vz * sn;
  const sp = Math.hypot(u, v), air = c.airT > 0.05, wet = 1 - 0.22 * (env.wetness || 0);
  const mu = S.mu * (env.surface ? env.surface(c.x, c.z) : 1) * wet * (c.flats ? 0.55 : 1) * (0.55 + 0.45 * Math.min(1, (c.health ?? 100) / 25));
  // brake pressure builds (a fraction of a second to full) and lets go faster
  const brk = ctl.brk || 0;
  c.bp += clamp(brk - c.bp, -h * 14, h * 7);
  // body slip angle and the rate the velocity itself is turning
  const beta = sp > 3 && u > 0.5 ? Math.atan2(v, u) : 0;
  const psi = Math.atan2(c.vx, c.vz), omVel = c.psi == null || sp < 1 ? c.om : wrap(psi - c.psi) / h; c.psi = psi;

  /* ---- the loads on the four wheels ---- */
  const W = S.mass * G, down = S.down * u * u;
  const dz = clamp(S.mass * c.axF * S.h / S.L, -0.32 * W, 0.32 * W);
  const axFr = Math.max(0.1 * W, W * S.br / S.L - dz + down * 0.45), axRe = Math.max(0.1 * W, W * S.af / S.L + dz + down * 0.55);
  const dl = clamp(S.mass * c.ayF * S.h / S.track, -0.9 * (axFr + axRe) / 2, 0.9 * (axFr + axRe) / 2);   // to the right (−x) when turning left
  _Fz[0] = axFr / 2 - dl * S.rd; _Fz[1] = axFr / 2 + dl * S.rd; _Fz[2] = axRe / 2 - dl * (1 - S.rd); _Fz[3] = axRe / 2 + dl * (1 - S.rd);
  let sumFz = 0;
  for (let i = 0; i < 4; i++) { _Fz[i] = Math.max(0.025 * W, _Fz[i]) * (1 - 0.35 * (c.bump[i] || 0)); sumFz += _Fz[i]; c.load[i] = _Fz[i] / (W / 4); }

  /* ---- what the driver asks of the wheels ---- */
  const drive = engine(c, ctl, u, h);
  // engine braking off the throttle, through the driven wheels
  let eb = 0;
  if (!ctl.thr && c.gear > 0 && Math.abs(u) > 0.8 && !air) eb = -Math.sign(u) * W * (c.stalled ? 0.025 : 0.04 + 0.035 * Math.min(1, (c.rpm - IDLE) / 4000));
  const Breq = c.bp * W * 1.12 * S.brake;
  const locked = !!ctl.hand && sp > 0.6;
  /* a burnout: brake and throttle together at a crawl. The axle that drives (the front on a front-driver, the rear on
     the rest) spins in place, the other is held on the brakes, and the steering swings the car round on the held axle.
     Let go of the brake with the throttle still in and it launches (no traction control for a moment) */
  const burn = !!ctl.burn && !air && sp < 7;
  if (burn) c.burnT += h; else { if (c.burnT > 0.3 && (ctl.thr || 0) > 0.4) c.launchT = 0.9; c.burnT = 0; }
  if (c.launchT > 0) c.launchT -= h;

  let Fx = 0, Fz = 0, tau = 0, absOn = 0, spinMax = 0, slipF = 0, slipR = 0;
  // rolling resistance and the air
  Fz += -CRR * W * clamp(u / 0.6, -1, 1) - S.kd * u * Math.abs(u); Fx += -S.kd * v * Math.abs(v) * 2;
  if (!air) {
    const d = ctl.steer, sd = Math.sin(d), cd = Math.cos(d);
    // the diff: open, each side gets half; the lock moves torque off a spinning wheel to the one that grips
    const cut = 1 - (c.escCut || 0), dRear = (1 - S.dF) * (drive * cut + eb), dFront = S.dF * (drive * cut + eb);
    const latMulR = 1 - 0.16 * c.drift * (ctl.thr || 0) * S.driftA;   // a held slide stays held on the throttle
    for (let i = 0; i < 4; i++) {
      const front = i < 2, x = S.wx[i], z = S.wz[i], s_ = front ? sd : 0, c_ = front ? cd : 1, bw = burn && front === S.fwd;
      const Fzi = _Fz[i], mi = S.mass * Fzi / sumFz;
      // the contact patch's velocity, in the wheel's own frame
      const vl = v + c.om * z, vu = u - c.om * x, wl = vl * c_ - vu * s_, wf = vu * c_ + vl * s_;
      let fl, ff;
      if (!front && locked) {
        // locked: sliding rubber, against the way the patch is moving
        const ss = Math.hypot(wl, wf), k = Math.min(mu * 0.82 * Fzi, mi * ss / h) / Math.max(ss, 0.05);
        fl = -wl * k; ff = -wf * k; slipR = 1; c.spin[i] = 0;
      } else {
        const muI = mu * (1 - 0.1 * (Fzi / (W / 4) - 1)) * (front ? 1.04 : 1.06);
        const cap = Math.max(1, muI * Fzi);
        // drive to this wheel (half the axle; the diff shifts some to the side with more grip)
        const ax = front ? dFront : dRear, other = _Fz[i ^ 1];
        let dr = ax / 2;
        if (ax !== 0) { const bias = (Fzi - other) / (Fzi + other); dr *= 1 + bias * S.lsd; }
        // traction control: keeps the driven wheel under the limit (and off it, once the car's sliding)
        if (dr > 0 && S.tcs > 0 && !bw && !(c.launchT > 0)) {
          let lim = cap * (1 - 0.22 * S.tcs);
          const slideA = Math.abs(beta) > 0.1 ? 1 - S.tcs * 0.55 * (1 - c.drift * 0.6) : 1;
          dr = Math.min(dr, lim * slideA + cap * 0.05);
        }
        // wheelspin past the limit
        const spinning = bw || (Math.abs(dr) > cap * 0.98 && Math.abs(wf) < 32 && dr * wf >= -0.5);
        c.spin[i] = spinning ? Math.min(1, c.spin[i] + h * (bw ? 8 : 5)) : Math.max(0, c.spin[i] - h * 3);
        if (c.spin[i] > spinMax) spinMax = c.spin[i];
        // brakes: shared by load (EBD), ABS backs off front brake pressure when steered so the nose still turns
        let bq = 0;
        const absK = front ? Math.max(0.35, 0.9 - 0.72 * Math.abs(sd)) : 0.78;
        if (Breq > 0 && Math.abs(wf) > 0.02 && !bw) {
          bq = Breq * Fzi / sumFz;
          if (bq > cap * absK) { bq = cap * absK; absOn = 1; }
          bq = Math.min(bq, mi * Math.abs(wf) / h);
        }
        ff = clamp(dr - Math.sign(wf) * bq, -cap, cap);
        // keep engine braking from pushing a braking wheel past the ABS limit
        if (bq > 0 && ff * wf < 0 && Math.abs(ff) > cap * absK) { ff = -Math.sign(wf) * cap * absK; absOn = 1; }
        const a = Math.atan2(wl, Math.max(Math.abs(wf), 0.2));
        const capLat = cap * 1.18;
        fl = -capLat * mf(a, front ? B_F : B_R) * (front ? 1 : latMulR);
        if (bw) { ff = cap * 0.18 * (ctl.thr || 0); fl *= 0.3; }   // burning rubber: little push, little side grip
        else if (spinning) {
          ff = Math.sign(ff) * cap * (0.9 - 0.08 * c.spin[i]);
          fl *= Math.sqrt(Math.max(0, 1 - (ff / cap) ** 2)) * 0.8;
        } else {
          // shared friction ellipse: braking and steering split available grip instead of braking starving lateral force
          const e = Math.hypot(ff / cap, fl / capLat);
          if (e > 1) { ff /= e; fl /= e; }
        }
        // never more than it takes to stop the patch sliding this step (no jitter when slow)
        const lim = mi * Math.abs(wl) / h; fl = clamp(fl, -lim, lim);
        if (front) slipF = Math.max(slipF, Math.abs(a)); else slipR = Math.max(slipR, Math.abs(a));
      }
      // into the car's frame
      const fx = ff * s_ + fl * c_, fz = ff * c_ - fl * s_;
      Fx += fx; Fz += fz; tau += z * fx - x * fz;
    }
  }

  /* ---- the driver aids ---- */
  if (air || u <= 3) c.escCut = 0;
  if (!air && u > 3) {
    const want = ctl.want || 0, thr = ctl.thr || 0;
    // drift state: on with a handbrake flick or once the tail is properly out under power; off once it's straight
    const into = want !== 0 && Math.sign(want) === -Math.sign(beta);
    const trig = (locked && sp > 7 && Math.abs(ctl.steer) > 0.04) || (c.drift > 0.05 && Math.abs(beta) > 0.14 && c.bp < 0.3) ||
      (Math.abs(beta) > 0.2 + 0.3 * S.esc && sp > 7 && thr > 0.3 && c.bp < 0.3);
    c.drift = trig ? Math.min(1, c.drift + h * 5) : Math.max(0, c.drift - h * (Math.abs(beta) < 0.12 ? 3.5 : c.bp > 0.3 ? 2 : 0.7));
    // stability: trim over-rotation back toward what the steering asks (strong under hard braking)
    const rT0 = u * Math.tan(ctl.steer) / S.L / (1 + 0.0005 * u * u), rMax = mu * G / Math.max(u, 1) * 1.18, rT = clamp(rT0, -rMax, rMax);
    const err = c.om - rT, over = err * (Math.sign(rT) || Math.sign(c.om)) > 0 || Math.sign(beta) === Math.sign(err) * -1;
    const escK = (S.esc + 0.55 * c.bp) * (1 - c.drift) * Math.min(1, sp / 8);
    if (over) tau += -escK * S.Iz * err * 4.5;
    // and it takes the power away while the car's over-rotating
    const cutT = over && thr > 0 ? clamp(escK * Math.abs(err) * 2.5 + escK * Math.max(0, Math.abs(beta) - 0.08) * 3, 0, 0.85) : 0;
    c.escCut = (c.escCut || 0) + (cutT - (c.escCut || 0)) * Math.min(1, h * 15);
    // drift assist: hold the angle the throttle asks for, damp the swing
    if (c.drift > 0.02) {
      const k = c.drift * S.driftA, sgn = Math.sign(beta) || -Math.sign(ctl.steer) || 1;
      const mag = clamp(0.24 + 0.26 * thr + (into ? 0.1 : 0) - (want !== 0 && !into ? 0.24 : 0) - 0.2 * c.bp, 0.05, 0.75);
      const bd = sgn * mag, dbeta = omVel - c.om;
      tau += -S.Iz * k * (8 * (bd - beta) - 3.2 * dbeta);
      // past ~60 degrees: pull it back hard (a spin is still possible on the cars with less help)
      if (Math.abs(beta) > 0.95) tau += S.Iz * Math.sign(beta) * (Math.abs(beta) - 0.95) * 16 * (0.3 + 0.7 * S.driftA);
    }
  }

  // integrate (in the car's frame, then back out)
  const sp0 = sp;
  u += Fz / S.mass * h; v += Fx / S.mass * h;
  if (!air) c.om += tau / S.Iz * h; else c.om *= 1 - h * 0.2;
  // the drift gives back some of the speed sideways rubber scrubs off, and the grip pulls the path round toward the nose
  if (c.drift > 0.05 && !air && c.bp < 0.1 && !locked) {
    const k = c.drift * S.driftA, sp1 = Math.hypot(u, v);
    if (sp1 < sp0 && sp1 > 1) { const back = (sp0 - sp1) * 0.62 * k; u *= (sp1 + back) / sp1; v *= (sp1 + back) / sp1; }
    const turn = clamp(-Math.atan2(v, Math.max(u, 0.5)), -1, 1) * 0.55 * k * h, ct = Math.cos(turn), st = Math.sin(turn);
    const u2 = u * ct - v * st; v = u * st + v * ct; u = u2;
  }
  // slow: the tyres just roll (a car crawling turns by its geometry, not by slip). Total speed, not forward speed:
  // a car sliding sideways is not crawling.
  // the burnout's swing: the steering turns it on the held axle (with a little wobble from the spinning tyres)
  if (burn) {
    const t = ctl.thr || 0, want = clamp(ctl.steer / 0.5, -1, 1), omT = (want * 2.3 + Math.sin(c.burnT * 9) * 0.12) * t;
    c.om += (omT - c.om) * Math.min(1, h * 5);
    v += ((S.fwd ? c.om * S.br : -c.om * S.af) - v) * Math.min(1, h * 12);
    u += (0.35 * t - u) * Math.min(1, h * 3);
  }
  const spN = Math.hypot(u, v);
  let ks = 0;
  if (!air && spN < 2.5 && !locked && !burn) { ks = 1 - spN / 2.5; const wk = u * Math.tan(ctl.steer) / S.L; c.om += (wk - c.om) * Math.min(1, ks * h * 30); v *= 1 - Math.min(1, ks * h * 20); }
  // stopped and held: stay put
  if (!air && spN < 0.25 && !ctl.thr && (brk > 0 || ctl.hand || ctl.park)) { u *= 0.3; v *= 0.3; c.om *= 0.3; }
  // back to the world: the velocity stays where it was pointing (the tyres turn it, not the heading),
  // except at a crawl, where rolling wheels carry it round with the car
  c.a += c.om * h;
  const sn2 = Math.sin(c.a), cs2 = Math.cos(c.a), s_ = sn + (sn2 - sn) * ks, c_ = cs + (cs2 - cs) * ks;
  c.vx = u * s_ + v * c_; c.vz = u * c_ - v * s_;
  c.x += c.vx * h; c.z += c.vz * h;
  // the forces the body feels (smoothed: what the springs see)
  const ax = Fx / S.mass, az = Fz / S.mass;
  c.axF += (az - c.axF) * Math.min(1, h * 10); c.ayF += (ax + u * c.om - c.ayF) * Math.min(1, h * 10);
  c.ayS += (ax - c.ayS) * Math.min(1, h * 8);   // the true sideways acceleration (what leans the body)
  c.speed = u; c.steer = ctl.steer; c.abs += ((absOn && c.bp > 0.2 ? 1 : 0) - c.abs) * Math.min(1, h * 12);
  c.slipF = Math.max(slipF, c.abs * 0.3); c.slipR = slipR;
  c.spinR = spinMax;
  c.wheelRot += u / S.R * h * (locked ? 0 : 1);
  // wheelspin turns only the driven wheels (carrender.js adds spinRot to the axles in spinAx: 1 front, 2 rear)
  if (burn || spinMax > 0.3) c.spinRot = (c.spinRot || 0) + h * 30 * Math.sign(drive || 1);
  c.spinAx = burn ? (S.fwd ? 1 : 2) : (S.dF > 0 ? 1 : 0) | (S.dF < 1 ? 2 : 0);
}

// the engine through the gearbox: the drive force at the wheels, and the revs (for the sound)
function engine(c, ctl, u, h) {
  const S = c.S, R = S.R;
  if (c.shift > 0) c.shift -= h;
  // reverse when asked and nearly stopped; forward again the same way
  if (ctl.rev && u < 0.8 && c.gear > 0) c.gear = -1;
  if (!ctl.rev && ctl.thr > 0 && c.gear < 0 && u > -0.8) c.gear = 1;
  let ratio;
  if (c.gear < 0) ratio = REV_RATIO;
  else {
    const rpmAt = (g) => Math.abs(u) / R * RATIOS[g - 1] * S.final * 60 / (2 * Math.PI);
    const rpm = rpmAt(c.gear), hold = (c.drift || 0) > 0.35 || (c.spinR || 0) > 0.3;   // sideways or spinning: hold the gear
    if (rpm > UP && c.gear < RATIOS.length && c.shift <= 0 && !(hold && rpm < REDLINE - 150)) { c.gear++; c.shift = 0.2; }
    else if (rpm < DOWN && c.gear > 1 && c.shift <= 0) { c.gear--; c.shift = 0.14; }
    // kickdown: floored with revs to spare a gear down
    else if (ctl.thr > 0.9 && c.gear > 1 && c.shift <= 0 && rpm < 3600 && rpmAt(c.gear - 1) < UP - 500) { c.gear--; c.shift = 0.16; }
    ratio = RATIOS[c.gear - 1];
  }
  const wheelRpm = Math.abs(u) / R * 60 / (2 * Math.PI), clutch = Math.min(1, Math.abs(u) / 4);
  const want = Math.max(IDLE, wheelRpm * ratio * S.final);
  // the revs: off the wheels once moving, free (and flaring with the throttle) at a standstill or while spinning
  const free = IDLE + (REDLINE - IDLE) * 0.55 * ctl.thr + (c.spinR || 0) * 1500;
  const target = Math.min(REDLINE + 80, want * clutch + free * (1 - clutch) + (c.spinR || 0) * 900);
  c.rpm += (target - c.rpm) * Math.min(1, h * (c.shift > 0 ? 5 : 12));
  // the limiter: cuts the spark for a moment at the redline
  if (c.rpm >= REDLINE) c.limiter = 0.06; else if (c.limiter > 0) c.limiter -= h;
  // a dead engine (cardamage.js): the revs die away and it drives nothing; a hurt one has less, and misfires
  if (c.stalled) { c.rpm += (0 - c.rpm) * Math.min(1, h * 2.5); return 0; }
  if (!ctl.thr) return 0;
  const rpm = Math.max(c.rpm, 2200), T = S.tq * curve(rpm) * ctl.thr * (c.shift > 0 ? 0.15 : 1) * (c.limiter > 0 ? 0.2 : 1) * (c.pwr ?? 1) * (c.miss > 0 ? 0.05 : 1);
  const F = T * ratio * S.final * 0.88 / R;
  if (c.gear < 0) return -Math.min(F, 7000) * (u < -9 ? 0 : 1);
  return u < -0.5 ? 0 : F;
}

/* the body on its springs, over the ground under each wheel. Wheel heights out in c.wy[4] (FL, FR, RL, RR).
   Returns the vertical speed of a landing (0 if it didn't land). */
const _gy = [0, 0, 0, 0], _d = [0, 0, 0, 0], _e = [0, 0, 0, 0];
export function ride(c, h, heightAt) {
  const S = c.S, sn = Math.sin(c.a), cs = Math.cos(c.a), m = c.m;
  for (let i = 0; i < 4; i++) { const lx = S.wx ? S.wx[i] : (i % 2 ? -1 : 1) * S.track / 2, lz = i < 2 ? m.axle[0] : m.axle[1]; _gy[i] = heightAt(c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs); }
  if (!c.wy) c.wy = [0, 0, 0, 0];
  if (!c.bump) c.bump = [0, 0, 0, 0];
  const front = (_gy[0] + _gy[1]) / 2, rear = (_gy[2] + _gy[3]) / 2, left = (_gy[0] + _gy[2]) / 2, right = (_gy[1] + _gy[3]) / 2;
  const gy = (front + rear) / 2, L = m.axle[0] - m.axle[1];
  const gp = Math.atan2(front - rear, L), gr = Math.atan2(left - right, S.track);
  c.gy = gy;   // the ground under it (the contact shadow and the headlight throw sit on this)
  const fz = S.fz || 1.35, zeta = S.zeta || 0.45, w0 = 2 * Math.PI * fz, wr = w0 * 1.25;   // roll stiffer than pitch: the anti-roll bars
  // bumps under each wheel: how much each corner's ground moved this frame against the others
  let landed = 0;
  if (c.wyP && c.airT <= 0 && h > 1e-6) {
    const d = _d, e = _e; let mean = 0;
    for (let i = 0; i < 4; i++) { d[i] = _gy[i] - c.wyP[i]; mean += d[i] / 4; }
    if (Math.abs(mean) < 1) {
      for (let i = 0; i < 4; i++) e[i] = d[i] - mean;
      for (let i = 0; i < 4; i++) if (Math.abs(e[i]) > 0.02) c.bump[i] = Math.max(c.bump[i], Math.min(1, Math.abs(e[i]) * 7));
      const eF = (e[0] + e[1]) / 2, eR = (e[2] + e[3]) / 2, eL = (e[0] + e[2]) / 2, eRt = (e[1] + e[3]) / 2;
      if (Math.abs(eF - eR) > 0.02) c.pv -= clamp((eF - eR) / L, -0.15, 0.15) * 9;
      if (Math.abs(eL - eRt) > 0.02) c.rv += clamp((eL - eRt) / S.track, -0.15, 0.15) * 9;
      // tripped: sliding sideways fast into a kerb, the leading wheels catch and it rolls over them
      const vl = c.vx * cs - c.vz * sn, lead = vl > 0 ? Math.max(e[0], e[2]) : Math.max(e[1], e[3]);
      if (Math.abs(vl) > 7.5 && lead > 0.06 && !c.flip && !c.tip) {
        const k = Math.abs(vl) - 7.5;
        c.flipV = (c.flipV || 0) - Math.sign(vl) * Math.min(8, 3 + k * 0.9); c.vy = Math.max(c.vy || 0, Math.min(4.5, 1.8 + k * 0.3)); c.airT = h; c.y = Math.max(c.y, gy);
        c.vx *= 0.82; c.vz *= 0.82;
      }
    }
  }
  c.wyP = c.wyP || [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { c.wyP[i] = _gy[i]; c.bump[i] *= Math.exp(-h * 9); }
  if (c.airT > 0) {   // in the air: ballistic until the ground comes back up to meet it
    if (!c.wet) c.vy -= G * h; c.y += c.vy * h; c.airT += h;   // wet: in the water, vehicles.js sets the sink rate itself
    if (c.lpV) c.lp = wrap((c.lp || 0) + c.lpV * h);   // turning end over end
    if (c.y <= gy) {
      landed = -c.vy; c.y = gy; c.hv -= Math.min(4, Math.max(0, -c.vy)) * 0.5; c.pv += (c.gp - gp) * 3; c.vy = 0; c.airT = 0; for (let i = 0; i < 4; i++) c.bump[i] = Math.min(1, landed / 6);
      if (c.lp) { const a = Math.abs(c.lp); if (a > 2.2) overOnRoof(c); else c.lpV *= a > 1 ? 0.3 : 0.4; }   // down on its roof, its nose, or near enough its wheels
    }
    else { c.gp += (gp * 0.2 - c.gp) * h; for (let i = 0; i < 4; i++) c.wy[i] = c.y - 0.08; return 0; }
  } else {
    const dy = gy - c.y;
    // off a crest going up, or over a real drop: it flies
    if ((dy < -0.01 && c.vy > 1.4) || dy < -0.55) { c.airT = h; c.vy = Math.max(c.vy, 0) * 0.95; c.y += c.vy * h; }
    else {
      // a kerb or a step: the springs take it (a jolt through the body); a slope carries it up and down
      // judged against what the slope predicts, so a steep ramp at a low frame rate isn't read as a kerb every frame
      const kick = dy - c.vy * h;
      if (Math.abs(kick) > 0.07) c.hv -= clamp(kick, -0.3, 0.3) * 7;
      else if (h > 1e-6) c.vy += (dy / h - c.vy) * Math.min(1, h * 32);   // keeps up with a ramp, so it carries off the top
      c.y = gy;
    }
  }
  // the ground's own slope, eased (the wheels sit on it; the body follows)
  c.gp += (gp - c.gp) * Math.min(1, h * 16); c.gr += (gr - c.gr) * Math.min(1, h * 16);
  // up on one end (c.lp: + nose down and tail up, pivoting on the front; − the other way): its weight brings it back
  // down onto the lifted wheels (a slam), or, past the balance point, on over onto its roof
  if (c.lp || c.lpV) {
    const s = c.lp ? Math.sign(c.lp) : Math.sign(c.lpV), th = Math.abs(c.lp || 0), hc = S.h || 0.55, d = (S.hl + Math.abs(m.axle[s > 0 ? 0 : 1])) / 2;
    const I = inPitch(c) + S.mass * (d * d + hc * hc);
    c.lpV += -s * S.mass * G * (d * Math.cos(th) - hc * Math.sin(th)) / I * h;
    c.lp = (c.lp || 0) + c.lpV * h;
    if (c.lp * s <= 0) {
      const v = Math.abs(c.lpV) * 1.6 * S.hl; c.lp = 0; c.lpV = 0;
      c.hv -= Math.min(4, v) * 0.5; c.pv += s * Math.min(1.5, v * 0.3); landed = Math.max(landed, v); for (let i = 0; i < 4; i++) c.bump[i] = Math.min(1, v / 6);
    } else if (th > Math.PI - 0.5) overOnRoof(c);
  }
  // springs: pitch from braking/accelerating (dive and squat), roll from cornering, heave from bumps
  // (roll: positive leans the roof to the right, so a left turn, ayS > 0, leans it out to the right)
  const tp = -c.axF * S.pitchK, tr = (c.ayS || 0) * S.rollK;
  const n = Math.max(1, Math.ceil(h / 0.01)), hh = h / n;   // sub-stepped: stiff springs at a low frame rate stay stable
  for (let k = 0; k < n; k++) {
    c.pv += ((tp - c.pitch) * w0 * w0 - 2 * zeta * w0 * c.pv) * hh; c.pitch += c.pv * hh;
    c.rv += ((tr - c.roll) * wr * wr - 2 * zeta * wr * c.rv) * hh; c.roll += c.rv * hh;
    c.hv += (-c.heave * (w0 * 1.3) ** 2 - 2 * 0.5 * w0 * 1.3 * c.hv) * hh; c.heave += c.hv * hh;
  }
  // bump stops
  if (Math.abs(c.pitch) > 0.15) { c.pitch = clamp(c.pitch, -0.15, 0.15); c.pv *= -0.3; }
  if (Math.abs(c.roll) > 0.16) { c.roll = clamp(c.roll, -0.16, 0.16); c.rv *= -0.3; }
  c.heave = clamp(c.heave, -0.12, 0.12);
  // rolling over: a corner harder than the track can hold the weight up (a van, a pickup on the limit) lifts the inside
  // wheels (c.tip, about the outside ones); past the balance point it goes over, and vehicles.js rolls it on as c.flip
  // (only the tall ones: a saloon grips out long before it could lift a wheel, so it goes over off kerbs and hits instead)
  if (c.airT > 0 || c.flip || S.track / 2 / S.h > 1.3) { c.tip = 0; c.tipV = 0; }
  else {
    const half = S.track / 2, hc = S.h, ay = c.ayS || 0;
    if (!c.tip) c.tipS = Math.sign(ay) || 1;
    const th = c.tip || 0, co = Math.cos(th), si = Math.sin(th), lat = ay * c.tipS;
    const acc = (lat * (hc * co + half * si) - G * 1.2 * (half * co - hc * si)) / (hc * hc + half * half);
    if (th > 0 || acc > 0) {
      c.tipV = (c.tipV || 0) + acc * h; c.tipV *= 1 - Math.min(1, h * 1.2); c.tip = th + c.tipV * h;
      if (c.tip <= 0) { c.tip = 0; c.tipV = 0; }
      else if (c.tip > Math.atan2(half, hc)) {
        c.flip = c.tipS * c.tip; c.flipV = c.tipS * Math.max(2.6, c.tipV); c.vy = Math.max(c.vy || 0, 1.3); c.airT = h; c.tip = 0; c.tipV = 0;
      }
    }
  }
  // the shell never goes into the road: the body pitches and rolls about its base, so its far corners (the bumpers,
  // the sills) drop by hl*pitch + hw*roll. Keep that inside the car's ground clearance, like a bump stop would.
  const room = (m.clear || 0.24) - 0.05 + Math.min(0, c.heave), reach = S.hl * Math.abs(c.pitch) + S.hw * Math.abs(c.roll);
  if (reach > room) {
    const k = Math.max(0, room) / reach;
    c.pitch *= k; c.roll *= k;
    if (c.pv * c.pitch > 0) c.pv *= -0.3;
    if (c.rv * c.roll > 0) c.rv *= -0.3;
  }
  for (let i = 0; i < 4; i++) c.wy[i] = _gy[i];
  return landed;
}

/* ---------------- collisions ----------------
   A car's outline: a box (half width hw, half length hl) about its centre. */
const corners = (c, out) => {
  const S = c.S, sn = Math.sin(c.a), cs = Math.cos(c.a), hw = S.hw, hl = S.hl;
  out.length = 0;
  for (const [lx, lz] of [[hw, hl], [-hw, hl], [-hw, -hl], [hw, -hl]]) out.push([c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs]);
  return out;
};
// corners as flat [x0, z0, x1, z1, ...] (no garbage: this runs for every pair of nearby boxes, every substep)
const _A = new Float64Array(8), _B = new Float64Array(8), _AX = new Float64Array(8), SX = [1, -1, -1, 1], SZ = [1, 1, -1, -1];
// separating axes between two turned boxes: { n: [x, z] from b toward a, depth, p: [x, z] contact } or null
export function boxBox(ax, az, aa, ahw, ahl, bx, bz, ba, bhw, bhl) {
  const A = boxPts(ax, az, aa, ahw, ahl, _A), B = boxPts(bx, bz, ba, bhw, bhl, _B), X = _AX;
  const sa = Math.sin(aa), ca = Math.cos(aa), sb = Math.sin(ba), cb = Math.cos(ba);
  X[0] = ca; X[1] = -sa; X[2] = sa; X[3] = ca; X[4] = cb; X[5] = -sb; X[6] = sb; X[7] = cb;
  let best = Infinity, n0 = 0, n1 = 0;
  for (let k = 0; k < 8; k += 2) {
    const nx = X[k], nz = X[k + 1];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < 8; i += 2) {
      const d = A[i] * nx + A[i + 1] * nz; if (d < a0) a0 = d; if (d > a1) a1 = d;
      const e = B[i] * nx + B[i + 1] * nz; if (e < b0) b0 = e; if (e > b1) b1 = e;
    }
    const o = Math.min(a1 - b0, b1 - a0); if (o <= 0) return null;
    if (o < best) { best = o; const s = (ax - bx) * nx + (az - bz) * nz >= 0 ? 1 : -1; n0 = nx * s; n1 = nz * s; }
  }
  // the contact: the corner of either box deepest into the other
  let px = 0, pz = 0, pd = -Infinity, got = false;
  for (let i = 0; i < 8; i += 2) { const x = A[i], z = A[i + 1], d = -((x - bx) * n0 + (z - bz) * n1); if (d > pd && inBox(x, z, bx, bz, ba, bhw + 0.02, bhl + 0.02)) { pd = d; px = x; pz = z; got = true; } }
  for (let i = 0; i < 8; i += 2) { const x = B[i], z = B[i + 1], d = (x - ax) * n0 + (z - az) * n1; if (d > pd && inBox(x, z, ax, az, aa, ahw + 0.02, ahl + 0.02)) { pd = d; px = x; pz = z; got = true; } }
  if (!got) { px = (ax + bx) / 2; pz = (az + bz) / 2; }
  return { n: [n0, n1], depth: best, p: [px, pz] };
}
function boxPts(x, z, a, hw, hl, out) { const sn = Math.sin(a), cs = Math.cos(a); for (let i = 0; i < 4; i++) { const lx = SX[i] * hw, lz = SZ[i] * hl; out[i * 2] = x + lx * cs + lz * sn; out[i * 2 + 1] = z - lx * sn + lz * cs; } return out; }
function inBox(x, z, bx, bz, ba, hw, hl) { const dx = x - bx, dz = z - bz, sn = Math.sin(ba), cs = Math.cos(ba), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; return Math.abs(lx) <= hw && Math.abs(lz) <= hl; }
// a circle (a post) against a car: { n (from the post toward the car), depth, p } or null
export function circleBox(c, x, z, r) {
  const S = c.S, sn = Math.sin(c.a), cs = Math.cos(c.a), dx = x - c.x, dz = z - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const qx = clamp(lx, -S.hw, S.hw), qz = clamp(lz, -S.hl, S.hl); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
  let nlx, nlz, depth;
  if (d > 1e-6) { if (d >= r) return null; nlx = -ex / d; nlz = -ez / d; depth = r - d; }
  else { const px = S.hw - Math.abs(lx), pz = S.hl - Math.abs(lz); if (px < pz) { nlx = lx >= 0 ? -1 : 1; nlz = 0; depth = px + r; } else { nlx = 0; nlz = lz >= 0 ? -1 : 1; depth = pz + r; } }
  // back to the world (the normal points from the post into the car)
  const n = [nlx * cs + nlz * sn, -nlx * sn + nlz * cs], p = [c.x + qx * cs + qz * sn, c.z - qx * sn + qz * cs];
  return { n, depth, p };
}
// a grid box (straight or turned) against a car, as two boxes
export function gridBox(c, o) {
  const S = c.S;
  if (o.ob) return boxBox(c.x, c.z, c.a, S.hw, S.hl, o.cx, o.cz, Math.atan2(-o.sn, o.cs), o.hx, o.hz);
  return boxBox(c.x, c.z, c.a, S.hw, S.hl, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, 0, (o.x1 - o.x0) / 2, (o.z1 - o.z0) / 2);
}

/* an impulse between car a and b (b null: the world) at contact p along n (pointing toward a).
   Returns the closing speed. e: restitution, f: friction (scrape) */
// the last impulse's push (N·s along n, on a): crash() turns it into pitch, roll and lift
export const IMP = { j: 0 };
export function impulse(a, b, n, p, e = 0.18, f = 0.35) {
  IMP.j = 0;
  const [nx, nz] = n, rax = p[0] - a.x, raz = p[1] - a.z;
  // velocity of the contact point on each body: v + w x r (w about y: (w*rz, -w*rx))
  let vax = a.vx + a.om * raz, vaz = a.vz - a.om * rax, vbx = 0, vbz = 0, rbx = 0, rbz = 0;
  if (b) { rbx = p[0] - b.x; rbz = p[1] - b.z; vbx = b.vx + b.om * rbz; vbz = b.vz - b.om * rbx; }
  const rvx = vax - vbx, rvz = vaz - vbz, vn = rvx * nx + rvz * nz;
  if (vn >= 0) return 0;
  // metal crumples rather than springs: the harder the hit, the less of it comes back
  if (vn < -4) e *= Math.max(0.2, 1 - (-vn - 4) / 12);
  const ia = 1 / a.S.mass, Ia = 1 / a.S.Iz, ib = b ? 1 / b.S.mass : 0, Ib = b ? 1 / b.S.Iz : 0;
  // r x n (scalar, about y, with this frame's sign): rz*nx - rx*nz
  const ran = raz * nx - rax * nz, rbn = rbz * nx - rbx * nz;
  const k = ia + ran * ran * Ia + ib + rbn * rbn * Ib, j = -(1 + e) * vn / k; IMP.j = j;
  apply(a, j * nx, j * nz, raz, rax, ia, Ia, 1);
  if (b) apply(b, j * nx, j * nz, rbz, rbx, ib, Ib, -1);
  // friction along the contact
  const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, rat = raz * tx - rax * tz, rbt = rbz * tx - rbx * tz;
  const kt = ia + rat * rat * Ia + ib + rbt * rbt * Ib; let jt = -vt / kt; jt = clamp(jt, -f * j, f * j);
  apply(a, jt * tx, jt * tz, raz, rax, ia, Ia, 1);
  if (b) apply(b, jt * tx, jt * tz, rbz, rbx, ib, Ib, -1);
  return -vn;
}
function apply(c, jx, jz, rz, rx, im, Ii, s) { c.vx += s * jx * im; c.vz += s * jz * im; c.om += s * (rz * jx - rx * jz) * Ii; }

/* a kinematic car (traffic on rails): moved by its speed and steering on the bicycle model, with its
   velocity and yaw rate kept up to date so it can be handed to the full model at any moment */
export function kin(c, h) {
  const S = c.S, L = S.L, w = c.speed / L * Math.tan(c.steer || 0), u0 = c._u ?? c.speed;
  c.a += w * h; const sn = Math.sin(c.a), cs = Math.cos(c.a);
  c.vx = sn * c.speed; c.vz = cs * c.speed; c.om = w;
  c.x += c.vx * h; c.z += c.vz * h;
  c.axF += ((c.speed - u0) / Math.max(h, 1e-4) - c.axF) * Math.min(1, h * 6); c.ayF += (c.speed * w - c.ayF) * Math.min(1, h * 6); c.ayS = c.ayF;
  c._u = c.speed; c.wheelRot += c.speed / S.R * h;
}

/* a hard hit from another car (n: the push on c, unit, toward c; v: the closing speed). Past ~13 m/s it leaves the
   ground; hit from the side it rolls away from the hit (the roof goes the way it's shoved). The lighter car flies more. */
/* a crash, through the body. J (N·s) is the push the contact gave this car along n (into it; impulse() leaves it in
   IMP.j), landing yc metres above the car's base, not at its centre of mass (S.h up). Below it, a push back dives the
   nose and kicks the tail up (a push from behind rocks it back); a push across leans it toward the hit while the
   tyres, gripping, trip it the other way. The springs swallow what they can; past their travel one end leaves the road
   (c.lp, ride() takes it on from there: back down with a slam, or up and over onto its roof), and a roll with the
   energy to lift it over its wheels goes over. up: the share of J that points up (a nose riding up the other car).
   All of it from the impulse: a tap barely rocks it, a wall at motorway speed stands it on its nose */
export function crash(c, n, J, yc, up = 0) {
  if (!c.S || !(J > 0) || c.wet || Math.abs(c.flip || 0) > 1.1) return;
  const S = c.S, m = S.mass, sn = Math.sin(c.a), cs = Math.cos(c.a), hc = S.h || 0.55, arm = hc - yc;
  const jl = J * (n[0] * sn + n[1] * cs), js = J * (n[0] * cs - n[1] * sn);   // along the car (+ forward), across it (+ toward local +x)
  const trip = Math.sign(js) * Math.min(Math.abs(js) * 0.5, 0.9 * m * G * 0.12);   // the tyres' grip for the moment of the hit
  rock(c, -jl * arm, js * arm - trip * hc);
  if (up > 0) { c.vy = Math.max(c.vy || 0, 0) + J * up / m; if (c.vy > 0.6) c.airT = Math.max(c.airT || 0, 0.01); }
}
// a jolt up through one corner (a wheel over a stump, the floor onto something): J (N·s, up) at (lx, lz), car frame
export function jolt(c, J, lx, lz) {
  if (!c.S || !(J > 0) || Math.abs(c.flip || 0) > 1.1) return;
  rock(c, -J * lz, J * lx);   // first, on its wheels: the springs take the rock before it leaves the road
  c.vy = Math.max(c.vy || 0, 0) + J / c.S.mass; if (c.vy > 0.6) c.airT = Math.max(c.airT || 0, 0.01);
}
const inPitch = (c) => c.S.mass * ((2 * c.S.hl) ** 2 + (c.m ? c.m.cab.roof : 1.4) ** 2) / 12;
const inRoll = (c) => c.S.mass * ((2 * c.S.hw) ** 2 + (c.m ? c.m.cab.roof : 1.4) ** 2) / 12;
// an angular kick (N·m·s) to the body: Lp pitch (+ nose down), Lr roll (+ roof to the right, local −x). In the air it
// spins about its middle; on its wheels the springs take what their travel allows, and the rest turns it about the
// wheels it stays on (an end, a side), which is far heavier to swing than about its middle
function rock(c, Lp, Lr) {
  const S = c.S, m = S.mass, hc = S.h || 0.55, Ic = inPitch(c), Rc = inRoll(c);
  if (c.airT > 0) { c.lpV = (c.lpV || 0) + Lp / Ic; c.flipV = (c.flipV || 0) + Lr / Rc; return; }   // nothing under it to push back
  const w0 = 2 * Math.PI * (S.fz || 1.35), room = Math.max(0.03, (c.m ? c.m.clear || 0.24 : 0.24) - 0.05);
  // pitch: the springs' travel (no further than the bumpers have room to the road), then one end comes up
  const ws = Math.min(0.15, room / S.hl) * w0, wp = Lp / Ic;
  if (Math.abs(wp) <= ws) c.pv += wp;
  else {
    const s = Math.sign(wp), d = (S.hl + Math.abs(c.m ? c.m.axle[s > 0 ? 0 : 1] : S.hl * 0.6)) / 2;
    c.pv += s * ws; c.lpV = (c.lpV || 0) + (Lp - s * ws * Ic) / (Ic + m * (d * d + hc * hc));
  }
  // roll: the springs, then up on two wheels; with the energy to lift its middle over the wheels, it goes over
  const wsr = 0.16 * w0 * 1.25, wr = Lr / Rc;
  if (Math.abs(wr) <= wsr) { c.rv += wr; return; }
  c.rv += Math.sign(wr) * wsr;
  const hw = S.track / 2, Ie = Rc + m * (hw * hw + hc * hc), ex = (Math.abs(Lr) - wsr * Rc) / Ie, rise = Math.hypot(hw, hc) - hc;
  if (0.5 * Ie * ex * ex > m * G * rise) { c.flipV = (c.flipV || 0) + Math.sign(wr) * ex; c.vy = Math.max(c.vy || 0, Math.sqrt(2 * G * rise)); c.airT = Math.max(c.airT || 0, 0.01); }
  else c.hv = (c.hv || 0) - Math.min(1.5, ex * 0.6);   // rocks up onto two wheels and drops back
}
function overOnRoof(c) { c.a = wrap(c.a + Math.PI); c.flip = wrap((c.flip || 0) + Math.PI); c.lp = 0; c.lpV = 0; c.flipV = 0; c.vx *= 0.6; c.vz *= 0.6; c.om *= 0.5; }
