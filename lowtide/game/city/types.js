/* Building types for Marlowe Keys: weathered gritty Florida Gothic architecture,
   proper 3D detail (porch posts, fire escapes, 4-leg water towers, true vertical
   neon blades, hill foundation skirts, walkable Bellwether backyards), and 5
   authored landmark builders (Hospital, Precinct, Club Velvet, Gun Shop, Chop Shop). */
import * as THREE from "three";
import { lrand, quad, facade, bays, band, ledge, pier, sills, storefront, awning, parapetRing, ironEscape, waterTower, stairHut, rod, shifted, IRON } from "./ext_midtown.js?v=dev";

const C = (h, k = 0) => new THREE.Color(h).multiplyScalar(1 - k);
const pick = (R, a) => a[(R() * a.length) | 0];

// Sun-bleached, salt-worn Florida coastal Gothic palettes (no toy pastels)
export const PALETTES = {
  deco: ["#C9A692", "#8FB0A6", "#CBB88E", "#B6909E", "#99A6B8", "#CFCBC0", "#8DAEB0", "#C4A07E"],
  stucco: ["#C6BA9E", "#B8A284", "#A4AE9C", "#BFA494", "#9DA7B0", "#C8C0B0", "#B5947E", "#A0A896"],
  house: ["#C8C0B0", "#9FB0B8", "#C2B09C", "#B0BC9E", "#C4AAA8", "#D2CEC4", "#B2ACB8"],
  metal: ["#A8ACA8", "#8D979C", "#A4947E", "#84907E", "#9C7E6A"],
  office: ["#B8C2CC", "#9FB0C2", "#929EA8", "#C2C4C6"],
  awning: ["#8E2A20", "#225042", "#22466A", "#B27E24", "#5C2A52", "#2C2E32"],
  trim: ["#D6D0C4", "#C8C0B2", "#2D3036"]
};

const SIGNS = {
  hotel: ["HOTEL MARISOL", "THE SANDPIPER", "CASA LUNA", "HOTEL CORALINE", "THE GULF ARMS"],
  shop: ["KEYS LIQUOR", "LAVANDERIA", "PHARMACY", "TACOS EL FARO", "SALT & PEPPER DELI", "PAWN & LOAN", "CHECKS CASHED", "SURF SHOP", "SEABREEZE CAFE", "BODEGA", "HARDWARE", "BARBER", "BAR OPEN", "DONUTS", "SODA COLD 75c"]
};
const sign = (kit, name) => Math.max(0, kit.signs.index(name));

export const SHOP_KIND = {
  "KEYS LIQUOR": "liquor", "LAVANDERIA": "laundry", "PHARMACY": "pharmacy",
  "TACOS EL FARO": "cafe", "SALT & PEPPER DELI": "cafe", "PAWN & LOAN": "pawn",
  "CHECKS CASHED": "checks", "SURF SHOP": "surf", "SEABREEZE CAFE": "cafe",
  "BODEGA": "store", "HARDWARE": "hardware", "BARBER": "barber",
  "BAR OPEN": "bar", "DONUTS": "cafe", "SODA COLD 75c": "store",
  "KEYS GUN & TACKLE": "gunshop", "CLUB VELVET": "club",
  "SALT LINE CHOP SHOP": "garage", "MARLOWE GENERAL EMERGENCY": "hospital",
  "MARLOWE KEYS POLICE DEPT": "precinct"
};
const title = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace(" C", " c");

function clutter(kit, F, R, u0, u1, v0, v1, y) {
  const B = kit.B, n = 1 + ((R() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const w = 1.4 + R() * 2.8, d = 1.4 + R() * 2.8;
    const u = u0 + 1 + R() * Math.max(0.1, u1 - u0 - w - 2);
    const v = v0 + 1 + R() * Math.max(0.1, v1 - v0 - d - 2);
    F.box(B.concrete, B.roof, u, u + w, v, v + d, y, y + 0.9 + R() * 1.5, C("#9c978d", R() * 0.2), C("#6a6660"), 4, 4);
  }
}
function parapet(kit, F, u0, u1, v0, v1, y, col) {
  F.box(kit.B.plain, kit.B.plain, u0, u1, v0, v0 + 0.35, y, y + 0.85, col, col, 8, 8);
  F.box(kit.B.plain, kit.B.plain, u0, u1, v1 - 0.35, v1, y, y + 0.85, col, col, 8, 8);
}
// exterior iron fire escape zig-zag on tenement / brick walk-ups
function fireEscape(kit, F, u, v, floors) {
  const B = kit.B, iron = C("#26292e");
  for (let f = 1; f < floors; f++) {
    const y = f * 3.5;
    F.slab(B.plain, B.plain, u, u + 2.6, v - 1.15, v, y, y + 0.12, iron);
    F.box(B.plain, null, u, u + 2.6, v - 1.15, v - 1.07, y + 0.12, y + 1.0, iron, null, 4, 4);
    if (f < floors - 1) {
      // diagonal ladder flight between landings
      const sx = f % 2 ? u + 0.4 : u + 1.9;
      F.box(B.plain, null, sx, sx + 0.24, v - 0.95, v - 0.78, y + 0.12, y + 3.55, iron, null, 4, 4);
    }
  }
}

/* ---------- Tideline ---------- */
export function decoHotel(kit, F, W, D, R, o = {}) {
  const B = kit.B, fl = o.floors || 3 + ((R() * 4) | 0), H = fl * 3.5;
  const wall = C(pick(R, PALETTES.deco)), trim = C(pick(R, PALETTES.trim));
  const rc = R() < 0.55 ? Math.min(5, W * 0.25) : 0;
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(B.shop, rc, 0, W, 0, 0, 3.5, wall, 16, 3.5);
  F.wall(B.deco, rc, 0, W, 0, 3.5, H, wall);
  F.wall(B.deco, W, 0, W, D, 0, H, wall); F.wall(B.deco, W, D, 0, D, 0, H, wall); F.wall(B.deco, 0, D, 0, rc, 0, H, wall);
  if (rc) { F.arc(B.deco, rc, rc, rc, Math.PI, Math.PI * 1.5, 0, H, wall, B.roof, C("#6e6a64"), 6); F.top(B.roof, 0, rc, rc, D, H, C("#6e6a64")); }
  F.top(B.roof, rc, W, 0, D, H, C("#6e6a64"));
  const du = rc + (W - rc) * (0.32 + R() * 0.36);
  const fu = rc ? rc + 1.2 : W * (0.15 + R() * 0.2);
  // floor ledges, split around the vertical blade so the blade never passes through them
  for (let f = 1; f < fl; f++) for (const [a, b] of [[rc, fu - 0.3], [fu + 0.3, W]]) if (b - a > 0.2) F.slab(B.plain, B.plain, a, b, -0.58, 0, f * 3.5 + 2.72, f * 3.5 + 2.9, trim);
  const sk = o.skirt || 0;
  F.slab(B.plain, B.plain, du - 2.6, du + 2.6, -2.3, 0, 3.1, 3.38, trim);
  // canopy support posts
  const posts = [du - 2.35, du + 2.2];
  for (const pu of posts) F.box(B.plain, null, pu, pu + 0.16, -2.15, -1.98, -sk, 3.1, trim, null, 4, 4);
  const hotel = o.name || pick(R, SIGNS.hotel);
  const pm = (rc + W) / 2;
  F.box(B.plain, B.plain, pm - W * 0.18, pm + W * 0.18, 0, 1.2, H, H + 2.2, wall, wall, 8, 8);
  F.box(B.plain, B.plain, pm - W * 0.08, pm + W * 0.08, 0, 1.2, H + 2.2, H + 3.6, trim, trim, 8, 8);
  // true 1:3 vertical neon blade sign (never squashed)
  F.vblade(B.blades, B.plain, kit, hotel.includes("MARISOL") ? "MARISOL" : "HOTEL", fu, 0, Math.max(4.0, H - 5.2), H + 1.8, 1.35, C("#ffffff"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, hotel), du - 2.5, du + 2.5, -2.32, 3.4, 4.15, C("#ffffff"));
  clutter(kit, F, R, rc + 1, W - 1, 3, D - 1, H);
  const solid = [[0, W, 0, D, H + 3.6], ...posts.map((pu) => [pu, pu + 0.16, -2.15, -1.98, 3.1])];
  return { h: H + 3.6, solid, doors: [{ u: du, v: 0, kind: "hotel", name: title(hotel), u0: rc, u1: W, depth: D, face: "shop", ws: rc }] };
}

export function motel(kit, F, W, D, R, o = {}) {
  const B = kit.B, wall = C("#CEC2AC"), trim = C("#255848"), v0 = D - 11, H = 7;
  F.skirt(B.concrete, 0, W, v0, D, o.skirt || 0);
  F.box(B.motel, B.roof, 0, W, v0, D, 0, H, wall, C("#6e6a64"), 16, 3.5);
  F.slab(B.plain, B.plain, 0, W, v0 - 1.9, v0, 3.3, 3.5, C("#b8b0a2"));
  F.slab(B.plain, B.plain, 0, W, v0 - 1.9, v0 - 1.78, 3.5, 4.5, trim);
  const sk = o.skirt || 0, solid = [[0, W, v0, D, H + 1]];
  for (let u = 1; u < W; u += 4) { F.box(B.plain, null, u, u + 0.22, v0 - 1.9, v0 - 1.66, -sk, 3.3, trim, null, 8, 8); solid.push([u, u + 0.22, v0 - 1.9, v0 - 1.66, 3.3]); }
  F.skirt(B.concrete, W - 5.5, W - 0.95, v0 - 3.3, v0 - 2.0, sk);
  solid.push([W - 5.5, W - 0.95, v0 - 3.3, v0 - 2.0, 3.4]);
  // exterior steel staircase on the right end connecting ground lot to upper walkway
  for (let st = 0; st < 8; st++) {
    const su = W - 5.5 + st * 0.55, sy = st * 0.42;
    F.box(B.concrete, B.concrete, su, su + 0.6, v0 - 3.3, v0 - 2.0, sy, sy + 0.16, C("#9c968c"), C("#9c968c"), 4, 4);
  }
  F.box(B.plain, null, W - 5.6, W - 1.1, v0 - 3.35, v0 - 3.25, -sk, 3.8, trim, null, 4, 4);
  F.awning(B.tile, 0, W, v0, H + 0.6, 1.5, 0.9, C("#ffffff"));
  // lit courtyard motel pool in the front lot
  const pu0 = W * 0.52, pu1 = Math.min(W - 3, pu0 + 10), pv0 = 5, pv1 = Math.max(pv0 + 5, v0 - 6);
  const pool = (pu1 - pu0 > 5 && pv1 - pv0 > 4) ? { u0: pu0, u1: pu1, v0: pv0, v1: pv1 } : null;
  if (pool) {
    F.skirt(B.concrete, pool.u0 - 0.5, pool.u1 + 0.5, pool.v0 - 0.5, pool.v1 + 0.5, sk);
    F.slab(B.concrete, B.concrete, pool.u0 - 0.5, pool.u1 + 0.5, pool.v0 - 0.5, pool.v1 + 0.5, 0, 0.18, C("#c4bcb0"));
    F.top(B.water, pool.u0, pool.u1, pool.v0, pool.v1, 0.19, C("#ffffff"), 4);
  }
  // roadside neon totem pole
  F.box(B.plain, B.plain, 2.5, 3.0, 1.4, 1.9, -sk, 9.2, trim, trim, 8, 8);
  solid.push([2.5, 3.0, 1.4, 1.9, 9.2]);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "SEAGRAPE MOTOR INN"), 0.4, 5.2, 1.1, 6.2, 8.6, C("#ffffff"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "MOTEL VACANCY"), 1.0, 4.6, 1.1, 4.8, 5.8, C("#ffffff"));
  return {
    h: H + 1, pool, solid,
    lot: { u0: 0, u1: pool ? pool.u0 - 1.2 : W, v0: 0.5, v1: v0 - 2, avoid: [[2.3, 3.2, 1.2, 2.1]] },
    doors: [{ u: 7, v: v0, kind: "motel", name: "Seagrape Motor Inn", u0: 4, u1: 12, depth: 11, face: "motel", ws: 0 }]
  };
}

