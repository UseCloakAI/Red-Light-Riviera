/* Building types for Marlowe Keys: weathered gritty Florida Gothic architecture,
   proper 3D detail (porch posts, fire escapes, 4-leg water towers, true vertical
   neon blades, hill foundation skirts, walkable Bellwether backyards), and 5
   authored landmark builders (Hospital, Precinct, Club Velvet, Gun Shop, Chop Shop). */
import * as THREE from "three";
import { suburbHouse } from "./ext_suburb.js?v=dev";
import * as XP from "./ext_port.js?v=dev";
import * as XT from "./ext_tideline.js?v=dev";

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
  const B = kit.B, fl = o.floors || 3 + ((R() * 4) | 0), H = fl * 3.5, sk = o.skirt || 0;
  // coherent per-building pastel scheme (same two world-RNG rolls the old palette picks used)
  const S = XT.decoScheme(R(), R()), wall = S.wall, acc = S.accent, trim = S.trim, roofC = C("#6e6a64");
  const rc = R() < 0.55 ? Math.min(5, W * 0.25) : 0;
  R(); if (!rc) R(); // old door / blade position rolls, kept so the city's RNG stream is unchanged
  F.skirt(B.concrete, 0, W, 0, D, sk);
  F.wall(B.shop, rc, 0, W, 0, 0, 3.5, wall, 16, 3.5);
  F.wall(B.deco, rc, 0, W, 0, 3.5, H, wall);
  F.wall(B.deco, W, 0, W, D, 0, H, wall); F.wall(B.deco, W, D, 0, D, 0, H, wall); F.wall(B.deco, 0, D, 0, rc, 0, H, wall);
  if (rc) { F.arc(B.deco, rc, rc, rc, Math.PI, Math.PI * 1.5, 0, H, wall, B.roof, roofC, 6); F.top(B.roof, 0, rc, rc, D, H, roofC); }
  F.top(B.roof, rc, W, 0, D, H, roofC);
  // central entrance tower: shallow accent bay rising through the roofline into a stepped crown
  const pm = (rc + W) / 2, bw = Math.min(4.6, Math.max(2.6, (W - rc) * 0.2)), bd = 0.45, b0 = pm - bw / 2, b1 = pm + bw / 2;
  const cw = Math.min(bw / 2 + 1.1, (W - rc) / 2 - 0.3), cv = -2.2;
  // eyebrow ledges over every window row, wrapping the rounded corner, split only by the tower
  for (let f = 1; f < fl; f++) {
    const y0 = f * 3.5 + 2.72, y1 = y0 + 0.16;
    XT.ledge(F, B.plain, rc, b0, 0.55, y0, y1, trim); XT.ledge(F, B.plain, b1, W, 0.55, y0, y1, trim);
    if (rc) XT.ringLedge(F, B.plain, rc, rc, rc, Math.PI, Math.PI * 1.5, 3, 0.55, y0, y1, trim);
  }
  // accent belt course over the storefronts, stopping either side of the canopy
  XT.ledge(F, B.plain, rc, pm - cw, 0.22, 3.5, 3.72, acc); XT.ledge(F, B.plain, pm + cw, W, 0.22, 3.5, 3.72, acc);
  // cantilevered entrance canopy (accent fascia, neon lip); the tower stands on it
  F.box(B.plain, null, pm - cw, pm + cw, cv, 0, 3.18, 3.5, acc, null, 4, 4, "flr"); F.top(B.plain, pm - cw, pm + cw, cv, 0, 3.5, trim);
  F.wall(B.lamp, pm - cw, cv - 0.02, pm + cw, cv - 0.02, 3.2, 3.27, S.neon);
  const tTop = H + 1.9, w2 = bw * 0.62, w3 = Math.max(0.5, bw * 0.22);
  F.box(B.plain, B.plain, b0, b1, -bd, 1.2, 3.5, tTop, trim, trim, 4, 4);
  // accent fins on the tower edges, running past the crown cornice
  for (const fu of [b0, b1 - 0.3]) F.box(B.plain, B.plain, fu, fu + 0.3, -bd - 0.2, 1.2, 3.5, tTop + 0.6, acc, acc, 4, 4, "flrb");
  F.box(B.plain, B.plain, pm - w2 / 2, pm + w2 / 2, -bd + 0.2, 1.0, tTop, tTop + 1.2, acc, trim, 4, 4);
  F.box(B.plain, B.plain, pm - w3 / 2, pm + w3 / 2, -bd + 0.35, 0.8, tTop + 1.2, tTop + 3.0, trim, acc, 4, 4);
  // low parapet ringing the roof: front with a coping lip, sides/back as thin double-sided walls
  F.box(B.plain, null, rc, W, 0, 0.3, H, H + 0.8, wall, null, 4, 4, rc ? "fbr" : "fblr"); F.top(B.plain, rc, W, -0.06, 0.3, H + 0.8, trim);
  F.wall(B.plain, W, 0.3, W, D, H, H + 0.8, wall); F.wall(B.plain, W, D, 0, D, H, H + 0.8, wall); F.wall(B.plain, 0, D, 0, rc || 0.3, H, H + 0.8, wall);
  if (rc) F.arc(B.plain, rc, rc, rc, Math.PI, Math.PI * 1.5, H, H + 0.8, wall, null, null, 6);
  const hotel = o.name || pick(R, SIGNS.hotel);
  // vertical neon blade on the tower face (1:6 atlas cell, so the letters keep their proportions)
  const hb = Math.min(H + 1.5 - 5.3, 8.4), out = Math.max(0.95, Math.min(1.4, hb / 6)), by1 = H + 1.5, by0 = by1 - hb;
  F.box(B.plain, B.plain, pm - 0.14, pm + 0.14, -bd - out - 0.05, -bd, by0, by1, S.dark, S.dark, 4, 4, "flr");
  F.vblade(B.blades, null, kit, hotel.includes("MARISOL") ? "MARISOL" : "HOTEL", pm, -bd, by0, by1, out, C("#ffffff"));
  // name lightbox standing on the canopy lip (4:1, like its atlas cell)
  const sw = Math.min(2 * cw - 0.5, 4.4);
  F.sign3D(B.signs, B.plain, kit, sign(kit, hotel), pm - sw / 2, pm + sw / 2, cv + 0.08, 3.6, 3.6 + sw / 4, C("#ffffff"));
  // rooftop plant set back >= 2m from every edge and clear of the crown (same RNG draws as the old clutter)
  const n = 1 + ((R() * 3) | 0), ru0 = rc + 2, ru1 = W - 2, rv0 = 2.6, rv1 = D - 2, placed = [];
  for (let i = 0; i < n; i++) {
    const a = R(), b = R(), cu = R(), cvv = R(), hh = R(), k = R();
    const w = i ? 1.2 + a * 0.8 : Math.min(3.2, 2 + a * 1.4), d = i ? 1.0 + b * 0.6 : Math.min(3.2, 2 + b * 1.4), h = i ? 0.8 + hh * 0.4 : 2.0 + hh * 0.6;
    if (ru1 - ru0 < w + 0.2 || rv1 - rv0 < d + 0.2) continue;
    const u = ru0 + cu * (ru1 - ru0 - w), v = rv0 + cvv * (rv1 - rv0 - d);
    if (placed.some(([pu, pv, pw, pd]) => u < pu + pw + 0.5 && u + w > pu - 0.5 && v < pv + pd + 0.5 && v + d > pv - 0.5)) continue;
    placed.push([u, v, w, d]);
    F.box(B.concrete, B.roof, u, u + w, v, v + d, H, H + h, i ? C("#a8a59e", k * 0.15) : wall.clone().multiplyScalar(0.86), C("#6a6660"), 4, 4);
  }
  const h = tTop + 3.0;
  return { h, solid: [[0, W, 0, D, h]], doors: [{ u: pm, v: 0, kind: "hotel", name: title(hotel), u0: rc, u1: W, depth: D, face: "shop", ws: rc }] };
}

