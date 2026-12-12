/* Frame benchmark for The Vela Keys (dev-only, not shipped). Driven by run.js, or open
   tools/bench/index.html?quality=low in a browser. Settings come from the query string.
   Measures, per scenario: main-thread ms per game frame (avg / p95 / max), frame interval,
   draw calls, triangles. Scenarios: idle at spawn, a walk with a turning camera, then
   teleports across districts with a slow pan. */
const Q = new URLSearchParams(location.search);
const S = { quality: Q.get("quality") || "low", ps1: Q.get("ps1") !== "0", ps1Grit: "classic", fps: false, lge: Q.get("lge") || undefined };
const subs = [];
window.LT_SET = { defaults: {}, isChromebook: Q.has("cros"), isMacChrome: false, get: (k) => S[k], all: () => S, set: (k, v) => { S[k] = v; subs.forEach((f) => f(k, v, S)); }, on: (f) => { subs.push(f); f(null, null, S); } };
const B = window.BENCH = { ready: false, error: null, results: null, log: [] };

// time every rAF callback the game runs (its loop is one callback a frame)
const raf0 = window.requestAnimationFrame.bind(window);
let rec = null, lastT = 0;
window.requestAnimationFrame = (cb) => raf0((now) => {
  const t0 = performance.now(); cb(now); const ms = performance.now() - t0;
  if (rec && ms > 0.3) { rec.cpu.push(ms); if (lastT) rec.dt.push(now - lastT); lastT = now; const g = window.__offshore; if (g) { const i = g.info(); rec.calls.push(i.calls); rec.tris.push(i.tris); rec.scale.push(i.scale || 1); rec.src = i.drs; } }
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stat = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), avg = a.reduce((x, y) => x + y, 0) / a.length; return { avg: +avg.toFixed(2), p50: +s[s.length >> 1].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2), n: a.length }; };

async function scenario(name, secs, setup, tick) {
  const g = window.__offshore;
  if (setup) setup(g);
  await wait(600);   // settle (culling, streaming, warm caches)
  rec = { cpu: [], dt: [], calls: [], tris: [], scale: [] }; lastT = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < secs * 1000) { if (tick) tick(g, (performance.now() - t0) / 1000); await wait(16); }
  const r = rec; rec = null;
  const out = { name, cpu: stat(r.cpu), dt: stat(r.dt), calls: stat(r.calls), tris: stat(r.tris), scale: stat(r.scale), drs: r.src };
  B.log.push(out); return out;
}

function place(g, x, z, yaw) {
  const p = g.player, h = g.world.heightAt(x, z);
  p.pos.set(x, h, z); p.vel && p.vel.set(0, 0, 0); p.yaw = yaw;
  if (p.model) p.model.position.copy(p.pos);
  g.rig.yaw = yaw + Math.PI;
}

(async () => {
  try {
    const t0 = performance.now();
    // the real HUD markup and styles, so DOM/radar cost is measured too
    const doc = new DOMParser().parseFromString(await (await fetch("../../index.html")).text(), "text/html");
    const hud = document.getElementById("hud"); hud.className = "hud"; hud.innerHTML = doc.querySelector("#game .hud").innerHTML;
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "../../css/offshore.css?v=dev"; document.head.appendChild(css);
    document.body.id = "game"; document.body.className = "scene on";
    const m = await import("../../game/main.js?v=dev");
    const g = await m.start({ mount: document.getElementById("gl"), hud, progress: () => {}, sfx: null });
    B.loadMs = Math.round(performance.now() - t0);
    g.input.padLive = true; g.input.active = true;   // "in hand": the game reads input as playing
    g.setTime(Q.has("night") ? 22 * 60 : 13 * 60); g.setWeather("clear", true);
    const gl = g.__gfx.renderer;
    B.ready = true;
    const secs = +(Q.get("secs") || 6);
    if (Q.has("shots")) {   // fixed views for before/after pictures (run.js SHOTS=dir)
      const V = [[10, -230, 0.4, 13], [60, -320, 2.2, 13], [-330, -120, -1.2, 13], [10, -200, 3.1, 22], [-40, -150, 1.4, 21]];
      window.BENCH_VIEW = async (i) => { const v = V[i]; if (!v) return false; g.setTime(v[3] * 60); place(g, v[0], v[1], v[2]); g.input.dx = 0; await wait(1200); return true; };
      B.results = { load: B.loadMs, info: {}, res: [], shots: V.length }; return;
    }
    if (Q.has("census")) { window.CENSUS_DETAIL = Q.get("census") === "tris"; place(g, 10, -230, 0.4); await wait(1500); B.results = { load: B.loadMs, info: {}, res: [], census: await window.BENCH_CENSUS(), find: [g.info()] }; return; }
    const res = [];
    res.push(await scenario("spawn-idle", secs));
    res.push(await scenario("walk-turn", secs, (g) => g.input.keys.add("KeyW"), (g, t) => { g.input.dx += 6; }));
    g.input.keys.delete("KeyW");
    const spots = [["downtown", 10, -230, 0.4], ["midtown", 60, -320, 2.2], ["port", -330, -120, -1.2], ["marina", (g) => g, 0, 0]];
    for (const [n, x, z, yaw] of spots.slice(0, 3)) res.push(await scenario(n + "-pan", secs, (g) => place(g, x, z, yaw), (g) => { g.input.dx += 4; }));
    res.push(await scenario("downtown-run", secs, (g) => { place(g, 10, -200, 0); g.input.keys.add("KeyW"); g.input.keys.add("ShiftLeft"); }, (g) => { g.input.dx += 2; }));
    g.input.keys.clear();
    B.results = { load: B.loadMs, info: { programs: gl.info.programs ? gl.info.programs.length : 0, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures }, res };
  } catch (e) { console.error(e); B.error = String(e && e.stack || e); }
})();