export function diner(kit, F, W, D, R, o = {}) {
  const B = kit.B, r = Math.min(3.8, D / 2), H = 4.3, wall = C("#BCC4C8");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(B.shop, r, 0, W - r, 0, 0, H - 0.9, wall, 16, 3.4);
  F.wall(B.metal, r, 0, W - r, 0, H - 0.9, H, C("#962B20"), 8, 1);
  // chrome fluted fascia trim
  F.slab(B.plain, B.plain, r - 0.3, W - r + 0.3, -0.35, 0.1, H - 0.95, H - 0.78, C("#d8dee2"));
  F.slab(B.plain, B.plain, r - 0.3, W - r + 0.3, -0.35, 0.1, H - 0.12, H + 0.08, C("#d8dee2"));
  F.wall(B.metal, W - r, D, r, D, 0, H, wall, 8, 4);
  F.arc(B.metal, W - r, r, r, -Math.PI / 2, Math.PI / 2, 0, H, wall, B.roof, C("#6e6a64"), 6, 8, 4);
  F.arc(B.metal, r, r, r, Math.PI / 2, Math.PI * 1.5, 0, H, wall, B.roof, C("#6e6a64"), 6, 8, 4);
  if (D > 2 * r) { F.wall(B.metal, W, r, W, D - r, 0, H, wall, 8, 4); F.wall(B.metal, 0, D - r, 0, r, 0, H, wall, 8, 4); }
  F.top(B.roof, r, W - r, 0, D, H, C("#6e6a64"));
  for (const su of [W / 2 - 3.2, W / 2 + 3.0]) F.box(B.plain, null, su, su + 0.22, 0.9, 1.15, H, H + 1.2, C("#303438"), null, 4, 4);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "NITE OWL DINER"), W / 2 - 4.2, W / 2 + 4.2, 0.85, H + 1.0, H + 3.0, C("#ffffff"));
  return { h: H + 3, doors: [{ u: W / 2, v: 0, kind: "diner", name: "Nite Owl Diner", u0: 0, u1: W, depth: D, face: "shop", ws: r }] };
}

/* ---------- Midtown ---------- */
export function shopRow(kit, F, W, D, R, o = {}) {
  // NOTE: shared-RNG calls (R) are made in exactly the same order/count as before; new detail uses a local RNG
  const B = kit.B, fl = o.floors || 1 + ((R() * 3) | 0);
  const wall = C(pick(R, PALETTES.stucco), R() * 0.12);
  const upperB = R() < 0.35 ? B.tenement : R() < 0.5 ? B.brick : B.stucco;
  const raw = [];
  for (let u = 0; u < W - 2; u += 7 + R() * 5) {
    const u1 = Math.min(W, u + 5 + R() * 3), col = C(pick(R, PALETTES.awning)), name = pick(R, SIGNS.shop);
    raw.push({ a: u, b: u1, col, name, awn: R() < 0.78 });
  }
  const escape = fl >= 3 && W > 10 && R() < 0.45;
  const blade = R() < 0.28 ? (R() < 0.5 ? "BAR" : "LOAN") : null;
  const L = lrand(F, W, D, 11), sk = o.skirt || 0;
  const G = 4.15, nf = fl - 1, yT = G + nf * 3.5, H = yT + 0.45, P = 0.8;
  const trim = C(pick(L, ["#D6D0C4", "#C8C0B2", "#E2DCCE", "#8E8476"])), kick = wall.clone().multiplyScalar(0.6);
  const fascia = L() < 0.5 ? trim : wall.clone().multiplyScalar(0.86);
  const [nb, bw] = bays(W), [nd, bd] = bays(D);
  F.skirt(B.concrete, 0, W, 0, D, sk);
  // ---- ground storey: piered storefronts, never overlapping (units clamped to the next one)
  for (let i = 0; i < raw.length; i++) raw[i].b = Math.min(raw[i].b, i + 1 < raw.length ? raw[i + 1].a : W);
  const pw = 0.42, edges = new Set([0, W]), doors = [];
  let cur = 0;
  const gapWall = (a, b) => {
    if (b - a < 0.05) return;
    const [n, w] = bays(b - a);
    if (b - a > 1.6) { facade(F, upperB, a, 0, b, 0, 0.62, G - 0.55, wall, w, 0.62); band(F, B.plain, a, 0, b, 0, 0, 0.62, kick); band(F, B.plain, a, 0, b, 0, G - 0.55, 3.6, wall); }
    else band(F, B.plain, a, 0, b, 0, 0, 3.6, wall);
  };
  for (const s of raw) {
    gapWall(cur, s.a + (s.a > 0 ? pw / 2 : pw));
    const a = s.a + (s.a > 0 ? pw / 2 : pw), b = s.b - pw / 2 - (s.b >= W ? pw / 2 : 0);
    edges.add(s.a); edges.add(s.b); cur = s.b - pw / 2 - (s.b >= W ? pw / 2 : 0);
    if (b - a < 3) { gapWall(a, b); continue; }
    const du = (a + b) / 2;
    storefront(F, B, a, b, du, wall, kick);
    if (s.awn) awning(F, B.awning, a + 0.12, b - 0.12, 3.0, 1.4, 0.55, s.col);
    const sw = Math.min(b - a - 0.7, 4.6);
    F.sign3D(B.signs, B.plain, kit, sign(kit, s.name), du - sw / 2, du + sw / 2, -0.2, 3.16, 3.9, C("#ffffff"));
    doors.push({ u: du, v: 0, kind: SHOP_KIND[s.name] || "store", name: title(s.name), u0: s.a, u1: s.b, depth: D, face: "shop", ws: 0 });
  }
  gapWall(cur, W);
  for (const e of edges) pier(F, B.plain, Math.max(0, e - pw / 2), Math.min(W, e + pw / 2), 0.14, 0, 3.6, fascia);
  // ---- fascia, upper floors on whole bays/floors, cornices
  band(F, B.plain, 0, 0, W, 0, 3.6, nf ? G : H + P, fascia);
  if (nf) {
    ledge(F, B.plain, -0.05, W + 0.05, -0.22, 0, G - 0.15, G, trim);
    facade(F, upperB, 0, 0, W, 0, G, yT, wall, bw, G);
    band(F, B.plain, 0, 0, W, 0, yT, H + P, wall);
    for (let f = 0; f < nf; f++) sills(F, B.plain, 0, nb, bw, G + f * 3.5, trim);
  }
  ledge(F, B.plain, -0.05, W + 0.05, -0.34, 0, H - 0.12, H + 0.08, trim);
  // sides and back (floors aligned with the front)
  for (const [a0, b0, a1, b1, len, n, w] of [[W, 0, W, D, D, nd, bd], [W, D, 0, D, W, nb, bw], [0, D, 0, 0, D, nd, bd]]) {
    facade(F, upperB, a0, b0, a1, b1, 0, yT, wall, w, G);
    band(F, B.plain, a0, b0, a1, b1, yT, H + P, wall);
  }
  F.top(B.roof, 0, W, 0, D, H, C("#6e6a64"));
  parapetRing(F, B.plain, W, D, H, P, wall);
  if (escape) ironEscape(F, B.plain, (nb - 0.5) * bw, Array.from({ length: nf }, (_, f) => G + f * 3.5 + 0.02));
  // corner neon blade on walk-ups only (it needs a wall to hang on)
  if (blade && nf) F.vblade(B.blades, B.plain, kit, blade, 0.3, 0, G + 0.3, Math.min(G + 3.4, yT + 0.2), 0.95, C("#ffffff"));
  clutter(kit, F, R, 0.4, W - 0.4, Math.max(0.4, D * 0.3), D - 0.4, H);
  return { h: H + P, solid: [[0, W, 0, D, H + P]], doors };
}

