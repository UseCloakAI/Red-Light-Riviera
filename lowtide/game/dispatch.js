/* The department's brain, kept apart from the officers themselves (police.js):

   - Difficulty: Easy (default) or Normal, from Settings > Police. Every knob the overhaul added reads from here.
   - Search cells: when they lose you, the roads around where you were last seen are cut into ~40 m cells.
     Each unit takes the nearest cell nobody has checked (leaning the way you were heading) and clears it by
     driving or walking it. Cleared cells go grey on the radar, so you can watch the net close.
   - Perimeter posts: points on a ring round the last known position, at road points, for parked units.

   Nothing here runs per frame: cells are cut once when the case changes, then only looked up. */

const pick = (L) => L[(Math.random() * L.length) | 0];
const rnd = (a, b) => a + Math.random() * (b - a);

export const DIFFS = {
  easy: {
    name: "Easy",
    spotMin: 1.2,          // seconds of "suspicious" before an officer is sure it's you
    radio: [1.5, 3.0],     // seconds from a sighting to the call going out on the radio
    aim: 0.72,             // multiplier on every police hit chance
    searchCap: 15,         // seconds of cold search per star before they give up
    perim: 2,              // parked perimeter units (also capped by the quality tier's officer pool)
    lightMul: 0.65         // sight range in the dark / heavy rain (1 = no change)
  },
  normal: {
    name: "Normal",
    spotMin: 0.7, radio: [0.8, 1.5], aim: 1.0, searchCap: 25, perim: 4, lightMul: 0.8
  }
};
export function difficulty() {
  const S = typeof window !== "undefined" && window.LT_SET;
  const v = S && S.get ? S.get("police") : null;
  return v === "normal" ? DIFFS.normal : DIFFS.easy;
}
export const radioDelay = (D) => rnd(D.radio[0], D.radio[1]);

export const RADIO = {
  sus: ["Hold on... that might be them.", "Dispatch, stand by, possible eyes on.", "Wait. Is that our suspect?"],
  call: ["Dispatch, I have eyes on the suspect!", "Suspect spotted, all units!", "Got them! Sending my location!"],
  lostSpotter: ["Unit's not answering...", "Dispatch, lost contact with a unit."],
  cell: ["Block's clear.", "Nothing here, moving on.", "Area clear, next block."],
  perimeter: ["Perimeter's up, nobody gets out.", "Units holding the corners.", "Setting up a perimeter."],
  heard: ["Shots heard, moving to check.", "Dispatch, shots in my area.", "Heard gunfire, heading over."],
  cold: ["Dispatch, possible break-in reported. Units respond.", "We've got a robbery call, suspect is gone."]
};
export const line = (k) => pick(RADIO[k]);

const CELL = 40;

export class SearchGrid {
  constructor(lanes) {
    // every other lane point, once: the cells are cut from these
    const xs = [], zs = [];
    for (const l of lanes || []) for (let i = 0; i < l.pts.length; i += 2) { xs.push(l.pts[i].x); zs.push(l.pts[i].z); }
    this.px = Float32Array.from(xs); this.pz = Float32Array.from(zs);
    this.cells = []; this.cx = 0; this.cz = 0; this.r = 0;
  }
  // cut the roads within r of (cx, cz) into cells; (hx, hz) = where they think you were heading
  build(cx, cz, r, hx = cx, hz = cz) {
    const map = new Map(), r2 = r * r;
    for (let i = 0; i < this.px.length; i++) {
      const x = this.px[i], z = this.pz[i], dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz > r2) continue;
      const k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
      let c = map.get(k);
      if (!c) map.set(k, c = { gx: Math.floor(x / CELL), gz: Math.floor(z / CELL), x, z, best: Infinity, done: false, owner: -1 });
      // the cell's point: the road point nearest the middle of the cell
      const mx = (c.gx + 0.5) * CELL, mz = (c.gz + 0.5) * CELL, d = (x - mx) ** 2 + (z - mz) ** 2;
      if (d < c.best) { c.best = d; c.x = x; c.z = z; }
    }
    this.cells = [...map.values()];
    this.cx = cx; this.cz = cz; this.r = r; this.hx = hx; this.hz = hz;
    return this.cells.length;
  }
  clearAll() { this.cells = []; }
  // the cell a unit should check next: near it, toward where you were heading, and nobody else's
  assign(owner, ux, uz) {
    let best = null, bs = Infinity;
    for (const c of this.cells) {
      if (c.done || (c.owner >= 0 && c.owner !== owner)) continue;
      const s = Math.hypot(c.x - ux, c.z - uz) + 0.6 * Math.hypot(c.x - this.hx, c.z - this.hz);
      if (s < bs) { bs = s; best = c; }
    }
    for (const c of this.cells) if (c.owner === owner && c !== best) c.owner = -1;
    if (best) best.owner = owner;
    return best;
  }
  // anyone near a cell's point clears it; returns how many it cleared
  clearNear(x, z, r) {
    let n = 0;
    for (const c of this.cells) if (!c.done && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r && Math.hypot(c.x - x, c.z - z) < r) { c.done = true; c.owner = -1; n++; }
    return n;
  }
  get progress() { if (!this.cells.length) return 0; let n = 0; for (const c of this.cells) if (c.done) n++; return n / this.cells.length; }
  get finished() { return this.cells.length > 0 && this.cells.every((c) => c.done); }
  // for the radar: square cells, grey once they're cleared
  radar() { return this.cells.map((c) => ({ x: (c.gx + 0.5) * CELL, z: (c.gz + 0.5) * CELL, s: CELL, done: c.done })); }
  // n posts on a ring round (cx, cz): road points about r out, spread round the circle
  posts(cx, cz, r, n) {
    const out = [], a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2, tx = cx + Math.cos(a) * r, tz = cz + Math.sin(a) * r;
      let bi = -1, bd = Infinity;
      for (let i = 0; i < this.px.length; i++) {
        const dx = this.px[i] - tx, dz = this.pz[i] - tz; if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue;
        const d = dx * dx + dz * dz, rr = Math.hypot(this.px[i] - cx, this.pz[i] - cz);
        if (rr < r * 0.65 || rr > r * 1.35) continue;
        if (d < bd) { bd = d; bi = i; }
      }
      if (bi >= 0 && !out.some((p) => Math.hypot(p.x - this.px[bi], p.z - this.pz[bi]) < 25)) out.push({ x: this.px[bi], z: this.pz[bi] });
    }
    return out;
  }
}
