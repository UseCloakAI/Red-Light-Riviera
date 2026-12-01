/* Building types for Marlowe Keys: weathered gritty Florida Gothic architecture,
   proper 3D detail (porch posts, fire escapes, 4-leg water towers, true vertical
   neon blades, hill foundation skirts, walkable Bellwether backyards), and 5
   authored landmark builders (Hospital, Precinct, Club Velvet, Gun Shop, Chop Shop). */
import * as THREE from "three";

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
  const B = kit.B, fl = o.floors || 1 + ((R() * 3) | 0), H = fl * 3.6 + 0.6;
  const wall = C(pick(R, PALETTES.stucco), R() * 0.12);
  const upperB = R() < 0.35 ? B.tenement : R() < 0.5 ? B.brick : B.stucco;
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(B.shop, 0, 0, W, 0, 0, 3.6, wall, 16, 3.6);
  if (fl > 1) F.wall(upperB, 0, 0, W, 0, 3.6, H, wall);
  else F.wall(B.plain, 0, 0, W, 0, 3.6, H, wall, 8, 8);
  F.wall(upperB, W, 0, W, D, 0, H, wall); F.wall(upperB, W, D, 0, D, 0, H, wall); F.wall(upperB, 0, D, 0, 0, 0, H, wall);
  F.top(B.roof, 0, W, 0, D, H, C("#6e6a64"));
  const doors = [], sk = o.skirt || 0, solid = [[0, W, 0, D, H + 0.8]];
  for (let u = 0; u < W - 2; u += 7 + R() * 5) {
    const u1 = Math.min(W, u + 5 + R() * 3), col = C(pick(R, PALETTES.awning)), name = pick(R, SIGNS.shop);
    if (R() < 0.78) {
      F.awning(B.awning, u + 0.3, u1 - 0.3, 0, 3.3, 1.6, 0.7, col);
      // slim awning support rods
      F.box(B.plain, null, u + 0.35, u + 0.45, -1.5, -1.4, -sk, 2.6, C("#2a2c30"), null, 4, 4);
      F.box(B.plain, null, u1 - 0.45, u1 - 0.35, -1.5, -1.4, -sk, 2.6, C("#2a2c30"), null, 4, 4);
      solid.push([u + 0.35, u + 0.45, -1.5, -1.4, 2.6], [u1 - 0.45, u1 - 0.35, -1.5, -1.4, 2.6]);
    }
    F.sign3D(B.signs, B.plain, kit, sign(kit, name), u + 0.45, u1 - 0.45, -0.18, 3.65, 4.35, C("#ffffff"));
    if (u1 - u > 3) doors.push({ u: (u + u1) / 2, v: 0, kind: SHOP_KIND[name] || "store", name: title(name), u0: u, u1, depth: D, face: "shop", ws: 0 });
  }
  parapet(kit, F, 0, W, 0, D, H, wall);
  if (fl >= 3 && W > 10 && R() < 0.45) fireEscape(kit, F, W - 3.6, 0, fl);
  // blade sits at the corner, clear of the first shop's sign box (which starts at u = 0.37)
  if (R() < 0.28) F.vblade(B.blades, B.plain, kit, R() < 0.5 ? "BAR" : "LOAN", 0.2, 0, 4.0, 6.8, 0.95, C("#ffffff"));
  clutter(kit, F, R, 0, W, 1, D, H);
  return { h: H + 0.8, solid, doors };
}