export function apartment(kit, F, W, D, R, o = {}) {
  // NOTE: shared-RNG calls (R) are made in exactly the same order/count as before; new detail uses a local RNG
  const B = kit.B, fl = o.floors || 3 + ((R() * 5) | 0);
  const wall = C(pick(R, PALETTES.stucco), R() * 0.14), rail = C(pick(R, PALETTES.trim));
  const shop = R() < 0.55, upperB = R() < 0.45 ? B.tenement : B.stucco;
  const escape = fl >= 3 && W > 12 && R() < 0.55;
  const names = []; if (shop) for (let u = 0.5; u < W - 3; u += 9) names.push(pick(R, SIGNS.shop));
  const tank = R() < 0.65 && W > 7 && D > 7 ? [R(), R()] : null;
  const L = lrand(F, W, D, 23), sk = o.skirt || 0;
  const G = 4.15, nf = fl - 1, yT = G + nf * 3.5, H = yT + 0.45, P = 0.8;
  const trim = C(pick(L, ["#D6D0C4", "#C8C0B2", "#E2DCCE"])), kick = wall.clone().multiplyScalar(0.6);
  const [nb, bw] = bays(W), [nd, bd] = bays(D);
  const li = nb % 2 ? (nb - 1) / 2 : nb / 2 - (L() < 0.5 ? 1 : 0);   // lobby bay
  const esc = escape ? nb - 1 : -1, balc = L() < 0.7;
  F.skirt(B.concrete, 0, W, 0, D, sk);
  const doors = [];
  // ---- ground storey
  const lu0 = li * bw, lu1 = lu0 + bw, ldu = lu0 + bw / 2;
  storefront(F, B, lu0 + 0.2, lu1 - 0.2, ldu, wall, kick);
  for (const e of [lu0, lu1]) pier(F, B.plain, e - (e > 0 ? 0.2 : 0), e + (e < W ? 0.2 : 0), 0.22, 0, 3.6, trim);
  ledge(F, B.plain, ldu - 1.4, ldu + 1.4, -1.1, 0, 2.95, 3.12, trim);       // entry canopy
  if (shop) {
    const groups = [[0, li], [li + 1, nb]], units = [];
    for (const [g0, g1] of groups) { let k = g0; while (k < g1) { const n = g1 - k === 3 || g1 - k === 1 ? g1 - k : 2; units.push([k, k + n]); k += n; } }
    units.forEach(([k0, k1], i) => {
      const a = k0 * bw, b = k1 * bw, du = (a + b) / 2, name = names[i % names.length];
      storefront(F, B, a + 0.2, b - 0.2, du, wall, kick);
      if (L() < 0.6) awning(F, B.awning, a + 0.3, b - 0.3, 3.0, 1.3, 0.5, C(pick(L, PALETTES.awning)));
      const sw = Math.min(b - a - 0.9, 4.6);
      F.sign3D(B.signs, B.plain, kit, sign(kit, name), du - sw / 2, du + sw / 2, -0.2, 3.16, 3.9, C("#ffffff"));
      doors.push({ u: du, v: 0, kind: SHOP_KIND[name] || "store", name: title(name), u0: a, u1: b, depth: D, face: "shop", ws: 0 });
      for (const e of [a, b]) if (e !== lu0 && e !== lu1) pier(F, B.plain, Math.max(0, e - 0.2), Math.min(W, e + 0.2), 0.14, 0, 3.6, wall);
    });
    band(F, B.plain, 0, 0, W, 0, 3.6, G, wall);
  } else {
    for (const [a, b] of [[0, lu0], [lu1, W]]) if (b - a > 0.1) {
      facade(F, upperB, a, 0, b, 0, 0.65, G, wall, bw, 0.65);
      band(F, B.plain, a, 0, b, 0, 0, 0.65, kick);
    }
    band(F, B.plain, lu0, 0, lu1, 0, 3.6, G, wall);
  }
  doors.push({ u: ldu, v: 0, kind: "apartment", name: "Apartments", u0: lu0, u1: lu1, depth: D, face: shop ? "shop" : "stucco", ws: 0 });
  // ---- upper floors: whole bays, balconies stacked over alternate windows, sills elsewhere
  ledge(F, B.plain, -0.05, W + 0.05, -0.22, 0, G - 0.15, G, trim);
  facade(F, upperB, 0, 0, W, 0, G, yT, wall, bw, G);
  const hasBalc = (k) => balc && k % 2 === 1 && k !== esc;
  for (let f = 0; f < nf; f++) {
    const yb = G + f * 3.5;
    sills(F, B.plain, 0, nb, bw, yb, trim, (k) => hasBalc(k));
    for (let k = 0; k < nb; k++) if (hasBalc(k)) {
      const c = (k + 0.5) * bw, a = c - 1.35, b = c + 1.35;
      ledge(F, B.plain, a, b, -1.15, 0, yb + 0.02, yb + 0.18, C("#b5afa4"));
      band(F, B.plain, a, -1.15, b, -1.15, yb + 0.18, yb + 1.05, rail);
      band(F, B.plain, a, 0, a, -1.15, yb + 0.18, yb + 1.05, rail); band(F, B.plain, b, -1.15, b, 0, yb + 0.18, yb + 1.05, rail);
    }
  }
  if (escape) ironEscape(F, B.plain, (nb - 0.5) * bw, Array.from({ length: nf }, (_, f) => G + f * 3.5 + 0.02));
  // ---- crown
  band(F, B.plain, 0, 0, W, 0, yT, H + P, wall);
  ledge(F, B.plain, -0.08, W + 0.08, -0.4, 0, H - 0.14, H + 0.08, trim);
  for (const [a0, b0, a1, b1, w] of [[W, 0, W, D, bd], [W, D, 0, D, bw], [0, D, 0, 0, bd]]) {
    facade(F, upperB, a0, b0, a1, b1, 0, yT, wall, w, G);
    band(F, B.plain, a0, b0, a1, b1, yT, H + P, wall);
  }
  F.top(B.roof, 0, W, 0, D, H, C("#6e6a64"));
  parapetRing(F, B.plain, W, D, H, P, wall);
  // rooftop: stair hut back-right, water tank set back on the left, AC clutter front-right
  stairHut(F, kit, W - 4.2, W - 1.0, D - 4.2, D - 1.0, H, wall);
  let th = H;
  if (tank && W >= 14) {
    const u = 1.1 + tank[0] * Math.max(0, W * 0.5 - 4.2), v = Math.max(1.1, D * 0.45) + tank[1] * Math.max(0, D - 3.1 - Math.max(1.1, D * 0.45));
    waterTower(F, kit, u, Math.min(v, D - 3.1), H); th = H + 5.2;
  }
  clutter(kit, F, L, W * 0.5, W - 0.4, 0.4, D - 4.6, H);
  return { h: Math.max(H + 2.75, th), doors };
}