export function motel(kit, F, W, D, R, o = {}) {
  // two-storey MiMo motor court: units on a 4m rhythm (texture starts exactly at uS so posts,
  // balusters and painted doors line up), cantilevered roof over the upper walkway, an end stair
  // that lands on the walkway, and a twin-pylon roadside sign
  const B = kit.B, sk = o.skirt || 0, v0 = D - 11, H = 7, FL = 3.5;
  const wall = C("#E4D9C2"), acc = C("#2E7C74"), trim = C("#F1EBDD"), coral = C("#D27A5E"), roofC = C("#6e6a64"), deck = C("#bdb5a8");
  const nU = Math.max(2, Math.floor((W - 2) / 4)), uS = (W - nU * 4) / 2, uE = uS + nU * 4;
  F.skirt(B.concrete, 0, W, v0, D, sk);
  F.wall(B.plain, 0, v0, uS, v0, 0, H, wall, 16, 16); F.wall(B.motel, uS, v0, uE, v0, 0, H, wall, 16, FL); F.wall(B.plain, uE, v0, W, v0, 0, H, wall, 16, 16);
  F.wall(B.plain, W, v0, W, D, 0, H, wall, 16, 16); F.wall(B.plain, W, D, 0, D, 0, H, wall, 16, 16); F.wall(B.plain, 0, D, 0, v0, 0, H, wall, 16, 16);
  // flat roof slab overhanging the walkway: teal fascia, cream soffit
  const wv = v0 - 2.0, rv = wv - 0.3;
  F.box(B.plain, null, -0.3, W + 0.3, rv, D + 0.3, H, H + 0.7, acc, null, 4, 4); F.top(B.roof, -0.3, W + 0.3, rv, D + 0.3, H + 0.7, roofC); F.under(B.plain, -0.3, W + 0.3, rv, v0, H, trim);
  // upper walkway slab (concrete deck, teal edge)
  F.box(B.plain, null, 0, W, wv, v0, FL - 0.22, FL, acc, null, 4, 4, "flr"); F.top(B.plain, 0, W, wv, v0, FL, deck);
  // painted unit doors in alternating accent colours (ground floor unit 0 is the office: real door goes there)
  for (let f = 0; f < 2; f++) for (let k = 0; k < nU; k++) {
    if (!f && !k) continue;
    F.wall(B.plain, uS + 4 * k + 0.5, v0 - 0.02, uS + 4 * k + 1.75, v0 - 0.02, f * FL + 0.02, f * FL + 2.6, k % 2 ? coral : acc, 4, 4);
  }
  // columns every second unit boundary, ground to roof soffit
  const solid = [[0, W, v0, D, H + 0.7]];
  const sU0 = W - 5.6, sU1 = W - 1.6, sv0 = wv - 1.3, sv1 = wv - 0.08; // stair footprint (in front of the walkway)
  for (let k = 0; k <= nU; k += 2) {
    const pu = Math.min(W - 0.25, Math.max(0.05, uS + 4 * k - 0.1));
    F.box(B.plain, null, pu, pu + 0.2, wv, wv + 0.2, -sk, H, trim, null, 4, 4); solid.push([pu, pu + 0.2, wv, wv + 0.2, H]);
  }
  // pipe railing: top + mid rails, balusters on every unit boundary (stops where the stair lands)
  const rEnd = sU1;
  for (const [y0, y1] of [[FL + 0.92, FL + 1.0], [FL + 0.46, FL + 0.52]]) { F.box(B.plain, null, 0, rEnd, wv, wv + 0.06, y0, y1, acc, null, 4, 4, "fb"); F.top(B.plain, 0, rEnd, wv, wv + 0.06, y1, acc); }
  for (let k = 1; k < nU; k++) { const bu = uS + 4 * k; if (bu < rEnd - 0.3 && k % 2) F.wall(B.plain, bu - 0.03, wv + 0.03, bu + 0.03, wv + 0.03, FL, FL + 0.92, acc, 4, 4); }
  F.wall(B.plain, 0.02, wv + 0.03, 0.08, wv + 0.03, FL, FL + 0.92, acc, 4, 4);
  // end stair: ground at sU0 up to a landing that joins the walkway; landing on its own column
  XT.stair(F, B.plain, B.plain, sU0, sU1, sv0, sv1, FL, 10, deck, wall, sk);
  F.box(B.plain, null, sU1, W, sv0, wv, FL - 0.22, FL, acc, null, 4, 4, "flr"); F.top(B.plain, sU1, W, sv0, wv, FL, deck);
  F.box(B.plain, null, W - 0.3, W - 0.1, sv0 + 0.05, sv0 + 0.25, -sk, FL - 0.22, trim, null, 4, 4);
  for (const [y0, y1] of [[FL + 0.92, FL + 1.0], [FL + 0.46, FL + 0.52]]) {
    F.box(B.plain, null, sU1, W, sv0, sv0 + 0.06, y0, y1, acc, null, 4, 4, "fb"); F.top(B.plain, sU1, W, sv0, sv0 + 0.06, y1, acc);
    F.box(B.plain, null, W - 0.06, W, sv0, wv, y0, y1, acc, null, 4, 4, "lr"); F.top(B.plain, W - 0.06, W, sv0, wv, y1, acc);
  }
  solid.push([sU0, W, sv0, sv1, FL + 0.95]);
  if (sk) F.skirt(B.concrete, sU0, sU1, sv0, sv1, sk);
  // rooftop condensers, set back from the fascia
  for (const au of [W * 0.3, W * 0.62]) F.box(B.concrete, B.roof, au, au + 1.6, v0 + 4, v0 + 5.2, H + 0.7, H + 1.6, C("#a8a59e"), C("#6a6660"), 4, 4);
  // lit courtyard pool in the front lot, with coping and a diving board
  const pu0 = W * 0.52, pu1 = Math.min(W - 3, pu0 + 10), pv0 = 5, pv1 = Math.max(pv0 + 5, v0 - 6);
  const pool = (pu1 - pu0 > 5 && pv1 - pv0 > 4) ? { u0: pu0, u1: pu1, v0: pv0, v1: pv1 } : null;
  if (pool) {
    F.skirt(B.concrete, pool.u0 - 0.5, pool.u1 + 0.5, pool.v0 - 0.5, pool.v1 + 0.5, sk);
    F.slab(B.concrete, B.concrete, pool.u0 - 0.5, pool.u1 + 0.5, pool.v0 - 0.5, pool.v1 + 0.5, 0, 0.18, C("#c4bcb0"));
    F.top(B.water, pool.u0, pool.u1, pool.v0, pool.v1, 0.19, C("#ffffff"), 4);
    const pm = (pool.v0 + pool.v1) / 2;
    F.box(B.plain, B.plain, pool.u1 + 0.05, pool.u1 + 0.45, pm - 0.25, pm + 0.25, 0.18, 0.5, trim, trim, 4, 4);
    F.box(B.plain, B.plain, pool.u1 - 1.4, pool.u1 + 0.45, pm - 0.22, pm + 0.22, 0.5, 0.58, C("#e8e2d4"), C("#e8e2d4"), 4, 4);
  }
  // twin-pylon roadside sign: name lightbox over the VACANCY box, teal cap with a neon lip
  const pv = 1.38, pl = [0.75, 4.75];
  for (const pu of pl) { F.box(B.plain, B.plain, pu, pu + 0.3, pv, pv + 0.3, -sk, 9.4, acc, acc, 4, 4); solid.push([pu, pu + 0.3, pv, pv + 0.3, 9.4]); }
  F.sign3D(B.signs, B.plain, kit, sign(kit, "SEAGRAPE MOTOR INN"), 0.55, 5.25, 1.1, 7.6, 8.78, C("#ffffff"));
  F.sign3D(B.signs, B.plain, kit, sign(kit, "MOTEL VACANCY"), 1.45, 4.05, 1.1, 6.0, 6.65, C("#ffffff"));
  F.box(B.plain, B.plain, 0.3, 5.5, 1.0, 1.9, 9.4, 9.75, coral, trim, 4, 4);
  F.wall(B.lamp, 0.3, 0.98, 5.5, 0.98, 9.42, 9.5, C("#48dce8"));
  return {
    h: H + 1, pool, solid,
    lot: { u0: 0, u1: pool ? pool.u0 - 1.2 : W, v0: 0.5, v1: v0 - 2, avoid: [[0.2, 5.6, 0.8, 2.0]] },
    doors: [{ u: uS + 1.125, v: v0, kind: "motel", name: "Seagrape Motor Inn", u0: uS, u1: uS + 8, depth: 11, face: "motel", ws: uS }]
  };
}

