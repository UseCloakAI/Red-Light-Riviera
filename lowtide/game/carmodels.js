/* The cars of Vela Keys: six original models (and two liveries), each built from its side profile.

   A model is cut along its length into sections. The nose and the tail are solid extrusions of the profile with
   rounded edges; the cabin is a tub (door skins each side, sills, a floor) so you can see into it; over the cabin
   sits the greenhouse (A, B and C pillars, the roof, window frames) and its glass, which you can see through. Inside:
   seats, a dashboard, a steering wheel, a console; outside: bumpers, a grille, mirrors, handles, plates, the lamps.
   The plan is rounded at the corners and the sides bow out a little below the belt and tuck in above it.

   Everything is flat-shaded with colours per vertex (PS1). Two extra attributes: aPaint (1 where the body colour
   shows, 0 on trim, glass surrounds, tyres, interior) and aGlow (lamps that light themselves). The shell is
   subdivided to a fine, even mesh for a car that's been hit, so a dent has vertices to move; the subdivided shell
   lies exactly on the clean one (flat shading, the same faces split), so a car never changes model or looks any
   cheaper when it's hurt, it only dents.

   Car frame: +z forward, +y up, +x the driver's side (Vela Keys drives on the right, wheel on the left). */
import * as THREE from "three";
import { bakePS1Canvas } from "./ps1.js?v=dev";

const TRIM = [0.09, 0.09, 0.1], CHROME = [0.62, 0.63, 0.66], RUBBER = [0.06, 0.06, 0.065], DASH = [0.11, 0.11, 0.12];

