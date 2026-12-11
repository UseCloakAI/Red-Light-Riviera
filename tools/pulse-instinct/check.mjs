/* LGE: Pulse Instinct — run the exported model on the game's real rig.js Ragdoll (flat ground, no bones)
   and compare with the Python sim (ref_run.py), then time it.
     node --import ./three-loader.mjs check.mjs model.json [ref.json] */
import fs from "node:fs";
import * as THREE from "three";
import { Ragdoll, RAG_PTS } from "../../lowtide/game/rig.js?v=dev";
import { Model, Instinct } from "../../lowtide/lge/pulse/instinct.js?v=dev";

const world = { heightAt: () => 0, grid: { resolve() {} } };
export function makeRag(P0) {
  const r = Object.create(Ragdoll.prototype);
  r.iter = Number(process.env.ITER || 8); r.ctl = null;
  r.w = world; r.t = 0; r.sleep = 0; r.acc = 0; r.writhing = false; r.beh = null; r.gY = 0;
  r.p = P0.map((q) => new THREE.Vector3(...q)); r.o = r.p.map((p) => p.clone());
  const MASS = { hips: 9.0, spine: 6.5, chest: 7.5, neck: 3.0, top: 4.5, shL: 2.2, shR: 2.2, elL: 1.4, elR: 1.4, haL: 0.65, haR: 0.65, thL: 5.0, thR: 5.0, knL: 3.0, knR: 3.0, anL: 1.2, anR: 1.2, toL: 0.4, toR: 0.4 };
  const RAD = { hips: 0.13, spine: 0.125, chest: 0.13, neck: 0.10, top: 0.11, shL: 0.085, shR: 0.085, knL: 0.07, knR: 0.07 };
  r.im = RAG_PTS.map((n) => 1 / MASS[n]); r.rad = RAG_PTS.map((n) => RAD[n] || 0.06); r.pen = new Float32Array(19);
  // same tables as the constructor builds (copied there: STICKS / MINS)
  const I = Object.fromEntries(RAG_PTS.map((n, i) => [n, i]));
  const STICKS = [["hips","spine"],["spine","chest"],["chest","neck"],["neck","top"],["chest","shL"],["chest","shR"],["neck","shL"],["neck","shR"],["shL","shR"],["spine","shL"],["spine","shR"],["hips","thL"],["hips","thR"],["thL","thR"],["spine","thL"],["spine","thR"],["shL","elL"],["elL","haL"],["shR","elR"],["elR","haR"],["thL","knL"],["knL","anL"],["anL","toL"],["knL","toL"],["thR","knR"],["knR","anR"],["anR","toR"],["knR","toR"]];
  const MINS = [["hips","chest",0.84],["spine","neck",0.84],["hips","neck",0.76],["chest","top",0.82],["shL","top",0.78],["shR","top",0.78],["thL","shL",0.74],["thR","shR",0.74],["thL","anL",0.48],["thR","anR",0.48],["shL","haL",0.36],["shR","haR",0.36],["knL","knR",0.14],["anL","anR",0.12],["elL","spine",0.18],["elR","spine",0.18]];
  r.sticks = STICKS.map(([a, b]) => [I[a], I[b], Math.max(0.04, r.p[I[a]].distanceTo(r.p[I[b]]))]);
  r.mins = MINS.map(([a, b, k]) => [I[a], I[b], Math.max(0.04, r.p[I[a]].distanceTo(r.p[I[b]]) * k)]);
  r.thigh = Math.max(0.2, r.p[I.thL].distanceTo(r.p[I.knL])); r.armLen = Math.max(0.18, r.p[I.shL].distanceTo(r.p[I.elL]));
  r.gone = new Uint8Array(19); r.pin = []; r.cutBones = []; r.broken = {};
  r.fwd = new THREE.Vector3(0, 0, 1); r.stand = { hips: r.p[0].y, torso: r.p[0].distanceTo(r.p[3]), home: r.p[0].clone() };
  return r;
}

const doc = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), model = new Model(doc);
if (process.argv[3]) {
  const ref = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  const rag = makeRag(ref.P0); const b = new Instinct(model, rag);
  // sim.py lifts the pose onto its foot radii before building: the JS side gets the same pose, radii set by attach
  const ys = [];
  for (let k = 0; k < ref.hips.length; k++) { for (let s = 0; s < 3; s++) rag.step(1 / 90); ys.push(rag.p[0].y); }
  let maxd = 0; for (let k = 0; k < ys.length; k++) maxd = Math.max(maxd, Math.abs(ys[k] - ref.hips[k][1]));
  console.log("js hips y:", ys.filter((_, i) => i % 10 === 0).map((y) => y.toFixed(3)).join(", "));
  console.log("max |hips y| difference vs python over", ys.length, "decisions:", maxd.toFixed(4), "m; brain", rag.brain ? "still up" : "let go");
}
// cost: decisions per second on this machine
{
  const o = new Float32Array(148).map(() => Math.random()), a = new Float32Array(16);
  for (let i = 0; i < 2000; i++) model.run(o, a);
  const n = 20000, t0 = performance.now(); for (let i = 0; i < n; i++) model.run(o, a);
  const us = (performance.now() - t0) * 1000 / n;
  console.log(`${doc.model}: ${model.macs} MACs, ${us.toFixed(1)} us per decision (network only)`);
}
// cost: one character for one second of game time (90 physics substeps), with and without the brain
if (process.argv[3]) {
  const ref = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  const time = (brain) => { let best = 1e9; for (let rep = 0; rep < 5; rep++) { const rag = makeRag(ref.P0); if (brain) new Instinct(model, rag);
      const t0 = performance.now(); for (let s = 0; s < 90; s++) rag.step(1 / 90); best = Math.min(best, performance.now() - t0); } return best; };
  time(true); time(false);
  const a = time(false), b = time(true);
  console.log(`per character per second of game: ragdoll ${a.toFixed(2)} ms, ragdoll + ${doc.model} ${b.toFixed(2)} ms (+${(b - a).toFixed(2)} ms)`);
}