export function diner(kit, F, W, D, R, o = {}) {
  // streamline roadside diner: glazed front wrapping two rounded corners, stainless skirt,
  // red enamel fascia between chrome speed-lines, a flat entry hood and a rooftop neon on legs
  const B = kit.B, H = 4.3, sk = o.skirt || 0, r = Math.min(2.6, D / 3, W / 6), G = H - 0.9;
  const steel = C("#C4CACE"), red = C("#962B20"), chrome = C("#E2E8EC"), roofC = C("#6e6a64");
  F.skirt(B.concrete, 0, W, 0, D, sk);
  F.wall(B.shop, r, 0, W - r, 0, 0, G, steel, 16, 3.4);
  F.wall(B.metal, r, 0, W - r, 0, G, H, red, 8, 1);
  // rounded glazed corners (window bay of the shop strip) + red fascia, sharing the front's bands
  for (const [cu, a0] of [[r, Math.PI], [W - r, Math.PI * 1.5]]) {
    F.arc(B.shop, cu, r, r, a0, a0 + Math.PI / 2, 0, G, steel, null, null, 4, 16, 3.4);
    F.arc(B.metal, cu, r, r, a0, a0 + Math.PI / 2, G, H, red, B.roof, roofC, 4, 8, 1);
  }
  // stainless sides & back, fascia band carried round the sides
  F.wall(B.metal, 0, D, 0, r, 0, G, steel, 8, 4); F.wall(B.metal, 0, D, 0, r, G, H, red, 8, 1);
  F.wall(B.metal, W, r, W, D, 0, G, steel, 8, 4); F.wall(B.metal, W, r, W, D, G, H, red, 8, 1);
  F.wall(B.metal, W, D, 0, D, 0, H, steel, 8, 4);
  F.top(B.roof, r, W - r, 0, D, H, roofC); F.top(B.roof, 0, r, r, D, H, roofC); F.top(B.roof, W - r, W, r, D, H, roofC);
  // chrome speed-lines: window head + fascia cap, wrapping both rounded corners
  for (const [y0, y1, wrap] of [[G - 0.06, G + 0.05, 1], [H - 0.04, H + 0.08, 0]]) {
    XT.ledge(F, B.plain, wrap ? r : r - 0.4, wrap ? W - r : W - r + 0.4, 0.12, y0, y1, chrome);
    if (wrap) XT.ringLedge(F, B.plain, r, r, r, Math.PI, Math.PI * 1.5, 3, 0.12, y0, y1, chrome);
    if (wrap) XT.ringLedge(F, B.plain, W - r, r, r, Math.PI * 1.5, Math.PI * 2, 3, 0.12, y0, y1, chrome);
  }
  // fluted stainless kick plate below the glass (split around the door)
  const du = W / 2;
  F.wall(B.metal, r, -0.03, du - 1.0, -0.03, 0.02, 0.6, steel, 4, 2); F.wall(B.metal, du + 1.0, -0.03, W - r, -0.03, 0.02, 0.6, steel, 4, 2);
  // entry hood with a neon lip, clear above the door lamp
  F.box(B.plain, null, du - 1.4, du + 1.4, -1.0, 0, 2.95, 3.12, red, null, 4, 4, "flr"); F.top(B.plain, du - 1.4, du + 1.4, -1.0, 0, 3.12, chrome);
  F.wall(B.lamp, du - 1.4, -1.02, du + 1.4, -1.02, 2.96, 3.02, C("#48dce8"));
  // rooftop lightbox on two legs, set back from the fascia (4:1 like its atlas cell)
  const sw = Math.min(7.2, W - 2 * r - 1), sh = sw / 4, sy = H + 0.8;
  for (const su of [du - sw * 0.38, du + sw * 0.38 - 0.2]) F.box(B.plain, null, su, su + 0.2, 1.42, 1.62, H, sy, C("#303438"), null, 4, 4, "fblr");
  F.sign3D(B.signs, B.plain, kit, sign(kit, "NITE OWL DINER"), du - sw / 2, du + sw / 2, 1.12, sy, sy + sh, C("#ffffff"));
  return { h: sy + sh + 0.1, doors: [{ u: du, v: 0, kind: "diner", name: "Nite Owl Diner", u0: 0, u1: W, depth: D, face: "shop", ws: r }] };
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
// Corrugated dock warehouse: front-gable, barrel-vault or north-light sawtooth roof, dock-height
// roll-up doors with rubber bumpers, concrete dock stairs, gutters/downpipes, faded livery band,
// rust patch panels and an optional stucco dock office. Extra variety comes from a local hash RNG
// so the shared R() stream is consumed exactly as before (5 calls, 6 with the office annex).
export function warehouse(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 8 + R() * 5, wall = C(pick(R, PALETTES.metal), R() * 0.15);
  const roofPick = R(), annex = R() < 0.6, annexCol = annex ? C(pick(R, PALETTES.stucco)) : null;
  const r = XP.rng(F, H), sk = o.skirt || 0, dockY = 1.1, dockV = -2.2, aV = -3.4;
  const kind = roofPick < 0.5 ? (r() < 0.5 ? "gable" : "barrel") : "saw";
  const roofCol = C(pick(r, ["#7c8286", "#86807a", "#6e7478", "#857a70"]), r() * 0.12);
  const steel = C("#55595c"), conc = C("#948e82"), glass = C("#55585a");
  const ruv = (len, sl) => [[0, 0], [len / 8, 0], [len / 8, sl / 8], [0, sl / 8]];
  F.skirt(B.concrete, 0, W, 0, D, sk);
  F.box(B.metal, null, 0, W, 0, D, 0, H, wall, null, 8, 8);
  let top = H, sidePipes = true;
  if (kind === "gable") {
    // street-facing gable, ridge running back into the lot, 0.45 m side eaves with gutters
    const rise = W / 12, ov = 0.45, s = rise / (W / 2), yE = H - ov * s, m = W / 2, f0 = -0.3, f1 = D + 0.3, sl = Math.hypot(m + ov, rise + ov * s);
    XP.quad(B.metal, F, [-ov, f0, yE], [-ov, f1, yE], [m, f1, H + rise], [m, f0, H + rise], roofCol, [-s, 0, 1], ruv(f1 - f0, sl));
    XP.quad(B.metal, F, [W + ov, f1, yE], [W + ov, f0, yE], [m, f0, H + rise], [m, f1, H + rise], roofCol, [s, 0, 1], ruv(f1 - f0, sl));
    const tuv = [[0, H / 8], [W / 8, H / 8], [W / 16, (H + rise) / 8]];
    XP.tri3(B.metal, F, [0, 0, H], [W, 0, H], [m, 0, H + rise], wall, [0, -1, 0], tuv);
    XP.tri3(B.metal, F, [W, D, H], [0, D, H], [m, D, H + rise], wall, [0, 1, 0], tuv);
    for (const [u, f] of [[-ov - 0.02, -1], [W + ov + 0.02, 1]]) XP.quad(B.plain, F, [u, f0, yE - 0.3], [u, f1, yE - 0.3], [u, f1, yE + 0.02], [u, f0, yE + 0.02], steel, [f, 0, 0]);
    // skylight strips on both slopes
    const a = W * 0.17, b = W * 0.26, v0 = D * 0.18, v1 = D * 0.82, y = (u) => H + u * s + 0.05;
    XP.quad(B.glass, F, [a, v0, y(a)], [a, v1, y(a)], [b, v1, y(b)], [b, v0, y(b)], glass, [-s, 0, 1]);
    XP.quad(B.glass, F, [W - a, v1, y(a)], [W - a, v0, y(a)], [W - b, v0, y(b)], [W - b, v1, y(b)], glass, [s, 0, 1]);
    top = H + rise;
  } else if (kind === "barrel") {
    // low segmental barrel vault spanning the width, arched end walls facing the street
    const rise = W * 0.11, Rr = (W * W / 4 + rise * rise) / (2 * rise), yc = H + rise - Rr, half = Math.asin(W / 2 / Rr), N = 5, pts = [], th = [];
    for (let i = 0; i <= N; i++) { const t = -half + 2 * half * i / N; th.push(t); pts.push([W / 2 + Rr * Math.sin(t), yc + Rr * Math.cos(t)]); }
    const seg = Rr * 2 * half / N;
    for (let i = 0; i < N; i++) {
      const [ua, ya] = pts[i], [ub, yb] = pts[i + 1], tm = (th[i] + th[i + 1]) / 2, out = [Math.sin(tm), 0, Math.cos(tm)];
      XP.quad(B.metal, F, [ua, -0.25, ya], [ua, D + 0.25, ya], [ub, D + 0.25, yb], [ub, -0.25, yb], roofCol, out, ruv(D + 0.5, seg));
      XP.tri3(B.metal, F, [ua, 0, ya], [ub, 0, yb], [W / 2, 0, H], wall, [0, -1, 0], [[ua / 8, ya / 8], [ub / 8, yb / 8], [W / 16, H / 8]]);
      XP.tri3(B.metal, F, [ub, D, yb], [ua, D, ya], [W / 2, D, H], wall, [0, 1, 0], [[ub / 8, yb / 8], [ua / 8, ya / 8], [W / 16, H / 8]]);
      if (i === 2) { // crown roof-light, lifted off the sheeting
        const e = 0.06, A = [ua + out[0] * e, ya + out[2] * e], Bq = [ub + out[0] * e, yb + out[2] * e];
        XP.quad(B.glass, F, [A[0], D * 0.12, A[1]], [A[0], D * 0.88, A[1]], [Bq[0], D * 0.88, Bq[1]], [Bq[0], D * 0.12, Bq[1]], glass, out);
      }
    }
    for (const [u, f] of [[-0.06, -1], [W + 0.06, 1]]) XP.quad(B.plain, F, [u, -0.25, H - 0.3], [u, D + 0.25, H - 0.3], [u, D + 0.25, H + 0.03], [u, -0.25, H + 0.03], steel, [f, 0, 0]);
    top = H + rise;
  } else {
    // north-light sawtooth: teeth run back into the lot so the street sees the serrated profile
    const n = Math.max(3, Math.round(W / 10)), tw = W / n, rise = 2.3, sl = Math.hypot(tw, rise);
    for (let i = 0; i < n; i++) {
      const ua = i * tw, ub = ua + tw;
      XP.quad(B.metal, F, [ua, -0.25, H], [ua, D + 0.25, H], [ub, D + 0.25, H + rise], [ub, -0.25, H + rise], roofCol, [-rise, 0, tw], ruv(D + 0.5, sl));
      XP.quad(B.glass, F, [ub, 0, H], [ub, D, H], [ub, D, H + rise - 0.05], [ub, 0, H + rise - 0.05], glass, [1, 0, 0]);
      XP.tri3(B.metal, F, [ua, 0, H], [ub, 0, H], [ub, 0, H + rise], wall, [0, -1, 0], [[ua / 8, H / 8], [ub / 8, H / 8], [ub / 8, (H + rise) / 8]]);
      XP.tri3(B.metal, F, [ub, D, H], [ua, D, H], [ub, D, H + rise], wall, [0, 1, 0], [[ub / 8, H / 8], [ua / 8, H / 8], [ub / 8, (H + rise) / 8]]);
    }
    top = H + rise; sidePipes = false;
  }
  // downpipes: down the side walls from the eave gutters, or down the front corners (sawtooth valleys)
  const pipe = C("#66696b");
  if (sidePipes) for (const [u, f] of [[-0.12, -1], [W + 0.12, 1]]) XP.quad(B.plain, F, [u, 0.25, 0], [u, 0.5, 0], [u, 0.5, H - 0.1], [u, 0.25, H - 0.1], pipe, [f, 0, 0]);
  else {
    XP.panel(B.plain, F, 0.12, 0.36, -0.12, dockY, H, pipe);
    XP.panel(B.plain, F, W - 0.36, W - 0.12, -0.12, annex ? 3.5 : dockY, H, pipe);
  }
  // faded company livery band + pinstripe, and replacement / rust-through sheeting
  const livery = C(pick(r, ["#8E3A2C", "#2E4E6A", "#3A5A46", "#A88A44", "#D8D2C2"]), 0.12 + r() * 0.2);
  XP.panel(B.metal, F, 0.4, W - 0.4, -0.04, H - 2.0, H - 1.1, livery, -1, 8, 8);
  if (H - 2.6 - 5.4 > 0.8) {
    const pw = 2.5 + r() * 3.5, pu = 0.6 + r() * (W - pw - 1.2), py = 5.4 + r() * 0.6;
    XP.panel(B.metal, F, pu, pu + pw, -0.02, py, H - 2.6, C(pick(r, ["#8a6a54", "#9a9890", "#86705e"]), r() * 0.1), -1, 8, 8);
  }
  // loading dock: concrete platform at truck-bed height with a worn safety-yellow nosing
  const dockU1 = annex ? W - 7 : W;
  F.skirt(B.concrete, 0, dockU1, dockV, 0, sk);
  F.box(B.concrete, B.concrete, 0, dockU1, dockV, 0, 0, dockY, conc, conc, 4, 4, annex ? "fl" : "flr");
  XP.panel(B.plain, F, 0, dockU1, dockV - 0.01, dockY - 0.16, dockY, C("#b39a3e", 0.2 + r() * 0.15), -1);
  // roll-up doors at dock height: steel jamb surround, slatted door, black rubber dock bumpers
  const doorEnd = annex ? W - 7.3 : W - 0.5;
  for (let uc = 5.25, k = 0; uc + 2.25 <= doorEnd && k < 3; uc += 9, k++) {
    XP.panel(B.plain, F, uc - 2.0, uc + 2.0, -0.03, dockY, dockY + 3.85, C("#3c3f42"));
    XP.panel(B.door, F, uc - 1.75, uc + 1.75, -0.07, dockY, dockY + 3.6, C("#ffffff", r() * 0.2));
    for (const bu of [uc - 1.75, uc + 1.4]) XP.panel(B.plain, F, bu, bu + 0.35, dockV - 0.03, 0.3, 1.0, C("#1c1c1e"));
  }
  // dock stairs down to the yard at the left end
  XP.dockStairs(B.concrete, F, 0.4, 1.9, dockV, dockY, conc, C("#8a8478"));
  const solid = [[0, W, 0, D, top], [0, dockU1, dockV, 0, dockY]];
  if (annex) {
    // stucco dock office with coping and a steel man-door
    F.skirt(B.concrete, W - 7, W, aV, 0, sk);
    F.box(B.stucco, B.roof, W - 7, W, aV, 0, 0, 3.5, annexCol, C("#6e6a64"), 16, 14, "flr");
    XP.panel(B.plain, F, W - 7.04, W + 0.04, aV - 0.06, 3.3, 3.72, C("#c8c2b6"));
    XP.quad(B.plain, F, [W - 7.04, aV - 0.06, 3.72], [W + 0.04, aV - 0.06, 3.72], [W + 0.04, aV + 0.3, 3.72], [W - 7.04, aV + 0.3, 3.72], C("#c8c2b6"), [0, 0, 1]);
    XP.panel(B.door, F, W - 2.0, W - 1.0, aV - 0.03, 0.04, 2.2, C("#7a8a8c"));
    XP.panel(B.lamp, F, W - 1.7, W - 1.3, aV - 0.05, 2.45, 2.65, null);
    solid.push([W - 7, W, aV, 0, 3.5]);
  }
  const doors = [{ u: 5.25, v: -2.2, kind: "warehouse", name: "Warehouse", roller: true, u0: 0, u1: W, depth: D, face: "none", ws: 0, front: 0 }];
  return { h: top, solid, doors };
}

// Brick union hall: granite plinth, pilasters framing the sign frieze, overhanging cornice,
// tie-rod hung entrance canopy, wall sconces and a flagpole with the local's colours.
export function longshoreHall(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 10.5, m = W / 2, brick = C("#A86854"), dark = C("#8e5444"), stone = C("#c4bcae");
  F.skirt(B.concrete, 0, W, 0, D, o.skirt || 0);
  F.box(B.brick, B.roof, 0, W, 0, D, 0, H, brick, C("#6e6a64"));
  // granite base course (split around the door the world frames at u = m)
  XP.panel(B.concrete, F, 0, m - 1.5, -0.03, 0, 0.9, stone, -1);
  XP.panel(B.concrete, F, m + 1.5, W, -0.03, 0, 0.9, stone, -1);
  // stone door surround behind the entry frame
  XP.panel(B.plain, F, m - 1.5, m + 1.5, -0.02, 0, 3.0, stone, -1);
  // pilasters framing the central bay, running up under the cornice
  // (snapped to the brick facade's 4 m window-bay joints, same texture offset hash as Frame.box)
  const uo = Math.abs(Math.sin(F.o[0] * 12.9898 + F.o[2] * 78.233) * 43758.5453) % 1, off = (((-16 * uo) % 4) + 4) % 4;
  const snap = (u) => off + 4 * Math.round((u - off) / 4), pL = snap(m - 7.5), pR = snap(m + 7.5);
  // faces are UV-pinned to the solid brick between window columns so no window fragments show on them
  const pv = (w) => [[15 / 64, 0], [15 / 64 + w / 16, 0], [15 / 64 + w / 16, H / 14], [15 / 64, H / 14]];
  for (const pc of [pL, pR]) {
    const a = pc - 0.25, b = pc + 0.25, d = -0.36;
    XP.quad(B.brick, F, [a, d, 0], [b, d, 0], [b, d, H], [a, d, H], dark, [0, -1, 0], pv(0.5));
    XP.quad(B.brick, F, [a, 0, 0], [a, d, 0], [a, d, H], [a, 0, H], dark, [-1, 0, 0], pv(0.36));
    XP.quad(B.brick, F, [b, d, 0], [b, 0, 0], [b, 0, H], [b, d, H], dark, [1, 0, 0], pv(0.36));
  }
  // sign frieze between the pilasters
  F.sign3D(B.signs, B.plain, kit, sign(kit, "LONGSHORE HALL"), pL + 0.5, pR - 0.5, -0.3, H - 2.7, H - 0.5, C("#ffffff"));
  // cornice parapet (front overhangs the facade) + back parapet
  const cap = C("#d2cabc");
  F.box(B.plain, B.plain, -0.15, W + 0.15, -0.5, 0.3, H, H + 0.9, cap, cap, 8, 8, "flr");
  F.box(B.plain, B.plain, 0, W, D - 0.35, D, H, H + 0.85, C("#98604E"), C("#98604E"), 8, 8, "fb");
  // entrance canopy hung on tie-rods
  const cy = 3.2, cv = -2.4;
  F.box(B.plain, B.plain, m - 3, m + 3, cv, 0, cy, cy + 0.3, C("#D8D0C2"), C("#D8D0C2"), 4, 4, "flr");
  F.under(B.plain, m - 3, m + 3, cv, 0, cy, C("#bcb4a6"));
  for (const u of [m - 2.6, m + 2.6]) XP.strut(B.plain, F, [u, -0.02, cy + 2.8], [u, cv + 0.15, cy + 0.3], [0.04, 0, 0], C("#2a2c30"), [0, -1, 0]);
  // wall sconces flanking the doors
  for (const u of [m - 2.1, m + 2.1]) XP.panel(B.lamp, F, u - 0.15, u + 0.15, -0.08, 2.3, 2.75, null);
  // flagpole with the union flag
  F.box(B.plain, null, 1.0, 1.15, -1.0, -0.85, -(o.skirt || 0), 12, C("#cccccc"), null, 8, 8);
  XP.quad(B.plain, F, [1.15, -0.92, 10.6], [3.2, -0.92, 10.75], [3.2, -0.92, 11.75], [1.15, -0.92, 11.9], C("#9c2a22"), [0, -1, 0]);
  return { h: H + 0.9, doors: [{ u: m, v: 0, kind: "hall", name: "Longshore Hall", u0: 0, u1: W, depth: D, face: "stucco", ws: 0 }] };
}

// Ship-to-shore container crane: red portal legs on rail bogies, braced sill/portal beams,
// boom with seaward outreach and landside backreach, A-frame apex with fore/back stays,
// machinery house, trolley cab with hoist ropes and container spreader.
export function crane(kit, F, R) {
  const B = kit.B, red = C("#9A2E22"), white = C("#D4D0C8"), yel = C("#C88E24"), g = 16, H = 26, P = B.plain;
  for (const [u, v] of [[0, 0], [g, 0], [0, 12], [g, 12]]) {
    F.box(P, null, u, u + 0.9, v, v + 0.9, 1.4, H, red, null, 8, 8);
    // rail bogie (wheel truck) under each leg
    F.box(B.concrete, B.concrete, u - 0.35, u + 1.25, v - 0.45, v + 1.35, 0, 1.4, C("#3e4044"), C("#3e4044"), 4, 4);
  }
  // crane rails along the quay (u) under both leg lines
  for (const v of [0.45, 12.45]) XP.quad(P, F, [-6, v - 0.12, 0.04], [g + 7, v - 0.12, 0.04], [g + 7, v + 0.12, 0.04], [-6, v + 0.12, 0.04], C("#4a4c4e"), [0, 0, 1]);
  // sill beams (along v, joining sea & land legs) and portal ties (along u)
  for (const y of [8, 17]) {
    F.box(P, P, 0.2, 0.7, 0, 12.9, y, y + 0.6, red, red, 4, 4, "lr");
    F.box(P, P, g + 0.2, g + 0.7, 0, 12.9, y, y + 0.6, red, red, 4, 4, "lr");
  }
  F.box(P, P, 0, g + 0.9, 0.2, 0.7, 8, 8.6, white, white, 4, 4, "fb");
  F.box(P, P, 0, g + 0.9, 12.2, 12.7, 8, 8.6, white, white, 4, 4, "fb");
  // K-bracing in the side frames between the sill beams
  for (const u of [0.45, g + 0.45]) {
    XP.strut(P, F, [u, 0.9, 8.6], [u, 6.45, 17], [0, 0, 0.2], white, [1, 0, 0]);
    XP.strut(P, F, [u, 12, 8.6], [u, 6.45, 17], [0, 0, 0.2], white, [1, 0, 0]);
  }
  // portal head beam & boom (seaward outreach to v=-40, backreach to v=26), red boom tip
  F.box(P, P, -1, g + 2, -1, 13.5, H, H + 2.2, red, red, 8, 8);
  F.box(P, P, g / 2 - 1, g / 2 + 1.5, -40, 26, H + 2.2, H + 3.4, white, white, 8, 8);
  F.under(P, g / 2 - 1, g / 2 + 1.5, -40, -1, H + 2.2, C("#a8a49c"));
  F.box(P, P, g / 2 - 1.05, g / 2 + 1.55, -40.3, -36, H + 2.15, H + 3.5, red, red, 4, 4, "flr");
  // machinery house on the backreach
  F.box(P, P, g / 2 - 1.6, g / 2 + 2.1, 15, 22, H + 3.4, H + 6.2, white, C("#8a8680"), 8, 8);
  // A-frame apex & stays to boom tip and backreach
  const ap = [g / 2 + 0.25, 4.5, H + 13];
  for (const du of [-0.9, 1.4]) {
    const u = g / 2 + du, au = ap[0] + du * 0.3;
    XP.strut(P, F, [u, 1.5, H + 3.4], [au, ap[1], ap[2]], [0, 0.25, 0], red, [1, 0, 0]);
    XP.strut(P, F, [u, 8.5, H + 3.4], [au, ap[1], ap[2]], [0, 0.25, 0], red, [1, 0, 0]);
    XP.strut(P, F, [au, ap[1], ap[2]], [u, -36, H + 3.4], [0, 0, 0.07], C("#2e3034"), [1, 0, 0]);
    XP.strut(P, F, [au, ap[1], ap[2]], [u, 24, H + 3.4], [0, 0, 0.07], C("#2e3034"), [1, 0, 0]);
  }
  // trolley cab under the boom, hoist ropes and spreader
  F.box(P, P, g / 2 - 1.5, g / 2 + 2, -8, -4, H - 3.5, H, yel, yel, 8, 8);
  F.under(P, g / 2 - 1.5, g / 2 + 2, -8, -4, H - 3.5, C("#8a6a2a"));
  for (const v of [-7.4, -4.6]) XP.strut(P, F, [g / 2 + 0.25, v, H - 3.5], [g / 2 + 0.25, v, 13.4], [0.05, 0, 0], C("#26282c"), [1, 0, 0]);
  F.box(P, P, g / 2 - 1.1, g / 2 + 1.6, -9.2, -2.8, 12.8, 13.4, yel, yel, 4, 4);
  return { h: H + 6.2 };
}

// Cylindrical tank. Port fuel tanks (tall) get a shallow cone roof, caged ladder and rust streaks;
// short bowls (Palm Square fountain tiers) become open stone basins with a coping rim so the
// water surface inside shows; mid-height drums are solid stone pedestals.
export function tank(kit, F, r, H, col) {
  const B = kit.B, segs = 12;
  const ring = (t) => [Math.cos(t), Math.sin(t)];
  if (H < 2.5) {
    F.arc(B.concrete, r, r, r, 0, Math.PI * 2, 0, H, col, null, null, segs, 8, 8);
    const ri = Math.max(0.1, r - 0.3);
    for (let i = 0; i < segs; i++) {
      const [c0, s0] = ring(i / segs * Math.PI * 2), [c1, s1] = ring((i + 1) / segs * Math.PI * 2);
      XP.quad(B.concrete, F, [r + c0 * ri, r + s0 * ri, H], [r + c0 * r, r + s0 * r, H], [r + c1 * r, r + s1 * r, H], [r + c1 * ri, r + s1 * ri, H], col, [0, 0, 1]);
    }
    return { h: H };
  }
  if (H < 8) { F.arc(B.concrete, r, r, r, 0, Math.PI * 2, 0, H, col, B.concrete, col, segs, 8, 8); return { h: H }; }
  F.arc(B.metal, r, r, r, 0, Math.PI * 2, 0, H, col, null, null, segs, 8, 8);
  // shallow cone roof with a small eave
  const ah = r * 0.18, roofC = C("#8a8a86"), re = r + 0.15;
  for (let i = 0; i < segs; i++) {
    const [c0, s0] = ring(i / segs * Math.PI * 2), [c1, s1] = ring((i + 1) / segs * Math.PI * 2);
    XP.tri3(B.metal, F, [r + c0 * re, r + s0 * re, H - 0.05], [r + c1 * re, r + s1 * re, H - 0.05], [r, r, H + ah], roofC, [0, 0, 1], [[0, 0], [r * 0.8, 0], [r * 0.4, r * 0.5]]);
  }
  // caged ladder on the v = 0 side
  XP.quad(B.plain, F, [r - 0.35, -0.12, 0.3], [r + 0.35, -0.12, 0.3], [r + 0.35, -0.12, H + 1.0], [r - 0.35, -0.12, H + 1.0], C("#3a3c40"), [0, -1, 0]);
  XP.quad(B.plain, F, [r - 0.4, -0.8, 2.4], [r + 0.4, -0.8, 2.4], [r + 0.4, -0.8, H + 1.0], [r - 0.4, -0.8, H + 1.0], C("#2e3034"), [0, -1, 0]);
  // rust / weep streaks below the roof seam
  for (const t of [0.6, 2.2, 3.9]) {
    const [ca, sa] = ring(t), rr = r + 0.03, w = 0.5;
    XP.quad(B.plain, F, [r + ca * rr - sa * w, r + sa * rr + ca * w, H * 0.45], [r + ca * rr + sa * w, r + sa * rr - ca * w, H * 0.45], [r + ca * rr + sa * w, r + sa * rr - ca * w, H - 0.2], [r + ca * rr - sa * w, r + sa * rr + ca * w, H - 0.2], C("#8a6448"), [ca, sa, 0]);
  }
  return { h: H + ah };
}

/* ---------- Bellwether Houses (walkable backyards, porch posts, hill skirts) ---------- */
export function house(kit, F, W, D, R, o = {}) {
  // Spend exactly the R() draws the old builder did (keeps the rest of the city layout stable);
  // all styling comes from a local stream seeded by them (see ext_suburb.js).
  const q = [];
  for (let i = 0; i < 9; i++) q.push(R());
  if (D - 1.2 - Math.min(D - 6, 8 + q[4] * 3) > 8) q.push(R());
  return suburbHouse(kit, F, W, D, q, o, PALETTES);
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
  // Club Velvet: dark deco box with a stepped crown, neon-lined portal pilasters framing a
  // marquee canopy (glowing soffit), side blade, and a velvet-rope queue beside the door
  const B = kit.B, H = 8.4, sk = o.skirt || 0, wall = C("#262030"), plum = C("#3a2440"), brass = C("#c4a038");
  const pink = C("#ff38a4"), cyan = C("#30e0ff");
  F.skirt(B.concrete, 0, W, 0, D, sk);
  F.box(B.club_neon, B.roof, 0, W, 0, D, 0, H, C("#ffffff"), C("#3a3840"));
  const du = W / 2, cw = Math.min(8, W - 4) / 2, ch = H + 1.6;
  // stepped parapet crown over the entrance bay with a cyan neon coping line
  F.box(B.plain, B.plain, du - cw, du + cw, 0, 1.0, H, ch, wall, plum, 4, 4);
  F.box(B.plain, B.plain, du - cw * 0.5, du + cw * 0.5, 0.1, 0.9, ch, ch + 0.9, plum, plum, 4, 4);
  F.wall(B.lamp, du - cw, -0.02, du + cw, -0.02, ch - 0.16, ch - 0.06, cyan);
  // portal pilasters (rise into the crown) with vertical pink neon tubes
  const pw = 0.38, pi = 2.0;
  for (const [a, b] of [[du - pi - pw, du - pi], [du + pi, du + pi + pw]]) {
    F.box(B.plain, null, a, b, -0.35, 0, 0, ch, plum, null, 4, 4, "flr");
    F.wall(B.lamp, a + 0.14, -0.37, b - 0.14, -0.37, 0.4, ch - 0.3, pink);
  }
  // marquee canopy spanning between the pilasters, glowing soffit, lightbox on its lip
  F.box(B.plain, null, du - pi, du + pi, -2.4, 0, 3.2, 3.6, wall, null, 4, 4, "flr"); F.top(B.plain, du - pi, du + pi, -2.4, 0, 3.6, wall);
  F.under(B.lamp, du - pi, du + pi, -2.4, -0.35, 3.19, C("#ff9ad0"));
  F.wall(B.lamp, du - pi, -2.42, du + pi, -2.42, 3.24, 3.32, pink);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "CLUB VELVET"), du - 1.8, du + 1.8, -2.32, 3.7, 4.6, C("#ffffff"));
  // vertical blade clear of the portal (1:6 cell)
  const bu = Math.max(1.0, du - pi - pw - 3.4);
  F.vblade(B.blades, B.plain, kit, "VELVET", bu, 0, 3.6, H + 2.4, 1.3, C("#ffffff"));
  // velvet-rope queue line along the facade beside the door
  const stans = [du - pi - pw - 2.6, du - pi - pw - 0.6];
  for (const su of stans) F.box(B.plain, B.plain, su, su + 0.12, -1.66, -1.54, -sk, 1.0, brass, brass, 4, 4);
  F.box(B.plain, null, stans[0] + 0.12, stans[1], -1.63, -1.57, 0.72, 0.8, C("#8a1030"), null, 4, 4, "fb"); F.top(B.plain, stans[0] + 0.12, stans[1], -1.63, -1.57, 0.8, C("#8a1030"));
  const solid = [[0, W, 0, D, H + 2.5], ...stans.map((su) => [su, su + 0.12, -1.66, -1.54, 1.05])];
  return { h: H + 2.5, solid, doors: [{ u: du, v: 0, kind: "club", name: "Club Velvet", u0: 0, u1: W, depth: D, face: "none", ws: 0 }] };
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