export function theatre(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 13.5, wall = C("#B28C72"), face = C("#D2B48E"), trim = C("#E6DCC6"), red = C("#7A1E1E"), dark = C("#2a2422");
  const sk = o.skirt || 0, du = W / 2, P = 1.0;
  F.skirt(B.concrete, 0, W, 0, D, sk);
  // brick flanks & back with whole bays; the street front is a smooth deco stucco face
  const [, bd] = bays(D), [, bw] = bays(W);
  for (const [a0, b0, a1, b1, w] of [[W, 0, W, D, bd], [W, D, 0, D, bw], [0, D, 0, 0, bd]]) {
    facade(F, B.brick, a0, b0, a1, b1, 0, H - 0.5, wall, w, -0.5);
    band(F, B.plain, a0, b0, a1, b1, H - 0.5, H + P, wall);
  }
  // ground: glass entrance doors in the middle, lit poster cases either side, piers at the ends
  storefront(F, B, du - 4.4, du + 4.4, du, face, dark);
  for (const [a, b] of [[0, du - 4.4], [du + 4.4, W]]) band(F, B.plain, a, 0, b, 0, 0, 3.7, face);
  for (const pu of [1.7, 4.3, W - 6.1, W - 3.5]) {
    F.box(B.plain, B.plain, pu - 0.1, pu + 1.9, -0.14, 0, 0.75, 2.85, dark, dark, 4, 4, "flr");
    quad(F, B.lamp, pu + 0.05, -0.15, pu + 1.75, -0.15, 0.9, 2.7, C("#e8c890"), 0, 1, 0, 1, false);
  }
  for (const e of [0, du - 4.4, du + 4.4, W]) pier(F, B.plain, Math.max(0, e - 0.3), Math.min(W, e + 0.3), 0.2, 0, 3.7, trim);
  // upper face with deco pilasters
  // upper face: plain band over the marquee, brick window bays either side of a smooth centre panel
  const fb = W / 5, yw = 6.5;
  band(F, B.plain, 0, 0, W, 0, 3.7, yw, face);
  for (const [a, b] of [[0, 2 * fb], [3 * fb, W]]) facade(F, B.brick, a, 0, b, 0, yw, H, wall, fb, yw);
  band(F, B.plain, 2 * fb, 0, 3 * fb, 0, yw, H, face);
  band(F, B.plain, 0, 0, W, 0, H, H + P, face);
  for (const y of [yw - 0.12]) ledge(F, B.plain, 0, W, -0.22, 0, y, y + 0.14, trim);
  for (const pu of [0.0, fb - 0.3, 2 * fb - 0.3, 3 * fb - 0.3, 4 * fb - 0.3, W - 0.6]) pier(F, B.plain, Math.max(0, pu), Math.min(W, pu + 0.6), 0.3, 4.6, H + P + 0.3, trim);
  for (const fu of [du - 1.7, du + 1.4]) pier(F, B.plain, fu, fu + 0.3, 0.35, 6.8, H + 4.2, trim);
  ledge(F, B.plain, -0.1, W + 0.1, -0.35, 0, H + P, H + P + 0.25, trim);
  // stepped central pylon the vertical blade hangs from
  F.box(B.plain, B.plain, du - 2.6, du + 2.6, 0, 1.4, H, H + 4.2, face, trim, 4, 4);
  F.box(B.plain, B.plain, du - 1.6, du + 1.6, 0.1, 1.2, H + 4.2, H + 4.9, trim, trim, 4, 4);
  F.top(B.roof, 0, W, 0, D, H, C("#6e6a64"));
  parapetRing(F, B.plain, W, D, H, P + 0.25, wall);
  // marquee: canopy box, chaser-light strips, soffit lamps, readerboard, tie rods
  const m0 = 2.2, m1 = W - 2.2;
  F.box(B.plain, B.plain, m0, m1, -3.2, 0, 3.75, 4.45, red, dark, 4, 4, "flr");
  F.under(B.plain, m0, m1, -3.2, 0, 3.75, C("#d8cfbe"));
  for (const y of [3.8, 4.3]) quad(F, B.lamp, m0, -3.22, m1, -3.22, y, y + 0.1, C("#ffe6a0"), 0, 1, 0, 1, false);
  for (let i = 0; i < 5; i++) { const lu = m0 + 1.4 + i * (m1 - m0 - 2.8) / 4; F.under(B.lamp, lu - 0.35, lu + 0.35, -2.2, -1.5, 3.73, C("#fff0c8")); }
  F.sign3D(B.signs, B.plain, kit, sign(kit, "PALM SQUARE THEATRE"), du - 4.8, du + 4.8, -3.0, 4.5, 6.45, C("#ffffff"));
  for (const [lu, wu] of [[m0 + 0.6, m0 + 0.6], [m1 - 0.6, m1 - 0.6]]) rod(F, B.plain, [lu, -2.9, 4.45], [wu, -0.05, 6.3], 0.12, IRON);
  F.vblade(B.blades, B.plain, kit, "THEATRE", du, 0, 6.8, H + 3.8, 1.55, C("#ffffff"));
  // ticket booth tucked beside the doors
  F.box(B.plain, B.plain, du - 3.9, du - 2.3, -1.3, 0, 0, 2.6, trim, red, 4, 4, "flr");
  quad(F, B.lamp, du - 3.75, -1.31, du - 2.45, -1.31, 1.2, 2.1, C("#f2d8a0"), 0, 1, 0, 1, false);
  const solid = [[0, W, 0, D, H + 4.9], [du - 3.9, du - 2.3, -1.3, 0, 2.6]];
  const doors = [{ u: du, v: 0, kind: "theatre", name: "Palm Square Theatre", u0: 0, u1: W, depth: D, face: "shop", ws: 2 }];
  return { h: H + 4.9, solid, doors };
}