export function apartment(kit, F, W, D, R, o = {}) {
  const B = kit.B, fl = o.floors || 3 + ((R() * 5) | 0), H = fl * 3.5;
  const wall = C(pick(R, PALETTES.stucco), R() * 0.14), rail = C(pick(R, PALETTES.trim));
  const shop = R() < 0.55, upperB = R() < 0.45 ? B.tenement : B.stucco;
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.wall(shop ? B.shop : upperB, 0, 0, W, 0, 0, 3.5, wall, 16, shop ? 3.5 : 14);
  F.wall(upperB, 0, 0, W, 0, 3.5, H, wall);
  F.wall(upperB, W, 0, W, D, 0, H, wall); F.wall(upperB, W, D, 0, D, 0, H, wall); F.wall(upperB, 0, D, 0, 0, 0, H, wall);
  F.top(B.roof, 0, W, 0, D, H, C("#6e6a64"));
  const escape = fl >= 3 && W > 12 && R() < 0.55;
  for (let f = 1; f < fl; f++) for (let u = 2; u + 3 < W; u += 8) {
    if (escape && u + 3.2 > W - 3.4) continue;   // never overlap the fire escape bay
    F.slab(B.plain, B.plain, u, u + 3.2, -1.2, 0, f * 3.5, f * 3.5 + 0.18, C("#b5afa4"));
    F.slab(B.plain, B.plain, u, u + 3.2, -1.2, -1.1, f * 3.5 + 0.18, f * 3.5 + 1.05, rail);
  }
  if (escape) fireEscape(kit, F, W - 3.2, 0, fl);
  const doors = [];
  if (shop) for (let u = 0.5; u < W - 3; u += 9) {
    const name = pick(R, SIGNS.shop);
    F.sign3D(B.signs, B.plain, kit, sign(kit, name), u, u + 5, -0.18, 2.9, 3.45, C("#ffffff"));
    doors.push({ u: u + 2.5, v: 0, kind: SHOP_KIND[name] || "store", name: title(name), u0: Math.max(0, u - 0.5), u1: Math.min(W, u + 5.5), depth: D, face: "shop", ws: 0 });
  }
  const lu = shop ? (doors.length > 1 ? (doors[0].u + doors[1].u) / 2 : W - 1.6) : W / 2;
  const lu0 = shop ? (doors.length > 1 ? doors[0].u1 : Math.max(0, W - 3.2)) : 0;
  const lu1 = shop ? (doors.length > 1 ? doors[1].u0 : W) : W;
  if (lu > 1 && lu < W - 1 && lu1 - lu0 > 2) doors.push({ u: (lu0 + lu1) / 2, v: 0, kind: "apartment", name: "Apartments", u0: lu0, u1: lu1, depth: D, face: shop ? "shop" : "stucco", ws: 0 });
  parapet(kit, F, 0, W, 0, D, H, wall);
  // proper 4-legged rooftop water tower (fixed from old 1-leg floating box)
  if (R() < 0.65 && W > 7 && D > 7) {
    const u = 2 + R() * (W - 6.5), v = 2 + R() * (D - 6.5);
    for (const [du, dv] of [[0, 0], [1.8, 0], [0, 1.8], [1.8, 1.8]]) {
      F.box(B.plain, null, u + du, u + du + 0.18, v + dv, v + dv + 0.18, H, H + 2.1, C("#3a3c40"), null, 4, 4);
    }
    F.arc(B.wood, u + 0.98, v + 0.98, 1.45, 0, Math.PI * 2, H + 2.1, H + 4.4, C("#8c7358"), B.shingle, C("#4a4c50"), 8, 6, 4);
  }
  F.box(B.concrete, B.roof, W - 4, W - 1, D - 4, D - 1, H, H + 2.6, wall, C("#6e6a64"), 4, 4);
  return { h: H + 4.5, doors };
}

export function theatre(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 13.5, wall = C("#B28C72");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.brick, B.roof, 0, W, 0, D, 0, H, wall, C("#6e6a64"));
  F.wall(B.shop, 2, -0.02, W - 2, -0.02, 0, 3.6, wall, 16, 3.6);
  F.slab(B.plain, B.plain, 0.8, W - 0.8, -3.2, 0, 3.6, 4.35, C("#D8D0C2"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "PALM SQUARE THEATRE"), 1.6, W - 1.6, -3.22, 4.35, 6.2, C("#ffffff"));
  const doors = [{ u: W / 2, v: 0, kind: "theatre", name: "Palm Square Theatre", u0: 0, u1: W, depth: D, face: "shop", ws: 2 }];
  F.vblade(B.blades, B.plain, kit, "THEATRE", W / 2, 0, 6.4, H + 3.6, 1.55, C("#ffffff"));
  return { h: H + 4, doors };
}