// Salt Line Chop Shop: grimy block-and-tin garage. One bay half-raised on a dark interior,
// the other shuttered, steel man-door with a caged bulb, boarded windows, rust-bled fascia
// and an oil-stained apron.
export function chopshop(kit, F, W, D, R, o = {}) {
  const B = kit.B, H = 6.2, wall = C("#7e807a"), sk = o.skirt || 0;
  F.skirt(B.concrete, 0, W, 0, D, sk);
  F.box(B.metal, B.roof, 0, W, 0, D, 0, H, wall, C("#56585c"), 8, 6);
  // cinder-block knee wall along the front
  XP.panel(B.concrete, F, 0, W, -0.03, 0, 1.2, C("#8a867c"), -1);
  // rust-bled fascia band under the roof edge
  XP.panel(B.metal, F, 0, W, -0.04, H - 0.7, H, C("#7a4e36"), -1, 8, 8);
  // bay 1 half-raised over a dark interior (the drive-in), bay 2 shut
  XP.panel(B.plain, F, 1.5, 6.2, -0.06, 0, 4.1, C("#141416"));
  XP.panel(B.door, F, 1.5, 6.2, -0.09, 1.9, 4.1, C("#ffffff", 0.1));
  if (W > 13) XP.panel(B.door, F, W - 6.2, W - 1.5, -0.06, 0, 4.1, C("#c4cab0", 0.15));
  // steel man-door between the bays + caged bulb
  const du = W / 2;
  XP.panel(B.door, F, du - 0.5, du + 0.5, -0.06, 0, 2.2, C("#6c7270"));
  XP.panel(B.lamp, F, du - 0.14, du + 0.14, -0.1, 2.45, 2.7, null);
  F.sign3D(B.signs, B.plain, kit, sign(kit, "SALT LINE CHOP SHOP"), du - 4.6, du + 4.6, -0.24, 4.3, 5.4, C("#ffffff"));
  // boarded-up window on the side wall
  XP.quad(B.wood, F, [-0.04, 4, 2.2], [-0.04, 6.6, 2.2], [-0.04, 6.6, 3.5], [-0.04, 4, 3.5], C("#b8a488"), [-1, 0, 0]);
  // oil-stained concrete apron in front of the bays (only on flat lots)
  if (sk <= 0.05) {
    XP.quad(B.concrete, F, [0.6, -1.9, 0.03], [W - 0.6, -1.9, 0.03], [W - 0.6, 0, 0.03], [0.6, 0, 0.03], C("#8c877c"), [0, 0, 1]);
    XP.quad(B.plain, F, [2.4, -1.5, 0.045], [4.9, -1.5, 0.045], [4.9, -0.2, 0.045], [2.4, -0.2, 0.045], C("#2a2826"), [0, 0, 1]);
  }
  return { h: H + 0.5, doors: [{ u: 3.85, v: 0, kind: "garage", name: "Salt Line Chop Shop", roller: true, u0: 0, u1: W, depth: D, face: "none", ws: 0 }] };
}