export function gasStation(kit, F, W, D, R, o = {}) {
  const B = kit.B, sh = 10, sk = o.skirt || 0, kv = D - sh, red = C("#9A2B20"), white = C("#E4E0D6"), kw = C("#DAD3C6");
  // ---- kiosk: glazed front, red fascia, roof overhang, ice chest & propane cage
  const k0 = 2, k1 = W - 2, du = W / 2;
  F.skirt(B.concrete, k0, k1, kv, D - 1, sk);
  const K = shifted(F, 0, kv);
  storefront(K, B, k0 + 0.3, k1 - 0.3, du, kw, C("#7a7468"));
  for (const e of [k0, k1]) pier(K, B.plain, e - (e === k0 ? 0 : 0.3), e + (e === k0 ? 0.3 : 0), 0.12, 0, 3.6, kw);
  band(F, B.plain, k0, kv, k1, kv, 3.6, 4.4, red);
  for (const [a0, b0, a1, b1] of [[k1, kv, k1, D - 1], [k1, D - 1, k0, D - 1], [k0, D - 1, k0, kv]]) F.wall(B.plain, a0, b0, a1, b1, 0, 3.6, kw, 4, 4);
  for (const [a0, b0, a1, b1] of [[k1, kv, k1, D - 1], [k1, D - 1, k0, D - 1], [k0, D - 1, k0, kv]]) band(F, B.plain, a0, b0, a1, b1, 3.6, 4.4, red);
  F.top(B.roof, k0, k1, kv, D - 1, 4.4, C("#6e6a64"));
  F.box(B.plain, B.plain, k0 - 0.3, k1 + 0.3, kv - 1.0, kv, 4.4, 4.62, white, white, 4, 4, "flr"); F.under(B.plain, k0 - 0.3, k1 + 0.3, kv - 1.0, kv, 4.4, white);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "GAS OPEN 24"), du - 3.0, du + 3.0, kv - 0.2, 3.7, 4.3, C("#ffffff"));
  F.box(B.plain, B.plain, k0 + 1.0, k0 + 2.6, kv - 0.9, kv, 0, 1.1, C("#e8ecee"), C("#c8ccd0"), 4, 4, "flr");
  F.box(B.plain, B.plain, k1 - 2.4, k1 - 0.8, kv - 1.0, kv, 0, 1.7, C("#3a4a3c"), C("#3a4a3c"), 4, 4, "flr");
  const solid = [[k0, k1, kv, D - 1, 4.62], [k0 + 1.0, k0 + 2.6, kv - 0.9, kv, 1.1], [k1 - 2.4, k1 - 0.8, kv - 1.0, kv, 1.7]], avoid = [];
  // ---- canopy: white deck, red stripe all round, lamp panels underneath
  const c0 = 3, c1 = kv - 3, a0 = 2.5, a1 = W - 2.5, cy = 4.6, ct = 5.45;
  F.box(B.plain, B.plain, a0, a1, c0, c1, cy, ct, white, C("#bcb8b0"), 4, 4);
  F.under(B.plain, a0, a1, c0, c1, cy, C("#d6d2c8"));
  const sy0 = cy + 0.25, sy1 = cy + 0.55;
  band(F, B.plain, a0, c0 - 0.02, a1, c0 - 0.02, sy0, sy1, red); band(F, B.plain, a1 + 0.02, c0, a1 + 0.02, c1, sy0, sy1, red);
  band(F, B.plain, a1, c1 + 0.02, a0, c1 + 0.02, sy0, sy1, red); band(F, B.plain, a0 - 0.02, c1, a0 - 0.02, c0, sy0, sy1, red);
  const vm = (c0 + c1) / 2, isl = [];
  for (let u = 7; u < W - 6; u += 6.5) isl.push(u + 0.4);
  for (const iu of isl) for (const lv of [vm - 2.6, vm + 2.6]) F.under(B.lamp, iu - 1.6, iu + 1.6, lv - 0.6, lv + 0.6, cy - 0.02, C("#fff4d8"));
  // ---- pump islands (long, along the fuelling lanes), dispensers, bollards, canopy columns
  isl.forEach((iu, i) => {
    F.skirt(B.concrete, iu - 0.6, iu + 0.6, vm - 2.3, vm + 2.3, sk);
    F.slab(B.concrete, B.concrete, iu - 0.6, iu + 0.6, vm - 2.3, vm + 2.3, 0, 0.2, C("#9c968c"));
    avoid.push([iu - 0.8, iu + 0.8, vm - 2.5, vm + 2.5]);
    F.box(B.plain, B.plain, iu - 0.35, iu + 0.35, vm - 0.55, vm + 0.55, 0.2, 1.7, C("#d0ccc4"), red, 4, 4);
    F.box(B.plain, B.plain, iu - 0.38, iu + 0.38, vm - 0.58, vm + 0.58, 1.7, 2.05, red, red, 4, 4);
    for (const s of [-1, 1]) quad(F, B.lamp, iu + s * 0.36, vm - s * 0.38, iu + s * 0.36, vm + s * 0.38, 1.1, 1.45, C("#a8e8d0"), 0, 1, 0, 1, false);
    solid.push([iu - 0.6, iu + 0.6, vm - 2.3, vm + 2.3, 2.05]);
    const outer = i === 0 || i === isl.length - 1;
    for (const pv of [vm - 1.85, vm + 1.85]) {
      if (outer) { F.box(B.plain, null, iu - 0.25, iu + 0.25, pv - 0.25, pv + 0.25, 0.2, cy, C("#c4c0b8"), null, 4, 4); solid.push([iu - 0.25, iu + 0.25, pv - 0.25, pv + 0.25, cy]); }
      else F.box(B.plain, B.plain, iu - 0.12, iu + 0.12, pv - 0.12, pv + 0.12, 0.2, 1.1, C("#d8b02a"), C("#d8b02a"), 4, 4);
    }
  });
  // ---- price pylon: two legs, price panel with lit rows, logo sign on top
  for (const lu of [0.45, 3.15]) { F.box(B.plain, null, lu, lu + 0.3, 0.6, 0.9, -sk, 4.4, C("#2a2d32"), null, 4, 4); solid.push([lu, lu + 0.3, 0.6, 0.9, 6.3]); }
  F.box(B.plain, B.plain, 0.3, 3.6, 0.55, 0.95, 2.4, 4.4, C("#1e2024"), C("#1e2024"), 4, 4);
  for (const y of [2.65, 3.25, 3.85]) quad(F, B.lamp, 0.6, 0.53, 3.3, 0.53, y, y + 0.35, C("#ffb040"), 0, 1, 0, 1, false);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "GAS OPEN 24"), 0.3, 3.6, 0.5, 4.5, 6.15, C("#ffffff"));
  F.box(B.plain, B.plain, 0.2, 3.7, 0.5, 0.92, 6.23, 6.4, red, red, 4, 4);
  avoid.push([0.1, 3.8, 0.3, 1.2]);
  return {
    h: 5.45, lot: { u0: 1, u1: W - 1, v0: 1, v1: kv - 1.5, avoid }, solid,
    doors: [{ u: du, v: kv, kind: "store", name: "Gas Open 24", u0: 2, u1: W - 2, depth: sh - 1, face: "shop", ws: 2 }]
  };
}

/* ---------- Downtown ---------- */
export function tower(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = o.h || 40 + R() * 90;
  const glass = C(pick(R, PALETTES.office)), stone = C(pick(R, ["#B8B0A0", "#A9A296", "#C4BEB2", "#9A9288"]));
  const offB = R() < 0.45 ? B.office_dark : B.office;
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(B.shop, 0, 0, W, 0, 0, 3.8, stone, 16, 3.8);
  F.wall(B.concrete_wall, 0, 0, W, 0, 3.8, 8.2, stone);
  F.wall(B.concrete_wall, W, 0, W, D, 0, 8.2, stone);
  F.wall(B.concrete_wall, W, D, 0, D, 0, 8.2, stone);
  F.wall(B.concrete_wall, 0, D, 0, 0, 0, 8.2, stone);
  F.top(B.roof, 0, W, 0, D, 8.2, C("#6a6660"));
  const s = 2 + R() * 2, step = H > 75 ? H * (0.55 + R() * 0.15) : H;
  F.box(offB, B.roof, s, W - s, s, D - s, 8.2, step, glass, C("#5c5e62"));
  let topSet = s;
  if (step < H) {
    const s2 = s + 2.5 + R() * 2; topSet = s2;
    F.box(offB, B.roof, s2, W - s2, s2, D - s2, step, H, glass, C("#5c5e62"));
    clutter(kit, F, R, s2, W - s2, s2, D - s2, H);
  } else clutter(kit, F, R, s, W - s, s, D - s, H);
  const ci = topSet + 2.2;
  if (R() < 0.5) F.box(B.glass || B.plain, B.roof, ci, W - ci, ci, D - ci, H, H + 4, C("#ffffff"), C("#7a848c"), 8, 8);
  else F.box(B.plain, B.plain, W / 2 - 0.3, W / 2 + 0.3, D / 2 - 0.3, D / 2 + 0.3, H, H + 10 + R() * 12, C("#b2b4b8"), C("#b2b4b8"), 8, 8);
  // FIXED: anchor tower roof sign flush against the ACTUAL upper setback topSet (never floating in mid-air!)
  if (o.name) F.sign3D(B.signs, B.plain, kit, sign(kit, o.name), topSet + 1.5, W - topSet - 1.5, topSet - 0.25, H - 5.2, H - 1.5, C("#ffffff"));
  return { h: H, doors: [{ u: W / 2, v: 0, kind: "office", name: o.name ? title(o.name) : "Lobby", u0: 0, u1: W, depth: D, face: "shop", ws: 0 }] };
}

export function office(kit, F, W, D, R, o = {}) {
  const B = kit.B, fl = 6 + ((R() * 9) | 0), H = fl * 3.5;
  const pickKind = R();
  const facB = pickKind < 0.35 ? B.brick : pickKind < 0.65 ? B.office : pickKind < 0.85 ? B.office_dark : B.concrete_wall;
  const wall = C(facB === B.brick ? pick(R, ["#A86854", "#986450", "#B48670", "#C0B6A6"]) : pick(R, PALETTES.office));
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(B.shop, 0, 0, W, 0, 0, 3.5, wall, 16, 3.5);
  F.wall(facB, 0, 0, W, 0, 3.5, H, wall);
  for (const [a, b, c, d] of [[W, 0, W, D], [W, D, 0, D], [0, D, 0, 0]]) F.wall(facB, a, b, c, d, 0, H, wall);
  F.top(B.roof, 0, W, 0, D, H, C("#6a6660"));
  F.slab(B.plain, B.plain, -0.4, W + 0.4, -0.8, D + 0.4, H, H + 0.9, C("#C8C2B6"));
  clutter(kit, F, R, 0, W, 0, D, H + 0.9);
  return { h: H + 0.9, doors: [{ u: W / 2, v: 0, kind: "office", name: "Lobby", u0: 0, u1: W, depth: D, face: "shop", ws: 0 }] };
}