/* census: what one frame draws, grouped by where it lives (top-level group > name) and material */
window.BENCH_CENSUS = () => {
  const g = window.__offshore, R = g.__gfx.renderer, rows = new Map();
  const path = (o) => { const p = []; for (let x = o; x && x.parent; x = x.parent) p.unshift(x.name || x.type); return p.slice(0, 2).join(">") + (window.CENSUS_DETAIL && o.parent && o.parent.type === "Group" ? " {" + o.parent.children.length + "ch ud:" + Object.keys(o.parent.userData).slice(0, 4).join(",") + " geo:" + (o.geometry.type) + "}" : ""); };
  const f0 = R.renderBufferDirect;
  R.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) {
    const idx = geo.index, n = grp ? grp.count : idx ? idx.count : geo.attributes.position ? geo.attributes.position.count : 0;
    const inst = obj.isInstancedMesh ? obj.count : 1, tris = obj.isMesh ? Math.round(n / 3) * inst : 0;
    const k = (window.CENSUS_DETAIL && (obj.isInstancedMesh || tris > 3000) ? "#" + obj.id + " " + (obj.name || "") + " v" + (geo.attributes.position ? geo.attributes.position.count : 0) + " i" + inst + " r" + (geo.boundingSphere ? geo.boundingSphere.radius.toFixed(0) : "?") + " " : "") + path(obj) + " | " + mat.type + (mat.name ? ":" + mat.name : "") + (obj.isInstancedMesh ? " [inst]" : "") + (obj.isSkinnedMesh ? " [skin]" : "");
    const r = rows.get(k) || { calls: 0, tris: 0 }; r.calls++; r.tris += tris; rows.set(k, r);
    return f0.apply(this, arguments);
  };
  return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
    R.renderBufferDirect = f0;
    let objs = 0, auto = 0, vis = 0; const autoBy = {};
    for (const top of g.__gfx.scene.children) top.traverseVisible((o) => { if (o.matrixAutoUpdate) { const k = (top.name || top.type) + "/" + top.children.length + ">" + o.type; autoBy[k] = (autoBy[k] || 0) + 1; } });
    g.__gfx.scene.traverse((o) => { objs++; if (o.matrixAutoUpdate) auto++; if (o.visible) vis++; });
    const cam = g.__gfx.camera, T = g.__gfx.THREE, fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const ch = g.world.chunks, chV = ch.filter((m) => m.visible), chF = chV.filter((m) => fr.intersectsObject(m));
    const rad = ch.map((m) => m.geometry.boundingSphere.radius).sort((a, b) => a - b);
    const chunkInfo = { total: ch.length, visible: chV.length, inFrustum: chF.length, radiusP50: rad[rad.length >> 1], radiusMax: rad[rad.length - 1], camFar: cam.far, pos: cam.position.toArray().map(Math.round) };
    res({ autoBy: Object.entries(autoBy).sort((a, b) => b[1] - a[1]).slice(0, 25), tops: g.__gfx.scene.children.length, chunkInfo, objs, auto, vis, rows: [...rows].sort((a, b) => window.CENSUS_DETAIL ? b[1].tris - a[1].tris : b[1].calls - a[1].calls).map(([k, r]) => [r.calls, r.tris, k]) });
  })));
};
window.BENCH_FIND = () => {
  const g = window.__offshore, out = [];
  g.__gfx.scene.traverse((o) => { if (o.isGroup && o.children.length === 16 && o.children.every((c) => c.isMesh)) out.push({ name: o.name, pos: o.getWorldPosition(new g.__gfx.THREE.Vector3()).toArray().map(Math.round), vis: o.visible, kids: o.children.map((c) => c.geometry.type + ":" + (c.geometry.parameters ? Object.values(c.geometry.parameters).map((x) => +(+x).toFixed(2)).join("x") : "") + ":" + c.material.type + ":" + (c.material.color ? c.material.color.getHexString() : "") + (c.visible ? "" : "(hid)")).slice(0, 16) }); });
  return out;
};
