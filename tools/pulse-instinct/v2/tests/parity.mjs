/* LGE: Pulse Instinct 2: the game's runtime (lowtide/lge/pulse/instinct2.js) must build the same observation and get
   the same int8 network output as the trainer.
     python3 tests/parity_ref.py OUT male chromebook /tmp/parity.json
     node --import ../three-loader.mjs tests/parity.mjs OUT/game/instinct2-male-chromebook.json OUT/game/instinct-motion.json /tmp/parity.json */
import fs from "node:fs";
import * as THREE from "three";
import { Model2, Motion, Instinct2 } from "../../../../lowtide/lge/pulse/instinct2.js?v=dev";

const [mp, bp, rp] = process.argv.slice(2);
const model = new Model2(JSON.parse(fs.readFileSync(mp, "utf8"))), motion = new Motion(JSON.parse(fs.readFileSync(bp, "utf8")));
const recs = JSON.parse(fs.readFileSync(rp, "utf8"));
const world = { heightAt: () => 0 };
function rag(P) {
  return { p: P.map((q) => new THREE.Vector3(...q)), o: P.map((q) => new THREE.Vector3(...q)), pen: new Float32Array(19),
    rad: new Float32Array(19).fill(0.06), im: new Float32Array(19).fill(0.5), gone: new Uint8Array(19), w: world, stand: null };
}
let worstObs = 0, worstAct = 0, at = -1;
const out = new Float32Array(16);
for (const r of recs) {
  const g = rag(r.P), b = new Instinct2(model, motion, g, { clip: { name: r.clip, phase: r.phase, speed: r.speed, yaw: r.yaw } });
  r.O.forEach((q, i) => g.o[i].set(...q)); r.pen.forEach((v, i) => { g.pen[i] = v; }); r.rad.forEach((v, i) => { g.rad[i] = v; });
  b.lens.set(r.lens); b.hgt = r.hgt; b.hip0 = r.hip0; b.rate = r.rate; b.speed = r.speed; b.yawr = r.yawr; b.rec = r.rec;
  b.str.set(r.str); b.pain = r.pain; b.blood = r.blood; b.clean.set(r.prev);
  const o = b.observe();
  for (let k = 0; k < o.length; k++) { const d = Math.abs(o[k] - r.obs[k]); if (d > worstObs) { worstObs = d; at = k; } }
  model.run(o, out);
  for (let k = 0; k < 16; k++) worstAct = Math.max(worstAct, Math.abs(out[k] - r.act[k]));
}
console.log(`${recs.length} states: max |obs js - py| ${worstObs.toExponential(2)} (at ${at}), max |action js - py| ${worstAct.toExponential(2)}`);
const t0 = performance.now(), o = new Float32Array(281).fill(0.1); for (let i = 0; i < 5000; i++) model.run(o, out);
console.log(`${model.tier}: ${model.macs} multiply-adds, ${((performance.now() - t0) * 1000 / 5000).toFixed(1)} us per decision`);
if (worstObs > 1e-3 || worstAct > 2e-3) { console.log("MISMATCH"); process.exit(1); }
console.log("ok");