export function garage(kit, F, W, D, R, o = {}) {
  const B = kit.B, lv = 4, col = C("#9E9A90");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  for (let k = 0; k <= lv; k++) F.slab(B.concrete, B.concrete, 0, W, 0, D, k * 3, k * 3 + 0.42, col);
  for (let u = 0; u <= W; u += W / 5) for (const v of [0, D]) {
    F.box(B.concrete, null, Math.min(u, W - 0.5), Math.min(u, W - 0.5) + 0.5, Math.min(v, D - 0.5), Math.min(v, D - 0.5) + 0.5, 0, lv * 3, col, null, 4, 4);
  }
  for (let k = 1; k <= lv; k++) F.slab(B.concrete, null, 0, W, -0.05, 0.2, k * 3 + 0.42, k * 3 + 1.25, col);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "PIER 9"), 1, 6.5, -0.32, 1.2, 2.5, C("#ffffff"));
  return { h: lv * 3 + 1.2, doors: [{ u: W / 2, v: 0, kind: "garage", name: "Pier 9 Garage", u0: 0, u1: W, depth: D, face: "none", ws: 0 }] };
}

/* ---------- Port Salt ---------- */
export function warehouse(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 8 + R() * 5, wall = C(pick(R, PALETTES.metal), R() * 0.15);
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.metal, null, 0, W, 0, D, 0, H, wall, null, 8, 8);
  if (R() < 0.5) F.gable(B.metal, 0, W, 0, D, H, 2.5, C("#7c8286"), true, B.metal, wall);
  else for (let u = 0; u < W - 0.1; u += 8) F.gable(B.metal, u, Math.min(W, u + 8), 0, D, H, 2.2, C("#7c8286"), false);
  const annex = R() < 0.6, doorEnd = annex ? W - 7.3 : W - 0.5, sk = o.skirt || 0;
  for (let u = 3; u + 4.5 <= doorEnd; u += 9) F.wall(B.door, u, -0.05, u + 4.5, -0.05, 0, 4.6, C("#ffffff"), 4.5, 4.6);
  F.skirt(B.concrete, 0, W, -2.2, 0, sk);
  F.slab(B.concrete, B.concrete, 0, W, -2.2, 0, 0, 1.1, C("#948e82"));
  const solid = [[0, W, 0, D, H], [0, W, -2.2, 0, 1.1]];
  if (annex) {
    F.skirt(B.concrete, W - 7, W, -4.5, -2.2, sk);
    F.box(B.stucco, B.roof, W - 7, W, -4.5, 0, 0, 3.5, C(pick(R, PALETTES.stucco)), C("#6e6a64"), 16, 14, "flr");
    solid.push([W - 7, W, -4.5, 0, 3.5]);
  }
  const doors = [{ u: 5.25, v: -2.2, kind: "warehouse", name: "Warehouse", roller: true, u0: 0, u1: W, depth: D, face: "none", ws: 0, front: 0 }];
  return { h: H + 2.5, solid, doors };
}

export function longshoreHall(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 10.5;
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.brick, B.roof, 0, W, 0, D, 0, H, C("#A86854"), C("#6e6a64"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "LONGSHORE HALL"), W / 2 - 7, W / 2 + 7, -0.2, H - 3.2, H - 0.8, C("#ffffff"));
  F.slab(B.plain, B.plain, W / 2 - 3, W / 2 + 3, -2.5, 0, 3.2, 3.5, C("#D8D0C2"));
  F.box(B.plain, null, 1, 1.15, -1, -0.85, -(o.skirt || 0), 12, C("#cccccc"), null, 8, 8);
  parapet(kit, F, 0, W, 0, D, H, C("#98604E"));
  return { h: H + 0.8, doors: [{ u: W / 2, v: 0, kind: "hall", name: "Longshore Hall", u0: 0, u1: W, depth: D, face: "stucco", ws: 0 }] };
}

// Upgraded lattice ship-to-shore port crane with cross-bracing, trolley cab & stays
export function crane(kit, F, R) {
  const B = kit.B, red = C("#9A2E22"), white = C("#D4D0C8"), g = 16, H = 26;
  for (const [u, v] of [[0, 0], [g, 0], [0, 12], [g, 12]]) {
    F.box(B.plain, null, u, u + 0.9, v, v + 0.9, 0, H, ((u ? 1 : 0) + (v ? 1 : 0)) % 2 ? red : white, null, 8, 8);
    // concrete bogie rail base
    F.box(B.concrete, B.concrete, u - 0.35, u + 1.25, v - 0.45, v + 1.35, 0, 1.4, C("#4a4c50"), C("#4a4c50"), 4, 4);
  }
  // horizontal portal ties & cross-braces
  for (const y of [8, 17]) {
    F.box(B.plain, B.plain, 0, g + 0.9, 0.2, 0.7, y, y + 0.5, white, white, 4, 4);
    F.box(B.plain, B.plain, 0, g + 0.9, 12.2, 12.7, y, y + 0.5, white, white, 4, 4);
    F.box(B.plain, B.plain, 0.2, 0.7, 0, 12.9, y, y + 0.5, red, red, 4, 4);
    F.box(B.plain, B.plain, g + 0.2, g + 0.7, 0, 12.9, y, y + 0.5, red, red, 4, 4);
  }
  F.box(B.plain, B.plain, -1, g + 2, -1, 13.5, H, H + 2.2, red, red, 8, 8);
  F.box(B.plain, B.plain, g / 2 - 1, g / 2 + 1.5, -40, 26, H + 2.2, H + 3.4, white, white, 8, 8);
  F.box(B.plain, B.plain, g / 2 - 1.5, g / 2 + 2, -8, -4, H - 3.5, H, C("#C88E24"), C("#C88E24"), 8, 8);
  F.box(B.plain, B.plain, g / 2 - 0.5, g / 2 + 0.5, 4, 5, H + 3.4, H + 12.5, red, red, 8, 8);
  return { h: H + 3.4 };
}

export function tank(kit, F, r, H, col) {
  const B = kit.B;
  F.arc(B.metal, r, r, r, 0, Math.PI * 2, 0, H, col, B.roof, C("#7c7c7c"), 12, 8, 8);
  return { h: H };
}

/* ---------- Bellwether Houses (walkable backyards, porch posts, hill skirts) ---------- */
export function house(kit, F, W, D, R, o = {}) {
  const B = kit.B, fl = R() < 0.42 ? 2 : 1, H = fl * 3, wall = C(pick(R, PALETTES.house)), tileRoof = R() < 0.6;
  const bw = Math.min(W - 4, 9 + R() * 3), bd = Math.min(D - 6, 8 + R() * 3), u0 = R() < 0.5 ? 0.5 : W - bw - 0.5, v0 = 1.2;
  const siding = R() < 0.55;
  F.skirt(B.concrete, u0, u0 + bw, v0, v0 + bd, o.skirt || 0);
  F.box(siding ? B.siding : B.stucco, null, u0, u0 + bw, v0, v0 + bd, 0, H, wall, null, siding ? 8 : 16, siding ? 6 : 14);
  const rm = tileRoof ? B.tile : B.shingle, rc = C("#ffffff");
  if (R() < 0.5) F.hip(rm, u0 - 0.5, u0 + bw + 0.5, v0 - 0.5, v0 + bd + 0.5, H, 2.2, rc);
  else F.gable(rm, u0 - 0.5, u0 + bw + 0.5, v0 - 0.5, v0 + bd + 0.5, H, 2.2, rc, true, siding ? B.siding : B.stucco, wall);

  const solid = [[u0, u0 + bw, v0, v0 + bd, H]];
  // attached garage
  const gu = u0 < 1 ? u0 + bw + 0.3 : u0 - 4.3;
  if (gu > 0 && gu + 4 < W) {
    F.skirt(B.concrete, gu, gu + 4, v0 + 0.5, v0 + 6.5, o.skirt || 0);
    F.box(B.stucco, B.roof, gu, gu + 4, v0 + 0.5, v0 + 6.5, 0, 2.8, wall, C("#6e6a64"), 16, 14, "brl");
    F.wall(B.door, gu, v0 + 0.5, gu + 4, v0 + 0.5, 0, 2.6, C("#ffffff"), 4, 2.6);
    F.wall(B.stucco, gu, v0 + 0.5, gu + 4, v0 + 0.5, 2.6, 2.8, wall);
    solid.push([gu, gu + 4, v0 + 0.5, v0 + 6.5, 2.8]);
  }
  // covered front porch with REAL support posts and wooden deck slab
  const pu0 = u0 + bw * 0.25, pu1 = u0 + bw * 0.75, sk = o.skirt || 0;
  F.skirt(B.concrete, pu0, pu1, v0 - 1.9, v0, sk);
  F.slab(B.wood, B.wood, pu0, pu1, v0 - 1.9, v0, 0, 0.16, C("#8a6e52"));
  F.slab(B.plain, B.plain, pu0, pu1, v0 - 1.9, v0, 2.6, 2.8, C("#D8D0C2"));
  for (const pu of [pu0 + 0.12, pu1 - 0.26]) { F.box(B.plain, null, pu, pu + 0.14, v0 - 1.82, v0 - 1.68, 0.16, 2.6, C("#D8D0C2"), null, 4, 4); solid.push([pu, pu + 0.14, v0 - 1.82, v0 - 1.68, 2.6]); }

  // low front yard picket/stucco fence with wide open driveway & walkway gaps
  if (R() < 0.72) {
    for (const [a, b] of [[0, pu0 - 0.6], [pu1 + 0.6, W]]) {
      if (b - a > 1.2) { F.skirt(B.concrete, a, b, -0.5, -0.38, sk); F.slab(B.plain, B.plain, a, b, -0.5, -0.38, 0, 0.95, C("#CEC6B8")); solid.push([a, b, -0.5, -0.38, 0.95]); }
    }
  }
  // rimmed backyard swimming pool (walkable backyard!)
  const pool = D - v0 - bd > 8 && R() < 0.5 ? { u0: u0 + 1, u1: u0 + Math.min(bw, 8), v0: v0 + bd + 2.5, v1: v0 + bd + 6.2 } : null;
  if (pool) {
    F.skirt(B.concrete, pool.u0 - 0.45, pool.u1 + 0.45, pool.v0 - 0.45, pool.v1 + 0.45, sk);
    F.slab(B.concrete, B.concrete, pool.u0 - 0.45, pool.u1 + 0.45, pool.v0 - 0.45, pool.v1 + 0.45, 0, 0.14, C("#C4BCB0"));
    F.top(B.water, pool.u0, pool.u1, pool.v0, pool.v1, 0.15, C("#ffffff"), 4);
  }
  return {
    h: H + 2.2, pool, yard: true, solid,
    doors: [{ u: u0 + bw / 2, v: v0, kind: "house", name: "House", u0, u1: u0 + bw, depth: bd, face: siding ? "siding" : "stucco", ws: u0 }]
  };
}