export function gasStation(kit, F, W, D, R, o = {}) {
  const B = kit.B, sh = 10;
  F.skirt(B.concrete, 2, W - 2, D - sh, D - 1, o.skirt || 0);
  F.box(B.shop, B.roof, 2, W - 2, D - sh, D - 1, 0, 3.9, C("#DAD3C6"), C("#6e6a64"), 16, 3.9);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "GAS OPEN 24"), W / 2 - 3.4, W / 2 + 3.4, D - sh - 0.18, 3.95, 4.95, C("#ffffff"));
  const c0 = 3, c1 = D - sh - 3;
  // canopy fascia + bright underside lamps
  F.slab(B.plain, B.plain, 2.5, W - 2.5, c0, c1, 4.6, 5.35, C("#9A2B20"));
  F.slab(B.plain, B.plain, 2.7, W - 2.7, c0 + 0.2, c1 - 0.2, 4.5, 4.6, C("#D6D2C8"));
  const sk = o.skirt || 0, solid = [[2, W - 2, D - sh, D - 1, 3.9]], avoid = [];
  for (const [u, v] of [[4.8, c0 + 2], [W - 4.8, c0 + 2], [4.8, c1 - 2], [W - 4.8, c1 - 2]]) {
    F.box(B.plain, null, u - 0.28, u + 0.28, v - 0.28, v + 0.28, -sk, 4.6, C("#c4c0b8"), null, 8, 8);
    solid.push([u - 0.28, u + 0.28, v - 0.28, v + 0.28, 4.6]); avoid.push([u - 0.4, u + 0.4, v - 0.4, v + 0.4]);
  }
  // detailed concrete pump islands & fuel dispensers
  for (let u = 7; u < W - 6; u += 6.5) {
    const vm = (c0 + c1) / 2;
    F.skirt(B.concrete, u - 0.7, u + 1.5, vm - 1.2, vm + 1.2, sk);
    F.slab(B.concrete, B.concrete, u - 0.7, u + 1.5, vm - 1.2, vm + 1.2, 0, 0.2, C("#9c968c"));
    avoid.push([u - 0.8, u + 1.6, vm - 1.3, vm + 1.3]);
    F.box(B.plain, B.plain, u, u + 0.8, vm - 0.42, vm + 0.42, 0.2, 1.75, C("#d0ccc4"), C("#9A2B20"), 8, 8);
    F.box(B.lamp, null, u + 0.12, u + 0.68, vm - 0.44, vm - 0.42, 1.15, 1.5, C("#a8e8d0"), null, 4, 4);
    solid.push([u - 0.5, u + 1.3, vm - 0.8, vm + 0.8, 1.75]);
  }
  // price totem pole
  F.box(B.plain, B.plain, 0.6, 1.0, 0.6, 1.0, -sk, 6.4, C("#2a2d32"), C("#2a2d32"), 8, 8);
  solid.push([0.6, 1.0, 0.6, 1.0, 6.4]); avoid.push([0.2, 3.5, 0.3, 1.2]);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "GAS OPEN 24"), 0.2, 3.4, 0.5, 4.5, 6.2, C("#ffffff"));
  return {
    h: 5.4, lot: { u0: 1, u1: W - 1, v0: 1, v1: D - sh - 0.5, avoid }, solid,
    doors: [{ u: W / 2, v: D - sh, kind: "store", name: "Gas Open 24", u0: 2, u1: W - 2, depth: sh - 1, face: "shop", ws: 2 }]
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
  const B = kit.B, H = 15, main = C("#CED4D6"), accent = C("#2E6D76"), red = C("#B82626");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  // 4-story brutalist medical block
  F.wall(B.shop, 0, 0, W, 0, 0, 3.8, main, 16, 3.8);
  F.wall(B.concrete_wall, 0, 0, W, 0, 3.8, H, main);
  F.wall(B.concrete_wall, W, 0, W, D, 0, H, main);
  F.wall(B.concrete_wall, W, D, 0, D, 0, H, main);
  F.wall(B.concrete_wall, 0, D, 0, 0, 0, H, main);
  F.top(B.roof, 0, W, 0, D, H, C("#5c6064"));
  // turquoise horizontal window bands & rooftop parapet
  for (let f = 1; f < 4; f++) F.slab(B.plain, B.plain, -0.25, W + 0.25, -0.35, 0.05, f * 3.8 - 0.15, f * 3.8 + 0.15, accent);
  parapet(kit, F, 0, W, 0, D, H, main);
  // ambulance ER drive-under canopy + columns
  const du = W / 2;
  F.slab(B.plain, B.plain, du - 6.5, du + 6.5, -4.8, 0, 3.7, 4.3, C("#E2E6E8"));
  F.slab(B.plain, B.plain, du - 6.5, du + 6.5, -4.9, -4.65, 3.75, 4.25, red);
  for (const pu of [du - 6.0, du + 5.7]) F.box(B.concrete, null, pu, pu + 0.35, -4.5, -4.15, -(o.skirt || 0), 3.7, main, null, 4, 4);
  // illuminated red medical cross on facade + ER marquee
  F.box(B.lamp, B.lamp, du - 0.55, du + 0.55, -0.25, 0.05, 8.2, 12.6, red, red, 4, 4);
  F.box(B.lamp, B.lamp, du - 2.2, du + 2.2, -0.25, 0.05, 9.85, 10.95, red, red, 4, 4);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "MARLOWE GENERAL EMERGENCY"), du - 5.5, du + 5.5, -4.95, 4.35, 5.55, C("#ffffff"));
  clutter(kit, F, R, 2, W - 2, 2, D - 2, H);
  const solid = [
    [0, W, 0, D, H + 1.5],
    [du - 6.0, du - 5.65, -4.5, -4.15, 4.3],
    [du + 5.7, du + 6.05, -4.5, -4.15, 4.3]
  ];
  return { h: H + 1.5, solid, doors: [{ u: du, v: 0, kind: "hospital", name: "Marlowe General ER", u0: 0, u1: W, depth: D, face: "shop", ws: 0 }] };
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
  const B = kit.B, H = 5.4, wall = C("#7c7468");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.brick, B.roof, 0, W, 0, D, 0, H, wall, C("#585450"));
  F.wall(B.shop, 1, -0.02, W - 1, -0.02, 0, 3.5, wall, 16, 3.5);
  // steel security shutter grille accent over display bays
  for (const gu of [1.4, W - 4.2]) F.box(B.door, null, gu, gu + 2.8, -0.1, 0, 0.9, 2.7, C("#4a4e54"), null, 4, 4);
  const du = W / 2;
  F.slab(B.plain, B.plain, 0.5, W - 0.5, -1.6, 0, 3.5, 3.85, C("#2a2c30"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "KEYS GUN & TACKLE"), du - 4.4, du + 4.4, -1.65, 3.9, 5.1, C("#ffffff"));
  F.vblade(B.blades, B.plain, kit, "GUNS", 1.2, 0, 4.0, H + 2.4, 1.2, C("#ffffff"));
  parapet(kit, F, 0, W, 0, D, H, C("#4a4640"));
  return { h: H + 2.4, doors: [{ u: du, v: 0, kind: "gunshop", name: "Keys Gun & Tackle", u0: 0, u1: W, depth: D, face: "shop", ws: 1 }] };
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