/* ---------------- the models ---------------- */
// outline: the side silhouette from the front bottom corner, up and over the top, to the rear bottom corner
// (the bottom edge and the wheel arches are added). cab: the cabin tub's ends (zr..zf) and the greenhouse
// (roof from zrr to zrf at roof height, belt line at belt). Physics in SI units.
export const MODELS = [
  { id: "marlin", name: "Snapper", brand: "varo", kind: "saloon", L: 4.66, W: 1.84, wheelR: 0.34, axle: [1.42, -1.36], track: 1.56, clear: 0.24, doors: 4,
    outline: [[2.33, 0.26], [2.35, 0.56], [2.28, 0.78], [1.95, 0.86], [1.0, 0.95], [-1.25, 0.95], [-2.18, 0.92], [-2.32, 0.82], [-2.34, 0.54], [-2.3, 0.26]],
    cab: { zr: -1.25, zf: 1.0, zrr: -0.68, zrf: 0.32, belt: 0.95, roof: 1.44, zB: -0.12, inset: 0.17 },
    lamps: { head: [2.3, 0.66, 0.62], tail: [-2.33, 0.76, 0.66] }, seat: [0.38, 0.58, 0.1], wheelAt: [0.38, 1.02, 0.5],
    phys: { mass: 1450, power: 150, top: 52, grip: 1.0, cg: 0.52, drag: 0.36, brake: 1.0 } },
  { id: "skiff", name: "Skiff", brand: "pico", kind: "hatchback", L: 3.92, W: 1.74, wheelR: 0.31, axle: [1.22, -1.2], track: 1.48, clear: 0.22, doors: 4,
    outline: [[1.96, 0.24], [1.98, 0.54], [1.9, 0.76], [1.55, 0.84], [0.86, 0.93], [-1.62, 0.94], [-1.92, 0.9], [-1.97, 0.72], [-1.96, 0.46], [-1.92, 0.24]],
    cab: { zr: -1.62, zf: 0.86, zrr: -1.36, zrf: 0.14, belt: 0.93, roof: 1.44, zB: -0.28, inset: 0.15, hatch: true },
    lamps: { head: [1.95, 0.64, 0.58], tail: [-1.95, 0.78, 0.64] }, seat: [0.36, 0.56, -0.06], wheelAt: [0.36, 1.0, 0.34],
    phys: { mass: 1080, power: 90, top: 46, grip: 0.98, cg: 0.5, drag: 0.34, brake: 1.0 } },
  { id: "heron", name: "Heron", brand: "halvard", kind: "estate", L: 4.82, W: 1.84, wheelR: 0.34, axle: [1.48, -1.4], track: 1.56, clear: 0.24, doors: 4,
    outline: [[2.41, 0.26], [2.43, 0.56], [2.36, 0.78], [2.02, 0.86], [1.08, 0.95], [-2.22, 0.95], [-2.39, 0.9], [-2.42, 0.54], [-2.38, 0.26]],
    cab: { zr: -2.22, zf: 1.08, zrr: -2.02, zrf: 0.38, belt: 0.95, roof: 1.46, zB: -0.06, zB2: -1.02, inset: 0.16, hatch: true },
    lamps: { head: [2.38, 0.66, 0.62], tail: [-2.41, 0.78, 0.68] }, seat: [0.38, 0.58, 0.16], wheelAt: [0.38, 1.02, 0.56],
    phys: { mass: 1560, power: 140, top: 50, grip: 0.97, cg: 0.55, drag: 0.37, brake: 1.0 } },
  { id: "tarpon", name: "Tarpon", brand: "bulwark", kind: "pickup", L: 5.2, W: 1.96, wheelR: 0.39, axle: [1.66, -1.62], track: 1.68, clear: 0.34, doors: 2,
    outline: [[2.6, 0.38], [2.62, 0.68], [2.56, 0.98], [2.15, 1.08], [1.05, 1.14], [-0.45, 1.14], [-2.56, 1.12], [-2.6, 0.92], [-2.6, 0.56], [-2.56, 0.38]],
    cab: { zr: -0.45, zf: 1.05, zrr: -0.38, zrf: 0.42, belt: 1.14, roof: 1.76, zB: -0.42, inset: 0.15, flatBack: true },
    bed: { z0: -2.56, z1: -0.5, floor: 0.82 },
    lamps: { head: [2.6, 0.86, 0.66], tail: [-2.6, 0.94, 0.78] }, seat: [0.42, 0.8, -0.05], wheelAt: [0.42, 1.2, 0.52],
    phys: { mass: 2050, power: 190, top: 47, grip: 0.92, cg: 0.72, drag: 0.46, brake: 0.95 } },
  { id: "barracuda", name: "Moray", brand: "ardent", kind: "coupe", L: 4.7, W: 1.9, wheelR: 0.35, axle: [1.45, -1.4], track: 1.62, clear: 0.2, doors: 2,
    outline: [[2.35, 0.22], [2.38, 0.48], [2.3, 0.64], [1.85, 0.76], [0.78, 0.86], [-1.55, 0.88], [-2.18, 0.86], [-2.34, 0.76], [-2.35, 0.48], [-2.3, 0.22]],
    cab: { zr: -1.55, zf: 0.78, zrr: -0.62, zrf: 0.02, belt: 0.86, roof: 1.26, zB: -0.62, inset: 0.19 },
    lamps: { head: [2.34, 0.56, 0.64], tail: [-2.35, 0.7, 0.7] }, seat: [0.4, 0.46, -0.33], wheelAt: [0.4, 0.88, 0.06],
    phys: { mass: 1480, power: 290, top: 66, grip: 1.12, cg: 0.46, drag: 0.32, brake: 1.15 } },
  { id: "pelican", name: "Pelican", brand: "ostra", kind: "van", L: 5.0, W: 1.98, wheelR: 0.37, axle: [1.62, -1.48], track: 1.7, clear: 0.28, doors: 2,
    outline: [[2.5, 0.3], [2.52, 0.6], [2.44, 0.9], [2.05, 1.02], [1.08, 1.08], [-0.15, 1.1], [-0.22, 1.98], [-2.38, 1.98], [-2.48, 1.84], [-2.5, 0.6], [-2.46, 0.3]],
    cab: { zr: -0.22, zf: 1.08, zrr: -0.22, zrf: 0.42, belt: 1.08, roof: 1.98, zB: -0.2, inset: 0.1, flatBack: true },
    cargo: true,
    lamps: { head: [2.5, 0.78, 0.68], tail: [-2.51, 0.98, 0.84] }, seat: [0.44, 0.78, 0.0], wheelAt: [0.44, 1.18, 0.56],
    phys: { mass: 2250, power: 160, top: 40, grip: 0.9, cg: 0.85, drag: 0.55, brake: 0.9 } }
];
// three liveries: the island's police cruiser, tactical SWAT van, and cabs (their own colours, built in)
MODELS.push(Object.assign({}, MODELS[0], { id: "cruiser", name: "Safety Cruiser", livery: "police", phys: Object.assign({}, MODELS[0].phys, { power: 210, top: 60, grip: 1.08 }) }));
MODELS.push(Object.assign({}, MODELS[5], { id: "swat", name: "MKPD Tactical", livery: "swat", phys: Object.assign({}, MODELS[5].phys, { mass: 2800, power: 260, top: 52, grip: 1.02 }) }));
MODELS.push(Object.assign({}, MODELS[0], { id: "cab", name: "Keys Cab", livery: "taxi" }));
// each model's own touches (buildModel) and its wheels (wheelGeometry): alloy, steel (with a hubcap), sport (fine spokes)
export const STYLE = {
  marlin: { wheel: "alloy", chrome: true, antenna: true }, cab: { wheel: "steel", antenna: true }, cruiser: { wheel: "steelBlack", antenna: true, spot: true },
  skiff: { wheel: "steel", hatch: true }, heron: { wheel: "alloy", rails: true, chrome: true }, tarpon: { wheel: "steel", truck: true, round: true },
  barracuda: { wheel: "sport", sport: true }, pelican: { wheel: "steel", van: true, round: true }, swat: { wheel: "steelBlack", van: true, round: true, spot: true }
};
export const MODEL = Object.fromEntries(MODELS.map((m, i) => [m.id, Object.assign(m, { index: i })]));
// how common each is on the street, and the paints each comes in
export const STREET = [["marlin", 26], ["skiff", 22], ["heron", 12], ["tarpon", 12], ["barracuda", 7], ["pelican", 10], ["cab", 7]];
export const PAINTS = {
  default: [0xC23B2A, 0x2F5D8C, 0xE8E2D6, 0x2a2a2e, 0x8a8d92, 0x3F7A4A, 0xD9A441, 0x6a2a4a, 0x7a9ab8, 0xa8a08a, 0x5a3a2a, 0xf0f0f0, 0x3a5a6a, 0x8a2a2a],
  pelican: [0xf0f0f0, 0xe8e2d6, 0xa8a08a, 0x2F5D8C, 0x3a5a3a, 0x8a8d92],
  tarpon: [0x8a2a2a, 0x2a2a2e, 0xf0f0f0, 0x3a5a3a, 0x5a3a2a, 0x2F5D8C, 0xa8a08a],
  barracuda: [0xC23B2A, 0xE0C030, 0x2a2a2e, 0x2F5D8C, 0xf0f0f0, 0x3F7A4A, 0xd96a1a]
};
export function pickModel(R) { const tot = STREET.reduce((a, s) => a + s[1], 0); let r = R() * tot; for (const [id, w] of STREET) { r -= w; if (r <= 0) return MODEL[id]; } return MODEL.marlin; }
export function pickPaint(m, R) { if (m.livery) return 0xffffff; const P = PAINTS[m.id] || PAINTS.default; return P[(R() * P.length) | 0]; }
// human-readable car description for police radio & PA drones ("a red coupe", "a stolen police cruiser")
const KIND_WORD = { saloon: "sedan", hatchback: "hatchback", estate: "station wagon", pickup: "pickup truck", coupe: "coupe", van: "van" };
export function describeCar(c) {
  if (!c || !c.m) return "a vehicle";
  if (c.m.livery === "police") return "a stolen police cruiser";
  if (c.m.livery === "swat") return "a stolen tactical van";
  if (c.m.livery === "taxi") return "a yellow cab";
  const col = new THREE.Color(c.paint ?? 0x8a8d92), hsl = {}; col.getHSL(hsl);
  let name = "grey";
  if (hsl.l > 0.65) name = "white";
  else if (hsl.l < 0.06) name = "black";
  else if (hsl.s < 0.14) name = hsl.l > 0.32 ? "silver" : "grey";
  else if (hsl.h < 0.04 || hsl.h > 0.94) name = hsl.l < 0.16 ? "maroon" : "red";
  else if (hsl.h < 0.1) name = hsl.l < 0.16 ? "brown" : "orange";
  else if (hsl.h < 0.18) name = hsl.l > 0.3 ? "yellow" : "tan";
  else if (hsl.h < 0.45) name = "green";
  else if (hsl.h < 0.68) name = "blue";
  else name = "purple";
  const word = KIND_WORD[c.m.kind] || c.m.kind || "car";
  const brand = (BRANDS[c.m.brand] || {}).name;
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name} ${brand ? brand + " " : ""}${word}`;
}

/* ---------------- building ---------------- */
// a polygon clipped to z0 <= z <= z1 (Sutherland-Hodgman, twice)
function clipZ(poly, z0, z1) {
  const half = (P, keep, cut) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = keep(a), ib = keep(b); if (ia) out.push(a); if (ia !== ib) { const t = (cut - a[0]) / (b[0] - a[0]); out.push([cut, a[1] + (b[1] - a[1]) * t]); } } return out; };
  return half(half(poly, (p) => p[0] >= z0, z0), (p) => p[0] <= z1, z1);
}
// the whole side silhouette: the outline over the top, then the bottom edge with an arch over each wheel
function silhouette(m) {
  const pts = m.outline.map((p) => p.slice()), y0 = m.clear, r = m.wheelR + 0.07;
  const rear = pts[pts.length - 1][0], front = pts[0][0], bottom = [];
  const arch = (z) => { const o = []; for (let k = 0; k <= 8; k++) { const a = Math.PI * (k / 8); o.push([z - Math.cos(a) * r, Math.max(y0, m.wheelR + Math.sin(a) * r * 0.98)]); } return o; };
  bottom.push([rear + 0.04, y0]);
  for (const az of [m.axle[1], m.axle[0]]) bottom.push(...arch(az));
  bottom.push([front - 0.04, y0]);
  return pts.concat(bottom);
}
// where the nose (front) or the tail meets a height y: the outermost z of the outline there
function faceZ(m, y, front) {
  let best = front ? -9 : 9; const o = m.outline;
  for (let i = 0; i < o.length - 1; i++) { const [z0, y0] = o[i], [z1, y1] = o[i + 1]; if ((y0 - y) * (y1 - y) > 0 || y0 === y1) continue; const z = z0 + (z1 - z0) * (y - y0) / (y1 - y0); best = front ? Math.max(best, z) : Math.min(best, z); }
  return best === 9 || best === -9 ? (front ? o[0][0] : o[o.length - 1][0]) : best;
}
const tumble = (m, y) => { const c = m.cab, k = Math.max(0, Math.min(1, (y - c.belt) / (c.roof - c.belt))); return 1 - (c.inset / (m.W / 2)) * k; };

class Parts {
  constructor() { this.list = []; }
  // geo: any geometry; col: [r,g,b]; paint 0/1; glow 0/1; shell: true if it should take dents (subdivided)
  add(geo, col, paint = 0, glow = 0, shell = false) { const g = geo.index ? geo.toNonIndexed() : geo; g.userData = { col, paint, glow, shell }; this.list.push(g); return g; }
  box(w, h, d, x, y, z, col, paint = 0, glow = 0, shell = false) { return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col, paint, glow, shell); }
  // a bar from a to b (vectors), square section t
  bar(a, b, t, col, paint = 0, shell = false) {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.BoxGeometry(t, t, L);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
    g.applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return this.add(g, col, paint, 0, shell);
  }
  // a flat polygon (world points, wound either way), double-sided by duplicating
  poly(pts, col, paint = 0, glow = 0) {
    const pos = []; for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) pos.push(p.x, p.y, p.z);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); return this.add(g, col, paint, glow);
  }
  // a flush-mitered 8-vertex prism (bot quad b0..b3 -> top quad t0..t3, outward-wound)
  prism(b0, b1, b2, b3, t0, t1, t2, t3, col, paint = 0, glow = 0, shell = false) {
    const pos = [];
    const q = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) pos.push(p.x, p.y, p.z); };
    q(b0, b1, t1, t0); q(b1, b2, t2, t1); q(b2, b3, t3, t2); q(b3, b0, t0, t3);
    q(t0, t1, t2, t3); q(b3, b2, b1, b0);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return this.add(g, col, paint, glow, shell);
  }
}
// extrude a side polygon across x0..x1 with ZERO silhouette bloat so nose, cabin, doors and tail meet 100% flush;
// optional taper(x, y, z) smoothly narrows the nose/tail corners and matches cargo-box tumblehome
function extrude(poly, x0, x1, taper = null) {
  const s = new THREE.Shape(poly.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, x1 - x0), bevelEnabled: false, curveSegments: 4 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i), y = p.getY(i), w = p.getZ(i);
    let x = x0 + w;
    if (taper) x = taper(x, y, z);
    p.setXYZ(i, x, y, z);
  }
  let h = g.index ? g.toNonIndexed() : g; const q = h.attributes.position;
  for (let i = 0; i < q.count; i += 3) { const x = q.getX(i + 1), y = q.getY(i + 1), z = q.getZ(i + 1); q.setXYZ(i + 1, q.getX(i + 2), q.getY(i + 2), q.getZ(i + 2)); q.setXYZ(i + 2, x, y, z); }
  h.deleteAttribute("normal"); h.deleteAttribute("uv"); return h;
}
// split long triangles so a shell is fine enough to dent (and every car is the same, dented or not)
function subdivide(g, maxEdge) {
  const P = Array.from(g.attributes.position.array), out = [];
  const tri = (a, b, c, depth) => {
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), ab = d(a, b), bc = d(b, c), ca = d(c, a), mx = Math.max(ab, bc, ca);
    if (mx <= maxEdge || depth > 7) { out.push(...a, ...b, ...c); return; }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    if (mx === ab) { const m = mid(a, b); tri(a, m, c, depth + 1); tri(m, b, c, depth + 1); }
    else if (mx === bc) { const m = mid(b, c); tri(a, b, m, depth + 1); tri(a, m, c, depth + 1); }
    else { const m = mid(c, a); tri(a, b, m, depth + 1); tri(m, b, c, depth + 1); }
  };
  for (let i = 0; i < P.length; i += 9) tri(P.slice(i, i + 3), P.slice(i + 3, i + 6), P.slice(i + 6, i + 9), 0);
  const ng = new THREE.BufferGeometry(); ng.setAttribute("position", new THREE.Float32BufferAttribute(out, 3)); ng.userData = g.userData; return ng;
}
// bake a list of parts into one geometry: position, normal, uv, color (with lower-body AO), aPaint, aGlow
function bake(list, maxEdge) {
  const geos = list.map((g) => { let h = g.userData.shell && maxEdge ? subdivide(g, maxEdge) : g; if (h.index) h = h.toNonIndexed(); h.userData = g.userData; return h; });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), paint = new Float32Array(n), glow = new Float32Array(n), shell = new Uint8Array(n), ranges = []; let o = 0;
  for (const g of geos) {
    const p = g.attributes.position.array, c = g.userData.col, k = g.attributes.position.count, gl = g.userData.glow;
    pos.set(p, o * 3);
    { let cx = 0, cy = 0, cz = 0; for (let i = 0; i < k; i++) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; } ranges.push({ start: o, count: k, c: [cx / k, cy / k, cz / k], glow: gl, tag: g.userData.tag || null }); }
    // compute tri-planar box UVs + subtle vertical lower-chassis AO per triangle
    for (let i = 0; i < k; i += 3) {
      const ax = p[i * 3], ay = p[i * 3 + 1], az = p[i * 3 + 2];
      const bx = p[(i + 1) * 3] - ax, by = p[(i + 1) * 3 + 1] - ay, bz = p[(i + 1) * 3 + 2] - az;
      const cx2 = p[(i + 2) * 3] - ax, cy2 = p[(i + 2) * 3 + 1] - ay, cz2 = p[(i + 2) * 3 + 2] - az;
      const nx = Math.abs(by * cz2 - bz * cy2), ny = Math.abs(bz * cx2 - bx * cz2), nz = Math.abs(bx * cy2 - by * cx2);
      for (let j = 0; j < 3; j++) {
        const vi = i + j, vx = p[vi * 3], vy = p[vi * 3 + 1], vz = p[vi * 3 + 2];
        const ao = gl > 0.5 ? 1.0 : (0.64 + 0.36 * Math.max(0, Math.min(1, (vy - 0.16) / 0.62)));
        col[(o + vi) * 3] = c[0] * ao; col[(o + vi) * 3 + 1] = c[1] * ao; col[(o + vi) * 3 + 2] = c[2] * ao;
        paint[o + vi] = g.userData.paint; glow[o + vi] = gl; shell[o + vi] = g.userData.shell ? 1 : 0;
        if (ny >= nx && ny >= nz) { uv[(o + vi) * 2] = vx * 0.55 + 0.5; uv[(o + vi) * 2 + 1] = vz * 0.55 + 0.5; }
        else if (nx >= nz) { uv[(o + vi) * 2] = vz * 0.55 + 0.5; uv[(o + vi) * 2 + 1] = vy * 0.65; }
        else { uv[(o + vi) * 2] = vx * 0.55 + 0.5; uv[(o + vi) * 2 + 1] = vy * 0.65; }
      }
    }
    o += k;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setAttribute("aPaint", new THREE.BufferAttribute(paint, 1)); out.setAttribute("aGlow", new THREE.BufferAttribute(glow, 1));
  out.computeVertexNormals(); out.computeBoundingSphere(); out.userData.shell = shell; out.userData.ranges = ranges;
  return out;
}

// the passenger's door: the driver's, mirrored across the car (and turned right side out again)
function mirrorX(g) {
  const out = new THREE.BufferGeometry();
  for (const n of ["position", "color", "uv", "aPaint", "aGlow"]) out.setAttribute(n, g.attributes[n].clone());
  const P = out.attributes.position, A = P.array; for (let i = 0; i < P.count; i++) A[i * 3] = -A[i * 3];
  for (const n of ["position", "color", "uv", "aPaint", "aGlow"]) { const at = out.attributes[n], k = at.itemSize, a = at.array; for (let t = 0; t < at.count; t += 3) for (let j = 0; j < k; j++) { const x = a[(t + 1) * k + j]; a[(t + 1) * k + j] = a[(t + 2) * k + j]; a[(t + 2) * k + j] = x; } }
  out.computeVertexNormals(); out.computeBoundingSphere();
  const sh = g.userData.shell, sh2 = new Uint8Array(sh.length); for (let t = 0; t < sh.length; t += 3) { sh2[t] = sh[t]; sh2[t + 1] = sh[t + 2]; sh2[t + 2] = sh[t + 1]; }
  out.userData = { shell: sh2, ranges: g.userData.ranges.map((r) => ({ ...r, c: [-r.c[0], r.c[1], r.c[2]] })) };
  return out;
}

/* the model's geometry: { body, glass, door (the driver's door, for the moved-apart copy), lamps, seat, ... } */
const CACHE = new Map();
export function buildModel(m, fine = 0.22) {
  const key = m.id + ":" + fine; if (CACHE.has(key)) return CACHE.get(key);
  const P = new Parts(), G = new Parts(), D = new Parts(), DG = new Parts(), c = m.cab, hw = m.W / 2, sil = silhouette(m);
  const swat = m.livery === "swat", police = m.livery === "police" || swat, taxi = m.livery === "taxi";
  const BODY = swat ? [0.06, 0.065, 0.08] : police ? [0.07, 0.075, 0.09] : taxi ? [0.92, 0.72, 0.12] : [1, 1, 1], PAINT = police || taxi ? 0 : 1, DOORC = swat ? [0.09, 0.095, 0.11] : police ? [0.92, 0.92, 0.9] : BODY;
  const zEnd = m.outline[0][0], zTail = m.outline[m.outline.length - 1][0];
  const V = (x, y, z) => new THREE.Vector3(x, y, z), hr = hw - c.inset;
  // the shoulder: the sides roll in over the last 16 cm under the belt, so the body reads round, not a slab; hb is the half width at the belt
  const SH = m.kind === "coupe" ? 0.045 : m.cargo || m.bed ? 0.025 : 0.035, hb = hw - SH, shoulder = (y) => { const u = (y - (c.belt - 0.16)) / 0.16; return u <= 0 ? 0 : SH * Math.min(1, u) * Math.min(1, u); };
  // Smooth plan-view taper at nose/tail + van cargo-box tumblehome above beltline (zero step between nose, cabin, doors, tail)
  const taper = (x, y, z) => {
    let k = 1 - shoulder(y) / hw;
    const fT = Math.max(0, (z - (zEnd - 0.36)) / 0.36);
    const rT = Math.max(0, ((zTail + 0.36) - z) / 0.36);
    k -= 0.045 * (fT * fT + rT * rT);
    if (m.cargo && y > c.belt) {
      const u = Math.max(0, Math.min(1, (y - c.belt) / Math.max(0.01, c.roof - c.belt)));
      k *= 1 - (c.inset / hw) * u;
    }
    return x * k;
  };
  // nose: solid, flush to the cabin's front
  P.add(extrude(clipZ(sil, c.zf, 9), -hw, hw, taper), BODY, PAINT, 0, true);
  // tail: solid (a saloon's boot), or the van's cargo box (with matched tumblehome), or a pickup's bed (a tub)
  if (m.bed) {
    const bed = clipZ(sil, zTail - 1, m.bed.z1);
    for (const s of [-1, 1]) P.add(extrude(bed, s < 0 ? -hw : hw - 0.08, s < 0 ? -hw + 0.08 : hw, taper), BODY, PAINT, 0, true);
    P.add(extrude(clipZ(bed.map(([z, y]) => [z, Math.min(y, m.bed.floor)]), zTail - 1, m.bed.z1), -hw + 0.08, hw - 0.08, taper), BODY, PAINT, 0, true);
    P.box(m.W - 0.14, 0.32, 0.06, 0, 0.96, zTail + 0.05, BODY, PAINT, 0, true);   // the tailgate
    P.box(m.W - 0.16, 0.32, 0.06, 0, 0.98, m.bed.z1 + 0.03, BODY, PAINT, 0, true);   // the bulkhead behind the cab
    P.box(m.W - 0.18, 0.02, m.bed.z1 - zTail - 0.16, 0, m.bed.floor + 0.012, (m.bed.z1 + zTail) / 2, [0.16, 0.16, 0.17]);   // a bed liner
  } else P.add(extrude(clipZ(sil, zTail - 1, c.zr), -hw, hw, taper), BODY, PAINT, 0, true);
  // the cabin tub: door skins each side (the livery's colour on a cruiser), the sills, the floor
  const zDoor0 = c.zB !== undefined ? c.zB : (c.zr + c.zf) / 2;
  const midRear = clipZ(sil, c.zr, zDoor0 + 0.01).map(([z, y]) => [z, Math.min(y, c.belt)]);
  // (both front doors are their own parts, the passenger's a mirror of the driver's)
  for (const s of [-1, 1]) P.add(extrude(midRear, s < 0 ? -hw : hw - 0.07, s < 0 ? -hw + 0.07 : hw, taper), DOORC, PAINT, 0, true);
  // sills under the front doors + cabin floor (clamped cleanly clear of wheel arches)
  {
    const sillPoly = clipZ(sil, zDoor0, c.zf).map(([z, y]) => [z, Math.min(y, m.clear + 0.16)]);
    for (const s of [-1, 1]) P.add(extrude(sillPoly, s > 0 ? hw - 0.07 : -hw + 0.004, s > 0 ? hw - 0.004 : -hw + 0.07), [0.12, 0.12, 0.13]);
    const flZ0 = Math.max(c.zr, m.axle[1] + m.wheelR + 0.08), flZ1 = Math.min(c.zf, m.axle[0] - m.wheelR - 0.08);
    if (flZ1 - flZ0 > 0.2) P.box(m.W - 0.14, 0.1, flZ1 - flZ0, 0, m.clear + 0.08, (flZ0 + flZ1) / 2, [0.14, 0.14, 0.15]);
  }
  // the greenhouse: flush-mitered pillars (exact flat contacts at beltline & roof, zero exposed square corners!)
  const roofF = c.zrf, roofR = c.zrr;
  const pillar = (s, zb0, zb1, zt0, zt1, col, paint = 0, shell = false) => {
    const xbO = s * hb, xbI = s * (hb - 0.06), xtO = s * hr, xtI = s * (hr - 0.06);
    const yb = c.belt, yt = c.roof;
    if (s > 0) P.prism(V(xbO, yb, zb0), V(xbO, yb, zb1), V(xbI, yb, zb1), V(xbI, yb, zb0), V(xtO, yt, zt0), V(xtO, yt, zt1), V(xtI, yt, zt1), V(xtI, yt, zt0), col, paint, 0, shell);
    else P.prism(V(xbO, yb, zb1), V(xbO, yb, zb0), V(xbI, yb, zb0), V(xbI, yb, zb1), V(xtO, yt, zt1), V(xtO, yt, zt0), V(xtI, yt, zt0), V(xtI, yt, zt1), col, paint, 0, shell);
  };
  const rail = (s, z0, z1, col, paint = 0, shell = false) => {
    const xO = s * hr, xI = s * (hr - 0.06), yT = c.roof, yB = c.roof - 0.055;
    if (s > 0) P.prism(V(xO, yB, z0), V(xO, yB, z1), V(xI, yB, z1), V(xI, yB, z0), V(xO, yT, z0), V(xO, yT, z1), V(xI, yT, z1), V(xI, yT, z0), col, paint, 0, shell);
    else P.prism(V(xO, yB, z1), V(xO, yB, z0), V(xI, yB, z0), V(xI, yB, z1), V(xO, yT, z1), V(xO, yT, z0), V(xI, yT, z0), V(xI, yT, z1), col, paint, 0, shell);
  };
  for (const s of [-1, 1]) {
    pillar(s, c.zf - 0.1, c.zf, roofF - 0.09, roofF, BODY, PAINT, true);   // A-pillar
    if (!m.cargo) pillar(s, c.zr, c.zr + (c.flatBack ? 0.11 : 0.2), roofR, roofR + (c.flatBack ? 0.1 : 0.18), BODY, PAINT, true);   // C-pillar
    if (c.zB !== undefined && !c.flatBack) pillar(s, c.zB - 0.045, c.zB + 0.045, c.zB - 0.04, c.zB + 0.045, TRIM);   // B-pillar
    if (c.zB2 !== undefined) pillar(s, c.zB2 - 0.04, c.zB2 + 0.04, c.zB2 - 0.04, c.zB2 + 0.04, TRIM);   // D-pillar (estate)
    rail(s, roofR, roofF, BODY, PAINT, true);   // flush cant rail
  }
  { // the roof: clean slight-crown cap flush-joined to the exact cant rails & headers
    const pts = [], seg = 4;
    for (let i = 0; i <= seg; i++) { const x = -hr + 2 * hr * i / seg, y = c.roof + 0.022 * Math.sin(Math.PI * i / seg); pts.push([x, y]); }
    const pos = [];
    for (let i = 0; i < seg; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; for (const [x, y, z] of [[x0, y0, roofR], [x1, y1, roofF], [x1, y1, roofR], [x0, y0, roofR], [x0, y0, roofF], [x1, y1, roofF]]) pos.push(x, y, z); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); P.add(g, BODY, PAINT, 0, true);
    P.box(hr * 2 - 0.02, 0.045, 0.06, 0, c.roof - 0.024, roofF - 0.03, BODY, PAINT, 0, true);   // front roof header
    if (!m.cargo) P.box(hr * 2 - 0.02, 0.045, 0.06, 0, c.roof - 0.024, roofR + 0.03, BODY, PAINT, 0, true);   // rear roof header
    P.box(hr * 2 - 0.08, 0.03, roofF - roofR - 0.04, 0, c.roof - 0.03, (roofF + roofR) / 2, [0.2, 0.2, 0.21]);   // headliner
  }
  // the van's cab back bulkhead
  if (m.cargo) P.box(hr * 2, c.roof - c.belt, 0.06, 0, (c.roof + c.belt) / 2, c.zr + 0.03, BODY, PAINT, 0, true);
  // glass: windscreen, back window, side windows (recessed cleanly inside the exact mitered pillars)
  const gl = (x, y, z) => V(x, y, z);
  const side = (s, z0, z1, top0, top1) => {
    const xa = s * (hb - 0.022), xb = s * (hr - 0.022);
    return [gl(xa, c.belt + 0.01, z0), gl(xa, c.belt + 0.01, z1), gl(xb, top1, Math.min(z1, roofF - 0.02)), gl(xb, top0, Math.max(z0, roofR + 0.02))];
  };
  G.poly([gl(-(hb - 0.04), c.belt + 0.01, c.zf - 0.02), gl(hb - 0.04, c.belt + 0.01, c.zf - 0.02), gl(hr - 0.04, c.roof - 0.035, roofF - 0.01), gl(-(hr - 0.04), c.roof - 0.035, roofF - 0.01)], [1, 1, 1]);
  if (!m.cargo) {
    G.poly([gl(-(hr - 0.04), c.roof - 0.035, roofR + 0.01), gl(hr - 0.04, c.roof - 0.035, roofR + 0.01), gl(hb - 0.05, c.belt + 0.01, c.zr + 0.02), gl(-(hb - 0.05), c.belt + 0.01, c.zr + 0.02)], [1, 1, 1]);
  }
  const zDoor = c.zB !== undefined ? c.zB : (c.zr + c.zf) / 2;
  const lerpTop = (z) => { if (z >= roofF) return c.belt + (c.roof - c.belt) * Math.max(0, 1 - (z - roofF) / Math.max(0.01, c.zf - roofF)); if (z <= roofR) return c.belt + (c.roof - c.belt) * Math.max(0, 1 - (roofR - z) / Math.max(0.01, roofR - c.zr)); return c.roof; };
  // a side window that fills the whole opening: along the belt, up each end, and under the roof line, following the
  // C-pillar's slope (and the roof's corners) instead of cutting straight across from one corner to the other
  const pane = (s, z0, z1) => {
    const yb = c.belt + 0.01, top = (z) => Math.max(yb, Math.min(c.roof, lerpTop(z)) - 0.04), pts = [[z0, yb], [z1, yb], [z1, top(z1)]];
    for (const k of [roofF, roofR]) if (k < z1 - 0.01 && k > z0 + 0.01) pts.push([k, top(k)]);
    pts.push([z0, top(z0)]);
    const out = []; for (const [z, y] of pts) { const u = (y - c.belt) / Math.max(0.01, c.roof - c.belt), x = (hb - 0.022) + ((hr - 0.022) - (hb - 0.022)) * u; const p = gl(s * x, y, z); if (!out.length || out[out.length - 1].distanceTo(p) > 1e-4) out.push(p); }
    return out;
  };
  for (const s of [-1, 1]) {
    const front = side(s, zDoor + 0.03, c.zf - 0.06, lerpTop(zDoor) - 0.04, c.roof - 0.04);
    if (s > 0) DG.poly(front, [1, 1, 1]);
    if (!m.cargo && zDoor - c.zr > 0.4) {
      const z0 = c.zB2 !== undefined ? c.zB2 + 0.03 : c.zr + 0.14, z1 = zDoor - 0.03;
      G.poly(pane(s, z0, z1), [1, 1, 1]);
      if (c.zB2 !== undefined) G.poly(pane(s, c.zr + 0.12, c.zB2 - 0.03), [1, 1, 1]);
    }
  }
  // the driver's door: flush zero-bloat skin, recessed interior trim, subtle inner window frame, handle & mirror
  const dz0 = zDoor + 0.01, dz1 = c.zf - 0.01, doorPoly = clipZ(sil, dz0, dz1).map(([z, y]) => [z, Math.min(y, c.belt)]);
  const doorShape = doorPoly.map(([z, y]) => [z, Math.max(y, m.clear + 0.16)]);
  D.add(extrude(doorShape, hw - 0.055, hw, taper), DOORC, PAINT, 0, true);
  // its inside: a trim panel and armrest
  D.add(extrude(clipZ(doorShape, dz0 + 0.04, dz1 - 0.04).map(([z, y]) => [z, Math.min(y, c.belt - 0.04)]), hw - 0.072, hw - 0.056, taper), [0.22, 0.21, 0.2]);
  D.box(0.065, 0.05, 0.42, hw - 0.095, c.belt - 0.28, zDoor + 0.45, [0.15, 0.14, 0.14]);
  // slim recessed window frame on D (tucked slightly inside the body pillars so zero Z-fighting when closed)
  {
    const hb2 = hb - 0.028, hr2 = hr - 0.028, top0 = Math.min(lerpTop(dz0 + 0.02), c.roof) - 0.035;
    const xTop0 = hb2 + (hr2 - hb2) * Math.min(1, Math.max(0, (top0 - c.belt) / Math.max(0.01, c.roof - c.belt)));
    const rp0 = V(hb2, c.belt + 0.005, dz0 + 0.025), rp1 = V(xTop0, top0, dz0 + 0.025);
    const fr1 = V(hr2, c.roof - 0.035, roofF - 0.02), fr0 = V(hb2, c.belt + 0.005, dz1 - 0.05);
    D.bar(rp0, rp1, 0.022, TRIM); D.bar(rp1, fr1, 0.022, TRIM); D.bar(fr1, fr0, 0.02, TRIM);
  }
  D.box(0.026, 0.028, 0.15, hw + 0.014, c.belt - 0.12, zDoor + 0.18, police ? TRIM : CHROME);   // handle
  D.box(0.16, 0.085, 0.07, hw + 0.07, c.belt + 0.055, c.zf - 0.09, police ? TRIM : BODY, police ? 0 : PAINT).userData.tag = "mirror";   // the mirror
  D.box(0.07, 0.04, 0.045, hb + 0.005, c.belt + 0.04, c.zf - 0.09, TRIM).userData.tag = "mirror";   // its arm
  const zRearSeam = Math.max(c.zr + 0.14, m.axle[1] + m.wheelR + 0.1);
  if (m.doors === 4 && c.zB !== undefined && !m.cargo) {
    const zRearHandle = Math.min(zDoor0 - 0.16, zRearSeam + 0.18);
    if (zDoor0 - zRearSeam > 0.28) for (const s of [-1, 1]) P.box(0.026, 0.028, 0.14, s * (hw + 0.013), c.belt - 0.12, zRearHandle, police ? TRIM : CHROME);
  }
  // integrated flush bumpers, grille, plates, wheel-well liners, sills, exhaust
  const bumpW = m.W * 0.91, bumpC = police ? TRIM : m.kind === "coupe" ? BODY : TRIM, bumpP = m.kind === "coupe" ? PAINT : 0;
  P.box(bumpW, 0.15, 0.1, 0, m.clear + 0.11, zEnd + 0.01, bumpC, bumpP).userData.tag = "bumperF";
  P.box(bumpW, 0.15, 0.1, 0, m.clear + 0.11, zTail - 0.01, m.kind === "coupe" ? BODY : TRIM, m.kind === "coupe" ? PAINT : 0).userData.tag = "bumperR";
  const gY = m.lamps.head[1] - 0.02, fz = (y) => faceZ(m, y, true) + 0.008, rz = (y) => faceZ(m, y, false) - 0.008;
  const py = m.clear + 0.24, ty0 = m.lamps.tail[1] - 0.2;
  P.box(0.32, 0.1, 0.02, 0, py, Math.max(fz(py), zEnd + 0.055), [0.92, 0.9, 0.84]).userData.tag = "bumperF";
  P.box(0.32, 0.1, 0.02, 0, ty0, Math.min(rz(ty0), zTail - 0.055), [0.92, 0.9, 0.84]).userData.tag = "plateR";
  for (const az of m.axle) P.box(m.W - 0.52, m.wheelR + 0.06, m.wheelR * 2 + 0.06, 0, m.wheelR + 0.05, az, [0.035, 0.035, 0.04]);
  // rocker trim: flush along the sill strictly between rear and front wheel arches (stays on body under open doors)
  if (!(STYLE[m.id] || {}).sport) {
    const rArch = m.wheelR + 0.12;
    const z0 = m.axle[1] + rArch, z1 = m.axle[0] - rArch;
    if (z1 - z0 > 0.2) for (const s of [-1, 1]) P.box(0.028, 0.055, z1 - z0, s * (hw + 0.004), m.clear + 0.04, (z0 + z1) / 2, TRIM);
  }
  P.add(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6).rotateX(Math.PI / 2).translate(-hw * 0.55, m.clear + 0.05, zTail - 0.04), [0.3, 0.3, 0.32]);
  // lamps: flush headlamps, tail lamps (the brake lights are fleet's), indicators
  const [, hy, hx] = m.lamps.head, [, ty, tx] = m.lamps.tail, hz = faceZ(m, hy, true) + 0.012, tz = faceZ(m, ty, false) - 0.012;
  fascia(m, P, { hw, zEnd, gY, fz, rz, hx, hy, hz, tx, ty, tz, police });   // the maker's face: grille, lamps, badges (per brand)
  // liveries: the cruiser's bar mount, push bar, and door shields (on D so they swing with both doors!), the cab's roof sign & door stripe
  if (police) {
    P.box(1.3, 0.06, 0.28, 0, c.roof + 0.05, (roofF + roofR) / 2, TRIM);
    P.box(m.W - 0.3, 0.3, 0.08, 0, m.clear + 0.32, zEnd + 0.16, [0.04, 0.04, 0.045]); for (const s of [-1, 1]) P.box(0.08, 0.36, 0.2, s * 0.5, m.clear + 0.34, zEnd + 0.08, [0.04, 0.04, 0.045]);
    const badgeY = swat ? c.belt - 0.19 : c.belt - 0.32, badgeH = swat ? 0.18 : 0.22;
    D.box(0.02, badgeH, 0.26, hw + 0.015, badgeY, Math.min(dz1 - 0.22, Math.max(dz0 + 0.22, zDoor + 0.42)), [0.78, 0.62, 0.2]);
  }
  if (taxi) {
    P.box(0.62, 0.2, 0.26, 0, c.roof + 0.12, (roofF + roofR) / 2, [1, 0.92, 0.5], 0, 1);
    P.box(0.68, 0.04, 0.3, 0, c.roof + 0.02, (roofF + roofR) / 2, TRIM);
    // Split taxi stripe onto moving front door (D) and rear door panel (P)
    const td0 = dz0 + 0.04, td1 = dz1 - 0.04;
    if (td1 - td0 > 0.15) D.box(0.02, 0.1, td1 - td0, hw + 0.013, c.belt - 0.28, (td0 + td1) / 2, [0.08, 0.08, 0.08]);
    const tr0 = Math.max(c.zr + 0.12, m.axle[1] + m.wheelR + 0.12), tr1 = zDoor0 - 0.03;
    if (tr1 - tr0 > 0.15) for (const s of [-1, 1]) P.box(0.02, 0.1, tr1 - tr0, s * (hw + 0.013), c.belt - 0.28, (tr0 + tr1) / 2, [0.08, 0.08, 0.08]);
  }
  // inside: the dash, the wheel, the seats, the console (seen through the glass)
  const [sx, sy, sz] = m.seat, [wx, wy, wz] = m.wheelAt;
  P.box(m.W - 0.2, 0.22, 0.42, 0, c.belt - 0.06, c.zf - 0.24, DASH);
  P.box(m.W - 0.24, 0.04, 0.48, 0, c.belt + 0.06, c.zf - 0.28, [0.07, 0.07, 0.08]);   // stops 1cm short of the dash face
  P.add(new THREE.TorusGeometry(0.17, 0.022, 4, 12).rotateX(-0.42).translate(wx, wy, wz), RUBBER);
  P.add(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 5).rotateX(Math.PI / 2 - 0.42).translate(wx, wy - 0.06, wz + 0.17), RUBBER);
  P.box(0.22, 0.2, 0.7, 0, m.clear + 0.26, (c.zf + sz) / 2 - 0.1, [0.13, 0.13, 0.14]);   // console
  const seatC = police ? [0.12, 0.12, 0.13] : [0.32, 0.28, 0.24];
  for (const s of [-1, 1]) {
    P.box(0.5, 0.14, 0.52, s * sx, sy - 0.08, sz, seatC);
    P.bar(V(s * sx, sy - 0.02, sz - 0.26), V(s * sx, sy + 0.56, sz - 0.4), 0.1, seatC); P.box(0.48, 0.5, 0.1, s * sx, sy + 0.26, sz - 0.33, seatC);
    P.box(0.26, 0.14, 0.1, s * sx, sy + 0.62, sz - 0.42, seatC);   // head rests
  }
  if (m.doors === 4 && !m.cargo && c.zr < sz - 0.8) { const bz = Math.max(c.zr + 0.4, sz - 0.95); P.box(m.W - 0.32, 0.14, 0.5, 0, sy - 0.1, bz, seatC); P.box(m.W - 0.32, 0.46, 0.1, 0, sy + 0.18, bz - 0.28, seatC); }
  details(m, P, D, V, { c, hw, hr, zEnd, zTail, zDoor0, dz0, dz1, roofF, roofR, BODY, PAINT, police, fz, rz, hy, hx, hz, ty, tx, tz });
  const fineEdge = fine;
  const body = bake(P.list, fineEdge), glass = bake(G.list, 0), door = bake(D.list, fineEdge), doorGlass = bake(DG.list, 0);
  const out = { m, body, glass, door, doorGlass, door2: mirrorX(door), doorGlass2: mirrorX(doorGlass), hinge: new THREE.Vector3(hw, 0, c.zf - 0.02), hinge2: new THREE.Vector3(-hw, 0, c.zf - 0.02), zDoor,
    seat: new THREE.Vector3(sx, sy, sz), wheel: new THREE.Vector3(wx, wy, wz),
    wheels: [[m.track / 2, m.axle[0]], [-m.track / 2, m.axle[0]], [m.track / 2, m.axle[1]], [-m.track / 2, m.axle[1]]],
    tails: [[tx, ty, tz], [-tx, ty, tz]], ind: [[hx + 0.24, hy - 0.02, hz], [hx + 0.24, ty, tz]], half: [hw, Math.max(zEnd, -zTail)], height: c.roof };
  CACHE.set(key, out); return out;
}

/* the touches that make each model itself: wipers, shut lines, the fuel filler (where the tank is), repeaters, and
   per model a spoiler and scoop, flares and a roll bar, roof rails, rub strips, the police spotlight... */
function details(m, P, D, V, o) {
  const { c, hw, hr, zEnd, zTail, zDoor0, dz0, dz1, roofF, roofR, BODY, PAINT, police, fz, rz, hy, hx, hz, ty, tx, tz } = o;
  const ST = STYLE[m.id] || {}, DARK = [0.035, 0.035, 0.04], R = m.wheelR, AMBER = [1, 0.55, 0.1], dim = BODY.map((x) => x * 0.82);
  // Helper: split any side trim/rub strip cleanly around BOTH wheel arches AND put the front-door span on D so it swings with the door!
  const sideStrip = (y, h, thick, col) => {
    const rArch = R + 0.12;
    const zR0 = m.axle[1] - rArch, zR1 = m.axle[1] + rArch;
    const zF0 = m.axle[0] - rArch, zF1 = m.axle[0] + rArch;
    const segP = (a, b) => { if (b - a > 0.14) for (const s of [-1, 1]) P.box(thick, h, b - a, s * (hw + thick * 0.6), y, (a + b) / 2, col); };
    const segD = (a, b) => { if (b - a > 0.14) D.box(thick, h, b - a, hw + thick * 0.6, y, (a + b) / 2, col); };
    // Behind rear wheel arch
    segP(zTail + 0.34, zR0);
    // Between rear wheel arch and front door shut line
    segP(zR1, Math.min(dz0 - 0.02, zF0));
    // Front door segment (on D — moves cleanly with both front doors!)
    segD(Math.max(dz0 + 0.02, zR1), Math.min(dz1 - 0.02, zF0));
    // In front of front wheel arch
    segP(zF1, zEnd - 0.34);
  };
  // wipers, parked at the foot of the windscreen
  P.bar(V(hw * 0.62, c.belt + 0.06, c.zf - 0.07), V(0.02, c.belt + 0.08, c.zf - 0.1), 0.022, TRIM);
  P.bar(V(-0.08, c.belt + 0.06, c.zf - 0.07), V(-hw * 0.66, c.belt + 0.08, c.zf - 0.1), 0.022, TRIM);
  // shut lines: front door seams ride on D (so they never float across an open doorway), rear door seam stays on P
  const seamP = (z, y0, y1) => { for (const s of [-1, 1]) P.box(0.03, y1 - y0, 0.014, s * (hw - 0.005), (y0 + y1) / 2, z, DARK); };
  const seamD = (z, y0, y1) => { D.box(0.03, y1 - y0, 0.014, hw - 0.005, (y0 + y1) / 2, z, DARK); };
  seamD(dz0 + 0.01, m.clear + 0.22, c.belt - 0.1);
  seamD(dz1 - 0.01, m.clear + 0.24, c.belt - 0.1);
  if (m.doors === 4 && c.zB !== undefined && !m.cargo) seamP(Math.max(c.zr + 0.14, m.axle[1] + R + 0.1), m.clear + 0.26, c.belt - 0.1);
  // the fuel filler, on the passenger's rear quarter: right over the tank
  { const z = m.axle[1] + R + 0.32, y = Math.min(c.belt - 0.17, (m.bed ? 1.0 : c.belt - 0.17));
    P.box(0.02, 0.15, 0.17, -(hw + 0.006), y, z, police ? TRIM : dim, police ? 0 : PAINT).userData.tag = "fuelcap"; P.box(0.014, 0.17, 0.012, -(hw + 0.008), y, z - 0.09, DARK); }
  // side repeaters behind the front arches
  for (const s of [-1, 1]) P.box(0.02, 0.04, 0.09, s * (hw + 0.006), m.clear + 0.5, m.axle[0] - R - 0.22, AMBER, 0, 1);
  // chrome strip down the side (cleanly segmented around wheel arches and attached to doors!)
  if (ST.chrome) sideStrip(m.clear + 0.42, 0.024, 0.014, CHROME);
  if (ST.antenna) P.bar(V(-hr * 0.5, c.roof, roofR + 0.12), V(-hr * 0.5, c.roof + 0.42, roofR - 0.05), 0.012, TRIM);
  if (ST.spot) { P.add(new THREE.CylinderGeometry(0.065, 0.065, 0.11, 8).rotateX(Math.PI / 2).translate(hw + 0.055, c.belt + 0.12, c.zf - 0.18), CHROME); P.box(0.09, 0.09, 0.01, hw + 0.055, c.belt + 0.12, c.zf - 0.12, [1, 0.97, 0.88], 0, 1); for (const s of [-1, 1]) P.bar(V(s * hr * 0.5, c.roof, roofR + 0.2), V(s * hr * 0.5, c.roof + 0.52, roofR + 0.1), 0.012, TRIM); }
  if (ST.sport) {   // the Barracuda: flush lip spoiler, bonnet scoop, splitter, flush skirts, twin pipes
    P.box(m.W - 0.24, 0.045, 0.2, 0, 0.9, zTail + 0.24, BODY, PAINT, 0, true); for (const s of [-1, 1]) P.box(0.045, 0.05, 0.12, s * (hw - 0.36), 0.87, zTail + 0.24, DARK);
    P.box(0.5, 0.055, 0.46, 0, 0.81, 1.24, BODY, PAINT, 0, true); P.box(0.4, 0.04, 0.02, 0, 0.82, 1.47, DARK);
    P.box(m.W - 0.16, 0.03, 0.16, 0, m.clear + 0.02, zEnd - 0.06, DARK);
    for (const s of [-1, 1]) P.box(0.04, 0.12, m.axle[0] - m.axle[1] - 2 * R - 0.24, s * (hw + 0.006), m.clear + 0.08, (m.axle[0] + m.axle[1]) / 2, DARK);
    P.add(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8).rotateX(Math.PI / 2).translate(hw * 0.55, m.clear + 0.05, zTail - 0.04), CHROME);
  }
  if (ST.truck) {   // the Tarpon: roll bar over the bed, hitch, mud flaps
    const bz = m.bed.z1 - 0.18; for (const s of [-1, 1]) P.bar(V(s * (hw - 0.12), 1.12, bz), V(s * (hw - 0.12), 1.62, bz), 0.065, DARK); P.bar(V(-hw + 0.12, 1.62, bz), V(hw - 0.12, 1.62, bz), 0.065, DARK);
    for (const s of [-1, 1]) P.box(0.18, 0.11, 0.07, s * 0.38, 1.66, bz + 0.04, [1, 0.97, 0.88], 0, 0);
    P.box(0.08, 0.08, 0.22, 0, m.clear + 0.08, zTail - 0.11, DARK);
  }
  if (ST.van) {   // the Pelican & SWAT van: rub strips (segmented around wheel arches & doors!), sliding door track, roof vent, rear doors' split
    sideStrip(m.clear + 0.45, 0.065, 0.024, DARK);
    P.box(0.014, 0.028, 1.35, -(hw + 0.008), c.belt + 0.02, -0.95, DARK); P.box(0.48, 0.07, 0.48, 0, c.roof + 0.035, -1.2, [0.7, 0.7, 0.72]);
    P.box(0.014, 1.32, 0.016, 0, 1.24, rz(1.24) - 0.006, DARK);
  }
  if (ST.truck || ST.van) for (const s of [-1, 1]) P.box(0.28, 0.24, 0.02, s * m.track / 2, m.clear + 0.08, m.axle[1] - R - 0.12, DARK);
  if (ST.rails) for (const s of [-1, 1]) { P.bar(V(s * (hr - 0.1), c.roof + 0.065, roofR + 0.14), V(s * (hr - 0.1), c.roof + 0.065, roofF - 0.14), 0.03, CHROME); for (const z of [roofR + 0.16, roofF - 0.16]) P.box(0.035, 0.065, 0.055, s * (hr - 0.1), c.roof + 0.032, z, TRIM); }
  if (ST.hatch) { P.box(hr * 2 - 0.06, 0.035, 0.18, 0, c.roof - 0.01, roofR - 0.06, BODY, PAINT, 0, true); P.bar(V(0.05, c.belt + 0.08, c.zr + 0.04), V(-0.32, c.belt + 0.22, c.zr + 0.02), 0.018, TRIM); }
}

/* ---------------- brands ---------------- */
// the island's makers, all made up. Each has its own face: grille, headlamps, tail lamps and a badge in its colour
export const BRANDS = {
  varo:    { name: "Varo",    badge: [0.22, 0.38, 0.72], grille: "bars",  head: "rect",  tail: "block" },
  pico:    { name: "Pico",    badge: [0.78, 0.14, 0.1],  grille: "slot",  head: "twin",  tail: "tall" },
  halvard: { name: "Halvard", badge: [0.8, 0.66, 0.3],   grille: "crate", head: "quad",  tail: "bar" },
  bulwark: { name: "Bulwark", badge: [0.66, 0.67, 0.7],  grille: "truck", head: "round", tail: "tall" },
  ardent:  { name: "Ardent",  badge: [0.9, 0.52, 0.12],  grille: "none",  head: "slim",  tail: "bar" },
  ostra:   { name: "Ostra",   badge: [0.2, 0.58, 0.52],  grille: "band",  head: "round", tail: "tall" }
};
// "Ardent Moray": the maker and the model, for the HUD and the garage
export const carName = (m) => (m ? `${(BRANDS[m.brand] || {}).name || ""} ${m.name}`.trim() : "car");
function fascia(m, P, o) {
  const { hw, zEnd, gY, fz, rz, hx, hy, hz, tx, ty, tz, police } = o, B = BRANDS[m.brand] || BRANDS.varo;
  const DARK = [0.04, 0.04, 0.045], LENS = [1, 0.96, 0.86], RED = [0.45, 0.04, 0.03], AMBER = [1, 0.55, 0.1], REV = [0.86, 0.86, 0.82];
  const tag = (g, t) => { g.userData.tag = t; return g; }, sd = (s) => (s > 0 ? 0 : 1);
  const gw = Math.max(0.3, 2 * hx - 0.44), gz = fz(gY), badge = police ? CHROME : B.badge;
  // the grille
  if (B.grille === "bars") {
    tag(P.box(gw, 0.13, 0.03, 0, gY, gz, DARK), "grille");
    for (const k of [0.04, 0, -0.04]) tag(P.box(gw - 0.02, 0.012, 0.02, 0, gY + k, gz + 0.01, CHROME), "grille");
  } else if (B.grille === "slot") {
    tag(P.box(gw * 0.9, 0.05, 0.03, 0, gY + 0.03, gz, DARK), "grille");
    tag(P.box(gw * 0.9 + 0.04, 0.012, 0.02, 0, gY + 0.064, gz + 0.008, CHROME), "grille");
  } else if (B.grille === "crate") {
    tag(P.box(gw, 0.16, 0.03, 0, gY, gz, DARK), "grille");
    for (const y of [0.075, -0.075]) tag(P.box(gw + 0.03, 0.016, 0.024, 0, gY + y, gz + 0.008, CHROME), "grille");
    for (const x of [-1, 1]) tag(P.box(0.016, 0.134, 0.024, x * (gw / 2 + 0.007), gY, gz + 0.008, CHROME), "grille");
    for (let i = 1; i < 8; i++) tag(P.box(0.01, 0.13, 0.016, -gw / 2 + gw * i / 8, gY, gz + 0.012, CHROME), "grille");
  } else if (B.grille === "truck") {
    tag(P.box(gw + 0.04, 0.24, 0.03, 0, gY, gz, DARK), "grille");
    for (const y of [0.06, -0.06]) tag(P.box(gw + 0.02, 0.035, 0.024, 0, gY + y, gz + 0.01, CHROME), "grille");
    tag(P.box(0.05, 0.25, 0.026, 0, gY, gz + 0.014, CHROME), "grille");
  } else if (B.grille === "band") {
    tag(P.box(2 * hx + 0.3, 0.19, 0.03, 0, gY, gz, DARK), "grille");
    for (const k of [0.03, -0.03]) tag(P.box(gw, 0.01, 0.02, 0, gY + k, gz + 0.01, [0.2, 0.2, 0.22]), "grille");
  } else tag(P.box(gw * 0.8, 0.022, 0.03, 0, gY, gz, DARK), "grille");   // none: a slit in the nose, the air in through the bumper
  if (B.grille === "slot" || B.grille === "none") {   // the lower intake, proud of the bumper's face
    const y = m.clear + 0.11, iw = B.grille === "none" ? m.W * 0.5 : gw * 0.8;
    tag(P.box(iw, 0.07, 0.02, 0, y, zEnd + 0.07, DARK), "bumperF");
    if (B.grille === "none") for (const x of [-1, 1]) tag(P.box(0.18, 0.05, 0.02, x * (hw - 0.3), y, zEnd + 0.07, DARK), "bumperF");
  }
  // the badge, out front of the grille (on the nose over the slit for a car with none)
  { const by = B.grille === "none" ? gY + 0.07 : gY, bz = (B.grille === "none" ? fz(by) : gz) + 0.03;
    tag(P.box(0.1, 0.055, 0.02, 0, by, bz, badge), "grille"); tag(P.box(0.06, 0.018, 0.022, 0, by, bz + 0.003, CHROME), "grille"); }
  // headlamps and indicators
  for (const s of [-1, 1]) {
    const x = s * hx, h = "head" + sd(s), hb = "headB" + sd(s);
    if (B.head === "twin") { tag(P.box(0.2, 0.11, 0.04, x + s * 0.07, hy, hz, LENS, 0, 1), h); tag(P.box(0.11, 0.09, 0.04, x - s * 0.1, hy, hz, LENS, 0, 1), h); tag(P.box(0.4, 0.14, 0.03, x, hy, hz - 0.015, DARK), hb); }
    else if (B.head === "quad") { for (const k of [-1, 1]) tag(P.box(0.15, 0.12, 0.04, x + k * 0.09, hy, hz, LENS, 0, 1), h); tag(P.box(0.4, 0.15, 0.03, x, hy, hz - 0.015, CHROME), hb); }
    else if (B.head === "round") {
      tag(P.add(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 12).rotateX(Math.PI / 2).translate(x, hy, hz + 0.005), LENS, 0, 1), h);
      tag(P.add(new THREE.TorusGeometry(0.11, 0.016, 4, 12).translate(x, hy, hz + 0.018), CHROME), hb); tag(P.box(0.28, 0.25, 0.03, x, hy, hz - 0.015, DARK), hb);
    } else if (B.head === "slim") {
      tag(P.box(0.42, 0.065, 0.04, x, hy + 0.02, hz, LENS, 0, 1), h); tag(P.box(0.46, 0.1, 0.03, x, hy + 0.02, hz - 0.015, DARK), hb);
      tag(P.box(0.3, 0.018, 0.035, x, hy - 0.045, hz - 0.003, LENS, 0, 1), h);   // the running-light strip under it
    } else { tag(P.box(0.36, 0.13, 0.04, x, hy, hz, LENS, 0, 1), h); tag(P.box(0.38, 0.15, 0.03, x, hy, hz - 0.015, CHROME), hb); }
    tag(P.box(0.11, 0.08, 0.04, s * (hx + 0.23), hy - 0.02, hz - 0.01, AMBER, 0, 0), "sigF" + sd(s));
  }
  // tail lamps (the brake lights are fleet's): a reversing lamp in each, a dark housing round it
  for (const s of [-1, 1]) {
    const x = s * tx, t = "tail" + sd(s), tb = "tailB" + sd(s);
    if (B.tail === "tall") { tag(P.box(0.17, 0.3, 0.04, x, ty, tz, RED), t); tag(P.box(0.13, 0.07, 0.025, x, ty - 0.09, tz - 0.012, REV), tb); tag(P.box(0.21, 0.34, 0.025, x, ty, tz + 0.014, DARK), tb); }
    else if (B.tail === "bar") { tag(P.box(0.34, 0.1, 0.04, x, ty, tz, RED), t); tag(P.box(0.09, 0.06, 0.025, x - s * 0.12, ty, tz - 0.012, REV), tb); tag(P.box(0.38, 0.13, 0.025, x, ty, tz + 0.014, DARK), tb); }
    else { tag(P.box(0.4, 0.14, 0.04, x, ty, tz, RED), t); tag(P.box(0.11, 0.08, 0.025, x - s * 0.13, ty, tz - 0.012, REV), tb); tag(P.box(0.44, 0.17, 0.025, x, ty, tz + 0.014, DARK), tb); }
  }
  if (B.tail === "bar") P.box(2 * tx - 0.34, 0.05, 0.03, 0, ty, tz + 0.003, [0.32, 0.03, 0.03]);   // the light bar across the tail
  { const by = B.tail === "bar" ? ty - 0.085 : ty; P.box(0.12, 0.05, 0.02, 0, by, rz(by) - 0.012, badge); }   // the badge on the tail
}

// the wheels the garage fits (the first is each model's own)
export const WHEEL_STYLES = [["", "Stock"], ["alloy", "Five-spoke"], ["blackAlloy", "Black five-spoke"], ["sport", "Fine spoke"], ["mesh", "Mesh"], ["dish", "Deep dish"], ["star", "Gold star"], ["steel", "Steelies"]];
/* the garage's kit: a lip spoiler (1) or a wing on stands (2) at the tail, or over the hatch on a hatchback or estate.
   In the car's paint (aPaint) with dark stands. Not offered on vans and pickups (null) */
const KITS = new Map();
export const kitFits = (m) => !m.cargo && !m.bed && !m.livery;
export function kitGeometry(m, kit) {
  if (!kit || !kitFits(m)) return null;
  const key = m.id + ":" + kit; if (KITS.has(key)) return KITS.get(key);
  const P = new Parts(), c = m.cab, hw = m.W / 2, zTail = m.outline[m.outline.length - 1][0], DARK = [0.05, 0.05, 0.055], BODY = [1, 1, 1];
  // the top of the body at z: the highest point of the outline there
  const topAt = (z) => { let y = 0; const o = m.outline; for (let i = 0; i < o.length - 1; i++) { const [z0, y0] = o[i], [z1, y1] = o[i + 1]; if ((z0 - z) * (z1 - z) > 0 || z0 === z1) continue; y = Math.max(y, y0 + (y1 - y0) * (z - z0) / (z1 - z0)); } return y; };
  if (c.hatch) {   // over the hatch, off the back of the roof
    const z = c.zrr - 0.08, y = c.roof + 0.02, w = 2 * (hw - c.inset) - 0.1;
    if (kit === 1) P.box(w, 0.04, 0.26, 0, y + 0.01, z - 0.06, BODY, 1);
    else { P.box(w + 0.06, 0.035, 0.3, 0, y + 0.12, z - 0.12, BODY, 1); for (const s of [-1, 1]) P.box(0.04, 0.12, 0.12, s * (w / 2 - 0.08), y + 0.05, z - 0.06, DARK); }
  } else {
    const z = zTail + 0.22, y = topAt(z);
    if (kit === 1) P.box(m.W - 0.3, 0.05, 0.2, 0, y + 0.03, z, BODY, 1);
    else {
      P.box(m.W - 0.12, 0.035, 0.28, 0, y + 0.3, z - 0.02, BODY, 1);   // the blade
      for (const s of [-1, 1]) { P.box(0.03, 0.14, 0.32, s * (hw - 0.04), y + 0.3, z - 0.02, BODY, 1); P.box(0.05, 0.27, 0.1, s * (hw - 0.38), y + 0.14, z, DARK); }   // end plates, stands
    }
  }
  const g = bake(P.list, 0); KITS.set(key, g); return g;
}

/* a wheel: tyre, rim, the hub (radius 1, width 0.62, axle along x). Three kinds: alloy (five spokes), steel (a
   pressed wheel with a hubcap), sport (fine spokes, a polished lip); steelBlack the police's plain black steel */
const WHEEL = {};
export function wheelGeometry(style = "alloy") {
  if (WHEEL[style]) return WHEEL[style];
  const P = new Parts(), black = style === "steelBlack", steel = style === "steel" || black;
  P.add(new THREE.CylinderGeometry(1, 1, 0.62, 14, 1, true).rotateZ(Math.PI / 2), RUBBER);
  for (const s of [-1, 1]) P.add(new THREE.RingGeometry(style === "sport" ? 0.74 : 0.66, 1, 14, 1).rotateY(s * Math.PI / 2).translate(s * 0.31, 0, 0), [0.08, 0.08, 0.085]);
  if (style === "sport") {
    for (const s of [-1, 1]) { P.add(new THREE.RingGeometry(0.66, 0.74, 14, 1).rotateY(s * Math.PI / 2).translate(s * 0.3, 0, 0), [0.82, 0.83, 0.86]); P.add(new THREE.CircleGeometry(0.66, 12).rotateY(s * Math.PI / 2).translate(s * 0.22, 0, 0), [0.1, 0.1, 0.11]); }
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; P.add(new THREE.BoxGeometry(0.06, 0.6, 0.05).translate(0, 0.33, 0).rotateX(a).translate(0.27, 0, 0), [0.74, 0.75, 0.78]); }
  } else if (steel) {
    const rim = black ? [0.07, 0.07, 0.075] : [0.42, 0.43, 0.45];
    for (const s of [-1, 1]) P.add(new THREE.CircleGeometry(0.66, 12).rotateY(s * Math.PI / 2).translate(s * 0.27, 0, 0), rim);
    if (!black) for (const s of [-1, 1]) { P.add(new THREE.CylinderGeometry(0.5, 0.56, 0.06, 12).rotateZ(Math.PI / 2).translate(s * 0.3, 0, 0), [0.72, 0.73, 0.76]); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; P.box(0.02, 0.1, 0.06, s * 0.335, Math.sin(a) * 0.36, Math.cos(a) * 0.36, [0.2, 0.2, 0.22]); } }
    else for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; P.box(0.04, 0.06, 0.06, 0.31, Math.sin(a) * 0.2, Math.cos(a) * 0.2, [0.5, 0.5, 0.52]); }
  } else if (style === "mesh") {   // a cross-laced mesh with a polished lip
    for (const s of [-1, 1]) { P.add(new THREE.RingGeometry(0.62, 0.68, 14, 1).rotateY(s * Math.PI / 2).translate(s * 0.3, 0, 0), [0.84, 0.85, 0.88]); P.add(new THREE.CircleGeometry(0.62, 12).rotateY(s * Math.PI / 2).translate(s * 0.22, 0, 0), [0.09, 0.09, 0.1]); }
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; for (const t of [0.35, -0.35]) P.add(new THREE.BoxGeometry(0.03, 0.58, 0.03).translate(0, 0.3, 0).rotateZ(0).rotateX(a).applyMatrix4(new THREE.Matrix4().makeRotationX(t * 0.5)).translate(0.27, 0, 0), [0.66, 0.67, 0.7]); }
  } else if (style === "dish") {   // a deep polished dish, six round vents
    for (const s of [-1, 1]) { P.add(new THREE.CylinderGeometry(0.66, 0.6, 0.1, 14).rotateZ(Math.PI / 2).translate(s * 0.27, 0, 0), [0.8, 0.81, 0.84]); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; P.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 8).rotateZ(Math.PI / 2).translate(s * 0.325, Math.sin(a) * 0.4, Math.cos(a) * 0.4), [0.06, 0.06, 0.07]); } }
  } else if (style === "star") {   // six fat gold spokes on black
    for (const s of [-1, 1]) P.add(new THREE.CircleGeometry(0.66, 12).rotateY(s * Math.PI / 2).translate(s * 0.25, 0, 0), [0.06, 0.06, 0.065]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; P.add(new THREE.BoxGeometry(0.1, 0.56, 0.17).translate(0, 0.3, 0).rotateX(a).translate(0.3, 0, 0), [0.78, 0.62, 0.26]); }
  } else {   // alloy (five spokes), or black alloy
    const dark = style === "blackAlloy";
    for (const s of [-1, 1]) P.add(new THREE.CircleGeometry(0.66, 10).rotateY(s * Math.PI / 2).translate(s * 0.27, 0, 0), dark ? [0.1, 0.1, 0.11] : [0.5, 0.51, 0.54]);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; P.add(new THREE.BoxGeometry(0.08, 0.56, 0.12).translate(0, 0.3, 0).rotateX(a).translate(0.3, 0, 0), dark ? [0.13, 0.13, 0.14] : [0.7, 0.71, 0.74]); }
  }
  P.add(new THREE.CylinderGeometry(0.15, 0.15, 0.71, 6).rotateZ(Math.PI / 2), [0.32, 0.32, 0.34]);   // proud of the spoke/hubcap faces (covers where the spokes overlap; no shared plane)
  WHEEL[style] = bake(P.list, 0); return WHEEL[style];
}

/* someone at the wheel, seen through the glass from a distance: a seated torso, head, arms to the wheel.
   aPaint marks the clothes (the colour per instance); in car space for a model's driver's seat */
const DRIVERS = new Map();
export function driverGeometry(m) {
  if (DRIVERS.has(m.id)) return DRIVERS.get(m.id);
  const P = new Parts(), [sx, sy, sz] = m.seat, [wx, wy, wz] = m.wheelAt, SKIN = [0.62, 0.45, 0.34], HAIR = [0.12, 0.09, 0.07];
  const V = (x, y, z) => new THREE.Vector3(x, y, z), lean = -0.18;
  const torso = new THREE.BoxGeometry(0.38, 0.56, 0.22).rotateX(lean).translate(sx, sy + 0.34, sz - 0.18); P.add(torso, [1, 1, 1], 1);
  P.box(0.15, 0.2, 0.17, sx, sy + 0.73, sz - 0.25, SKIN); P.box(0.16, 0.06, 0.18, sx, sy + 0.84, sz - 0.27, HAIR);
  for (const s of [-1, 1]) {
    const sh = V(sx + s * 0.2, sy + 0.55, sz - 0.2), hand = V(wx + s * 0.15, wy + 0.04, wz - 0.06), el = sh.clone().lerp(hand, 0.5).add(V(s * 0.06, -0.12, 0));
    P.bar(sh, el, 0.09, [1, 1, 1], 1); P.bar(el, hand, 0.07, [1, 1, 1], 1); P.box(0.06, 0.06, 0.08, hand.x, hand.y, hand.z, SKIN);
  }
  for (const s of [-1, 1]) P.bar(V(sx + s * 0.1, sy + 0.04, sz - 0.05), V(sx + s * 0.1, sy + 0.1, sz + 0.42), 0.15, [0.2, 0.22, 0.28]);
  const g = bake(P.list, 0); DRIVERS.set(m.id, g); return g;
}

// shared 64x64 clean PS1 automotive paint sheen texture (uniform subtle vertical shading, no noisy stripes)
let CAR_TEX = null;
function carTex() {
  if (CAR_TEX) return CAR_TEX;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext && c.getContext("2d");
  if (!g) return null;
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0.0, "#f2f3f5");
  gr.addColorStop(0.28, "#eceef0");
  gr.addColorStop(0.58, "#e2e4e6");
  gr.addColorStop(1.0, "#d2d4d8");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  bakePS1Canvas(c, 28, 0.35, 0.04);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  CAR_TEX = t;
  return t;
}

/* materials. The body: lambert, flat, textured with weathered PS1 grit, vertex colours times paint where aPaint is set,
   and lamps lighting themselves. The glass: dark murky PS1 tinted Lambert (no shiny Phong plastic). */
export function bodyMaterial(instanced) {
  const tex = carTex();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...(tex ? { map: tex } : {}) });
  const u = { uPaint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 } }; m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aPaint; attribute float aGlow; varying float vGlow; uniform vec3 uPaint;")
      .replace("#include <color_vertex>", `#include <color_vertex>
        vGlow = aGlow;
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, aPaint);
        #else
          vColor.xyz = color.xyz * mix(vec3(1.0), uPaint, aPaint);
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow; uniform float uGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vGlow * uGlow * 1.25;");
  };
  m.customProgramCacheKey = () => "carbody2" + (instanced ? "i" : "");
  return m;
}
export function glassMaterial() {
  return new THREE.MeshLambertMaterial({ color: 0x16222c, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
}
export function wheelMaterial() { return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); }