/* ---------- 5 Authored Landmarks (Hospital, Precinct, Club Velvet, Gun Shop, Chop Shop) ---------- */
export function hospital(kit, F, W, D, R, o = {}) {
  const B = kit.B, FH = 3.8, H = FH * 4, main = C("#CED4D6"), white = C("#E8ECEC"), accent = C("#2E6D76"), red = C("#B82626");
  const sk = o.skirt || 0, du = W / 2, P = 1.0, T = 3.2;   // T = width of the white stair towers at each end
  F.skirt(B.concrete, 0, W, 0, D, sk);
  // ---- front: glazed lobby, concrete wings, floors aligned to the 3.8 m bands
  const [, bw] = bays(W - 2 * T, 3.6), [, bd] = bays(D);
  storefront(F, B, du - 5, du + 5, du, main, C("#8c9498"), FH);
  for (const [a, b] of [[T, du - 5], [du + 5, W - T]]) facade(F, B.concrete_wall, a, 0, b, 0, 0, FH, main, bw, 0, FH);
  facade(F, B.concrete_wall, T, 0, W - T, 0, FH, H, main, bw, 0, FH);
  for (const pu of [du - 5, du + 5]) pier(F, B.plain, pu - 0.25, pu + 0.25, 0.2, 0, FH, white);
  band(F, B.plain, T, 0, W - T, 0, H, H + P, main);
  // end stair towers rise above the parapet; bands run between them (and stop either side of the cross)
  for (const [a, b] of [[0, T], [W - T, W]]) {
    F.box(B.plain, B.plain, a, b, -0.6, 0, 0, H + P + 1.4, white, white, 4, 4, "flr");
    for (let f = 0; f < 4; f++) quad(F, B.glass, a + 1.1, -0.62, b - 1.1, -0.62, f * FH + 1.0, f * FH + 3.2, C("#9fb8c4"), 0, 1, 0, 1, false);
  }
  for (let f = 1; f < 4; f++) {
    const y = f * FH, segs = f === 1 ? [[T, W - T]] : [[T, du - 2.9], [du + 2.9, W - T]];
    for (const [a, b] of segs) ledge(F, B.plain, a, b, -0.35, 0, y - 0.15, y + 0.15, accent);
  }
  // ---- sides & back
  for (const [a0, b0, a1, b1, w] of [[W, 0, W, D, bd], [W, D, 0, D, bw], [0, D, 0, 0, bd]]) {
    facade(F, B.concrete_wall, a0, b0, a1, b1, 0, H, main, w, 0, FH);
    band(F, B.plain, a0, b0, a1, b1, H, H + P, main);
  }
  F.top(B.roof, 0, W, 0, D, H, C("#5c6064"));
  parapetRing(F, B.plain, W, D, H, P, main);
  // ---- ER drive-under canopy, red fascia, sign standing on it, columns at the outer corners
  const e0 = du - 7, e1 = du + 7;
  F.box(B.plain, B.plain, e0, e1, -5.0, 0, 3.95, 4.55, white, C("#b8bcbe"), 4, 4, "flr");
  F.under(B.plain, e0, e1, -5.0, 0, 3.95, C("#dfe3e4"));
  for (const [a0, b0, a1, b1] of [[e0, -5.02, e1, -5.02], [e1 + 0.02, -5.0, e1 + 0.02, 0], [e0 - 0.02, 0, e0 - 0.02, -5.0]]) band(F, B.plain, a0, b0, a1, b1, 4.08, 4.34, red);
  for (const lu of [du - 4, du, du + 4]) F.under(B.lamp, lu - 0.8, lu + 0.8, -3.2, -1.8, 3.93, C("#f4f8ff"));
  const cols = [[e0 + 0.4, -4.6], [e1 - 0.85, -4.6]];
  for (const [pu, pv] of cols) F.box(B.concrete, null, pu, pu + 0.45, pv, pv + 0.45, -sk, 3.95, main, null, 4, 4);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "MARLOWE GENERAL EMERGENCY"), du - 5.5, du + 5.5, -4.95, 4.62, 5.9, C("#ffffff"));
  // ---- lit red cross on a white plate
  F.box(B.plain, B.plain, du - 2.7, du + 2.7, -0.22, 0, 7.95, 12.95, white, white, 4, 4, "flr");
  F.box(B.lamp, B.lamp, du - 0.6, du + 0.6, -0.34, -0.22, 8.4, 12.5, red, red, 4, 4, "flr");
  for (const [a, b] of [[du - 2.2, du - 0.6], [du + 0.6, du + 2.2]]) F.box(B.lamp, B.lamp, a, b, -0.34, -0.22, 9.85, 11.05, red, red, 4, 4, "flr");
  // ---- roof: mechanical penthouse, helipad with an H, AC units in front of the penthouse
  F.box(B.metal, B.roof, 3.6, 10.6, D - 8, D - 2, H, H + 3.2, C("#a8aca8"), C("#5c6064"), 8, 6);
  const hp0 = W - 12.5, hp1 = W - 3.5, hv0 = 4.5, hv1 = 13.5, hy = H + 0.3;
  F.box(B.concrete, B.concrete, hp0, hp1, hv0, hv1, H, hy, C("#8c8c88"), C("#7a7c7a"), 4, 4);
  const hm = (hp0 + hp1) / 2, hvm = (hv0 + hv1) / 2;
  for (const [a, b, c, d] of [[hm - 2, hm - 1.3, hvm - 2.5, hvm + 2.5], [hm + 1.3, hm + 2, hvm - 2.5, hvm + 2.5], [hm - 1.3, hm + 1.3, hvm - 0.35, hvm + 0.35]]) F.top(B.plain, a, b, c, d, hy + 0.02, white);
  for (const [a, b, c, d] of [[hp0, hp1, hv0, hv0 + 0.3], [hp0, hp1, hv1 - 0.3, hv1], [hp0, hp0 + 0.3, hv0 + 0.3, hv1 - 0.3], [hp1 - 0.3, hp1, hv0 + 0.3, hv1 - 0.3]]) F.top(B.plain, a, b, c, d, hy + 0.02, C("#d8b02a"));
  clutter(kit, F, R, 3.6, hp0 - 0.6, 1.0, D - 8.6, H);
  const solid = [[0, W, 0, D, H + P + 1.4], ...cols.map(([pu, pv]) => [pu, pu + 0.45, pv, pv + 0.45, 4.55])];
  return { h: H + P + 1.4, solid, doors: [{ u: du, v: 0, kind: "hospital", name: "Marlowe General ER", u0: 0, u1: W, depth: D, face: "shop", ws: 0 }] };
}

