/* The Vanes' house in Bellwether, the suburbs: the player's home. One of a kind, placed on purpose
   (world.js) rather than whichever building happened to be nearest the spawn.
   A two-storey Florida stucco house on a proper lot: tile hip roof with real eaves and a chimney through the
   roof plane, a deep covered porch on four posts with steps down to a front walk, an attached garage with a
   driveway apron to the kerb, hedges along the front with gaps for the walk and the drive, side windows,
   and a pool in the back yard. Frame: u along the street, v into the lot (the kerb side is v < 0). */
import * as THREE from "three";

const C = (h) => new THREE.Color(h);

export function playerHouse(kit, F, W, D, R, o = {}) {
  const B = kit.B, sk = o.skirt || 0;
  const wall = C("#E4D6BE"), trim = C("#F2ECE0"), teal = C("#2F7F86"), roofC = C("#ffffff"), conc = C("#C9C2B6"), hedge = C("#3E6B34");
  // the house: 12 m along the street, 9.5 m deep, two floors
  const u0 = 2.5, u1 = 14.5, v0 = 4.2, v1 = 13.7, H = 6.2;
  F.skirt(B.concrete, u0, u1, v0, v1, sk);
  F.box(B.stucco, null, u0, u1, v0, v1, 0, H, wall, null, 14, 12);
  // a band between the floors and a plinth: the stucco reads as built, not a box
  F.box(B.plain, null, u0 - 0.06, u1 + 0.06, v0 - 0.06, v1 + 0.06, 2.95, 3.15, trim, null, 4, 4);
  F.box(B.plain, null, u0 - 0.05, u1 + 0.05, v0 - 0.05, v1 + 0.05, 0, 0.35, C("#B9AE9C"), null, 4, 4);
  // the roof: hip, tile, eaves 0.6 m past the walls, a fascia under the eave edge so it meets the walls cleanly
  F.slab(B.plain, B.plain, u0 - 0.6, u1 + 0.6, v0 - 0.6, v1 + 0.6, H - 0.05, H + 0.12, trim);
  F.hip(B.tile, u0 - 0.6, u1 + 0.6, v0 - 0.6, v1 + 0.6, H + 0.12, 2.6, roofC);
  // chimney: rises from inside the footprint, through the roof plane, capped
  F.box(B.brick || B.stucco, B.plain, u0 + 1.2, u0 + 2.1, v1 - 2.6, v1 - 1.7, H, H + 3.4, C("#9A6A52"), C("#5a4a40"), 4, 4);
  F.box(B.plain, B.plain, u0 + 1.1, u0 + 2.2, v1 - 2.7, v1 - 1.6, H + 3.4, H + 3.55, C("#6a5e54"), C("#5a4a40"), 4, 4);

  // the porch: deck slab, four posts on the deck, a roof under the house's eave, three steps down to the walk
  const pu0 = u0 + 0.6, pu1 = u0 + 7.4, pv0 = v0 - 2.4, door = u0 + 4.0;
  F.skirt(B.concrete, pu0, pu1, pv0, v0, sk);
  F.slab(B.wood, B.wood, pu0, pu1, pv0, v0, 0, 0.32, C("#8a6e52"));
  for (let k = 0; k < 3; k++) {   // steps, centred on the door, each 0.1 lower and 0.3 further out
    const y = 0.32 - (k + 1) * 0.1;
    F.slab(B.concrete, B.concrete, door - 0.9, door + 0.9, pv0 - 0.3 * (k + 1), pv0 - 0.3 * k, 0, Math.max(0.04, y), conc);
  }
  const posts = [pu0 + 0.1, pu0 + 2.3, pu1 - 2.4, pu1 - 0.3];
  for (const pu of posts) F.box(B.plain, null, pu, pu + 0.2, pv0 + 0.08, pv0 + 0.28, 0.32, 2.95, trim, null, 4, 4);
  F.slab(B.plain, B.plain, pu0 - 0.15, pu1 + 0.15, pv0 - 0.15, v0, 2.95, 3.15, trim);
  F.awning(B.tile, pu0 - 0.25, pu1 + 0.25, v0, 3.75, 2.6, 0.6, roofC);   // the porch roof, sloping off the house wall
  // porch rail either side of the steps
  for (const [a, b] of [[pu0 + 0.3, door - 1.0], [door + 1.0, pu1 - 0.2]]) {
    F.box(B.plain, null, a, b, pv0 + 0.12, pv0 + 0.2, 1.1, 1.18, trim, null, 4, 4);
    for (let u = a; u <= b; u += 0.32) F.box(B.plain, null, u, u + 0.05, pv0 + 0.13, pv0 + 0.19, 0.32, 1.1, trim, null, 4, 4);
  }

  // the garage, attached on the right: one floor, its own hip roof, a sectional door facing the drive
  const g0 = u1 + 0.05, g1 = u1 + 5.6, gv0 = v0 + 0.8, gv1 = v1 - 0.6, GH = 3.1;
  F.skirt(B.concrete, g0, g1, gv0, gv1, sk);
  F.box(B.stucco, null, g0, g1, gv0, gv1, 0, GH, wall, null, 16, 14, "brl");
  F.wall(B.door, g0 + 0.5, gv0, g1 - 0.5, gv0, 0, 2.5, C("#F2EEE6"), 4.6, 2.5);
  F.wall(B.stucco, g0, gv0, g0 + 0.5, gv0, 0, GH, wall, 16, 14); F.wall(B.stucco, g1 - 0.5, gv0, g1, gv0, 0, GH, wall, 16, 14);
  F.wall(B.stucco, g0 + 0.5, gv0, g1 - 0.5, gv0, 2.5, GH, wall, 16, 14);
  F.slab(B.plain, B.plain, g0 - 0.4, g1 + 0.45, gv0 - 0.45, gv1 + 0.45, GH - 0.05, GH + 0.1, trim);
  F.hip(B.tile, g0 - 0.4, g1 + 0.45, gv0 - 0.45, gv1 + 0.45, GH + 0.1, 1.3, roofC);
  // a coach light either side of the garage door
  for (const u of [g0 + 0.25, g1 - 0.25]) F.box(B.lamp, B.lamp, u - 0.1, u + 0.1, gv0 - 0.18, gv0 - 0.02, 2.1, 2.42, null, null, 4, 4);

  // the drive: apron from the kerb to the garage door; the front walk from the kerb to the steps
  F.slab(B.concrete, B.concrete, g0 + 0.2, g1 - 0.2, -0.3, gv0, 0, 0.05, conc);
  F.slab(B.concrete, B.concrete, door - 0.65, door + 0.65, -0.3, pv0 - 0.9, 0, 0.05, conc);
  // hedges along the front, open for the walk and the drive; a low hedge down each side of the lot
  const hed = (a, b, va, vb) => { if (b - a < 0.4 || vb - va < 0.2) return; F.box(B.plain, B.plain, a, b, va, vb, 0, 0.85, hedge, C("#4A7A3E"), 4, 4); solid.push([a, b, va, vb, 0.85]); };
  const solid = [[u0, u1, v0, v1, H], [g0, g1, gv0, gv1, GH]];
  hed(0.3, door - 1.2, 0.1, 0.8); hed(door + 1.2, g0 - 0.2, 0.1, 0.8);
  hed(0.1, 0.8, 1.2, D - 1); hed(W - 0.8, W - 0.1, gv1 + 1, D - 1);
  for (const pu of posts) solid.push([pu, pu + 0.2, pv0 + 0.08, pv0 + 0.28, 3]);
  // shrubs under the front windows, either side of the porch
  for (const u of [pu1 + 0.6, pu1 + 2.6]) if (u + 1.4 < u1) F.box(B.plain, B.plain, u, u + 1.4, v0 - 0.9, v0 - 0.15, 0, 0.7, hedge, C("#4A7A3E"), 4, 4);

  // the back yard: a pool with a deck
  const pool = { u0: u0 + 1.5, u1: u0 + 8.5, v0: v1 + 3.2, v1: Math.min(D - 1.5, v1 + 7.6) };
  if (pool.v1 - pool.v0 > 2.5) {
    F.skirt(B.concrete, pool.u0 - 0.6, pool.u1 + 0.6, pool.v0 - 0.6, pool.v1 + 0.6, sk);
    F.slab(B.concrete, B.concrete, pool.u0 - 0.6, pool.u1 + 0.6, pool.v0 - 0.6, pool.v1 + 0.6, 0, 0.12, C("#D2CBBE"));
    F.top(B.water, pool.u0, pool.u1, pool.v0, pool.v1, 0.13, C("#ffffff"), 4);
  }
  return {
    h: H + 2.6, pool: pool.v1 - pool.v0 > 2.5 ? pool : null, yard: true, solid,
    doors: [{ u: door, v: v0, kind: "house", name: "Home", u0, u1, depth: v1 - v0, face: "stucco", ws: u0, home: true }],
    porch: { u: door, v: 0.6, face: true }   // where you start: on the front walk by the hedge gap, facing the house
  };
}