export function precinct(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 11.5, stone = C("#B8B2A4"), navy = C("#1E324C");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.concrete_wall, B.roof, 0, W, 0, D, 0, H, stone, C("#5c5e62"));
  F.wall(B.shop, 3, -0.02, W - 3, -0.02, 0, 3.6, stone, 16, 3.6);
  // civic portico platform, broad front step, flanking cheek curbs & columns
  const du = W / 2;
  F.skirt(B.concrete, du - 5.5, du + 5.5, -3.35, 0, o.skirt || 0);
  F.slab(B.concrete, B.concrete, du - 5.5, du + 5.5, -2.8, 0, 0, 0.32, C("#9c968c"));
  F.slab(B.concrete, B.concrete, du - 3.6, du + 3.6, -3.35, -2.8, 0, 0.16, C("#a8a298"));
  // low stone cheek walls flanking the front steps
  F.slab(B.concrete, B.concrete, du - 5.5, du - 3.6, -2.8, -2.4, 0.32, 0.62, stone);
  F.slab(B.concrete, B.concrete, du + 3.6, du + 5.5, -2.8, -2.4, 0.32, 0.62, stone);
  F.slab(B.plain, B.plain, du - 5.5, du + 5.5, -2.8, 0, 3.6, 4.3, navy);
  const cols = [du - 5.0, du - 2.4, du + 2.1, du + 4.7];
  for (const pu of cols) F.box(B.concrete, null, pu, pu + 0.35, -2.5, -2.15, 0.32, 3.6, stone, null, 4, 4);
  // twin blue police precinct globes flanking the doors
  const globes = [du - 1.7, du + 1.4];
  for (const gu of globes) {
    F.box(B.plain, null, gu, gu + 0.25, -2.2, -1.95, 0.32, 2.2, C("#242830"), null, 4, 4);
    F.box(B.lamp, B.lamp, gu - 0.08, gu + 0.33, -2.28, -1.87, 2.2, 2.65, C("#3b88ff"), C("#3b88ff"), 4, 4);
  }
  F.sign3D(B.signs, B.plain, kit, sign(kit, "MARLOWE KEYS POLICE DEPT"), du - 5.2, du + 5.2, -2.9, 4.35, 5.5, C("#ffffff"));
  parapet(kit, F, 0, W, 0, D, H, navy);
  const solid = [
    [0, W, 0, D, H + 1.0],
    // low vehicle-blocking platform slab (h=0.18 lets pedestrians step up onto the platform cleanly)
    [du - 5.5, du + 5.5, -2.8, 0, 0.18],
    // flanking cheek walls on left/right of the steps
    [du - 5.5, du - 3.6, -2.8, -2.4, 0.62],
    [du + 3.6, du + 5.5, -2.8, -2.4, 0.62],
    // 4 portico columns + 2 blue precinct lamp pedestals
    ...cols.map((pu) => [pu, pu + 0.35, -2.5, -2.15, 4.3]),
    ...globes.map((gu) => [gu, gu + 0.25, -2.2, -1.95, 2.7])
  ];
  const platforms = [
    [du - 5.5, du + 5.5, -2.8, 0.1, 0.32],
    [du - 3.6, du + 3.6, -3.35, -2.75, 0.16]
  ];
  return { h: H + 1.0, solid, platforms, doors: [{ u: du, v: 0, kind: "precinct", name: "Marlowe Keys PD", u0: 0, u1: W, depth: D, face: "shop", ws: 3 }] };
}

export function club(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 8.4, wall = C("#262030");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.club_neon, B.roof, 0, W, 0, D, 0, H, C("#ffffff"), C("#3a3840"));
  // recessed dark marquee canopy + glowing magenta trim
  const du = W / 2;
  F.slab(B.plain, B.plain, du - 4.0, du + 4.0, -2.4, 0, 3.2, 3.7, wall);
  F.slab(B.lamp, B.lamp, du - 4.05, du + 4.05, -2.46, -2.36, 3.25, 3.42, C("#ff38a4"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "CLUB VELVET"), du - 3.6, du + 3.6, -2.48, 3.75, 4.85, C("#ffffff"));
  F.vblade(B.blades, B.plain, kit, "VELVET", Math.max(1.5, du - 4.8), 0, 3.4, H + 2.6, 1.45, C("#ffffff"));
  // velvet rope stanchions flanking the entrance
  const stans = [du - 1.8, du + 1.6];
  for (const su of stans) F.box(B.plain, null, su, su + 0.14, -2.1, -1.96, -(o.skirt || 0), 1.05, C("#c4a038"), null, 4, 4);
  const solid = [
    [0, W, 0, D, H + 2.6],
    ...stans.map((su) => [su, su + 0.14, -2.1, -1.96, 1.1])
  ];
  return { h: H + 2.6, solid, doors: [{ u: du, v: 0, kind: "club", name: "Club Velvet", u0: 0, u1: W, depth: D, face: "none", ws: 0 }] };
}

export function gunshop(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 5.4, wall = C("#A09886"), paint = C("#8a7f70"), iron = C("#1e2024"), sk = o.skirt || 0, du = W / 2;
  F.skirt(B.concrete, 0, W, 0, D, sk);
  // concrete-block shell and parapet; the front gets a raised false front carrying the sign and blade
  for (const [a0, b0, a1, b1] of [[W, 0, W, D], [W, D, 0, D], [0, D, 0, 0]]) F.wall(B.concrete, a0, b0, a1, b1, 0, H + 0.7, wall, 4, 4);
  F.top(B.roof, 0, W, 0, D, H, C("#585450"));
  parapetRing(F, B.plain, W, D, H, 0.7, paint);
  const FT = H + 2.1;
  band(F, B.plain, 0, 0, W, 0, 3.4, FT, paint);
  ledge(F, B.plain, -0.1, W + 0.1, -0.3, 0.3, FT, FT + 0.2, iron, true);
  // barred display windows either side of the door, steel bulkheads, rolled-shutter housings
  for (const [a, b] of [[0.9, du - 1.0], [du + 1.0, W - 0.9]]) {
    storefront(F, B, a, b, null, wall, C("#4a4e54"), 3.4);
    for (let u = a + 0.25; u < b - 0.1; u += 0.32) quad(F, B.plain, u, -0.14, u + 0.06, -0.14, 0.5, 2.6, iron, 0, 0.1, 0, 1, false);
    for (const y of [0.5, 2.55]) F.box(B.plain, B.plain, a, b, -0.18, 0, y, y + 0.08, iron, iron, 4, 4, "f");
    ledge(F, B.plain, a - 0.05, b + 0.05, -0.32, 0, 2.85, 3.25, C("#5a5e64"));
  }
  for (const [a, b] of [[0, 0.9], [du - 1.0, du + 1.0], [W - 0.9, W]]) band(F, B.plain, a, 0, b, 0, 0, 3.4, paint);
  for (const [a, b] of [[0, 0.9], [W - 0.9, W]]) pier(F, B.concrete, a, b, 0.12, 0, 3.4, wall);
  F.slab(B.plain, B.plain, 0.5, W - 0.5, -1.4, 0, 3.5, 3.8, C("#2a2c30"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "KEYS GUN & TACKLE"), du - 4.3, du + 4.3, -0.2, 4.35, 6.4, C("#ffffff"));
  F.vblade(B.blades, B.plain, kit, "GUNS", 0.95, 0, 3.95, FT - 0.15, 1.2, C("#ffffff"));
  return { h: FT + 0.2, solid: [[0, W, 0, D, FT + 0.2]], doors: [{ u: du, v: 0, kind: "gunshop", name: "Keys Gun & Tackle", u0: 0, u1: W, depth: D, face: "shop", ws: 1 }] };
}

export function chopshop(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 6.2, wall = C("#8a8c88");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.metal, B.roof, 0, W, 0, D, 0, H, wall, C("#56585c"), 8, 6);
  // twin industrial roller bays
  F.wall(B.door, 1.5, -0.05, 6.2, -0.05, 0, 4.1, C("#ffffff"), 4.7, 4.1);
  if (W > 13) F.wall(B.door, W - 6.2, -0.05, W - 1.5, -0.05, 0, 4.1, C("#ffffff"), 4.7, 4.1);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "SALT LINE CHOP SHOP"), W / 2 - 4.8, W / 2 + 4.8, -0.22, 4.4, 5.8, C("#ffffff"));
  return { h: H + 0.5, doors: [{ u: 3.85, v: 0, kind: "garage", name: "Salt Line Chop Shop", roller: true, u0: 0, u1: W, depth: D, face: "none", ws: 0 }] };
}
