/* LGE: Pulse Instinct 2 test video, without a browser (dev-only, tools/ is not shipped).
   A male and a female game character (game/human.js, the same low-poly people the city uses) walk / run / stand side by
   side on flat ground. Their bodies are the game's ragdoll (game/rig.js) driven by the trained brains
   (lge/pulse/instinct2.js), and they take scripted hits and injuries. Stepped at a fixed 1/60 s per frame, drawn at 2x with a
   small software rasterizer (flat shading, each part in its base colour), labels burned in by ffmpeg (libass).
   node lowtide/tools/pulselab/run.mjs out.mp4 [segment index ...]
   Needs a `three` package that Node can resolve (link lowtide/vendor/three/three.module.min.js into a node_modules/three). */
import { readFileSync, writeFileSync } from "fs";
import { spawn } from "child_process";

// browser bits the game code touches: file fetches, and canvases for painted textures (we keep only each one's main colour)
globalThis.fetch = async (u) => { const p = new URL(String(u)); p.search = ""; const b = readFileSync(p); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
function fakeCanvas() {
  const cv = { width: 1, height: 1, style: {}, fills: new Map() };
  const st = { fillStyle: "#888" };
  const ctx = new Proxy(st, {
    get: (o, k) => {
      if (k in o) return o[k];
      if (k === "fillRect") return (x, y, w, h) => { if (typeof o.fillStyle === "string") cv.fills.set(o.fillStyle, (cv.fills.get(o.fillStyle) || 0) + Math.abs(w * h)); };
      if (k === "getImageData") return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
      if (k === "measureText") return () => ({ width: 0 });
      return () => ({ addColorStop() {} });
    },
    set: (o, k, v) => { o[k] = v; return true; }
  });
  cv.getContext = () => ctx;
  return cv;
}
globalThis.document = { createElement: () => fakeCanvas() };

const THREE = await import("three");
const { Human, loadHumanData, randomPerson } = await import("../../game/human.js?v=dev");
const { findBones, Ragdoll } = await import("../../game/rig.js?v=dev");
const { Instinct2, loadMotion, loadModel2 } = await import("../../lge/pulse/instinct2.js?v=dev");

const out = process.argv[2] || "/tmp/pulse-instinct-2.mp4", only = process.argv.slice(3).map(Number);
const OW = 960, OH = 540, SS = 2, W = OW * SS, Hh = OH * SS, FPS = 60, DT = 1 / FPS;   // drawn at 2x and scaled down (anti-aliasing), 60 fps
const F = [0, 0, 1], BK = [0, 0, -1], L = [1, 0, 0], R = [-1, 0, 0];
const SEGS = [
  { title: "1. Walking, no injury", sub: "Mac brains. The trained brain keeps the walk going on the physics body", clip: "walk", tier: "mac", dur: 6 },
  { title: "2. Walking, shot in the chest from the front", sub: "Mac brains. Takes the hit, fights to stay up, walks on", clip: "walk", tier: "mac", dur: 7,
    events: [{ t: 2, zone: "chest", dir: BK, force: 4.5, amount: 0.25, pain: 0.5, label: "HIT: chest, from the front" }] },
  { title: "3. Left leg injured (60%)", sub: "Mac brains. Walking on a hurt leg, then a hit to the same leg", clip: "walk", tier: "mac", dur: 8, injury: { legL: 0.6, pain: 0.4 },
    events: [{ t: 4, zone: "legL", dir: R, force: 3.5, amount: 0.2, pain: 0.5, label: "HIT: left leg" }] },
  { title: "4. Running, shoved hard from the side", sub: "Mac brains. A big side shove at full run", clip: "run", tier: "mac", dur: 6,
    events: [{ t: 2, zone: "chest", dir: L, force: 7, amount: 0.15, pain: 0.3, label: "SHOVE: from the side" }] },
  { title: "5. Standing, hit in the head", sub: "Mac brains. Idle, then a head hit from behind", clip: "idle", tier: "mac", dur: 6,
    events: [{ t: 1.5, zone: "head", dir: F, force: 4, amount: 0.3, pain: 0.6, label: "HIT: head, from behind" }] },
  { title: "6. Right arm shot, then the right leg", sub: "Mac brains. Two hits a second apart while walking", clip: "walk", tier: "mac", dur: 8,
    events: [{ t: 2, zone: "armR", dir: L, force: 4, amount: 0.4, pain: 0.5, label: "HIT: right arm" },
             { t: 3, zone: "legR", dir: L, force: 4.5, amount: 0.4, pain: 0.5, label: "HIT: right leg" }] },
  { title: "7. Torso badly hurt and bleeding", sub: "Mac brains. Walking with heavy torso damage, then a gut shot", clip: "walk", tier: "mac", dur: 8, injury: { torso: 0.55, pain: 0.6, blood: 0.4 },
    events: [{ t: 3, zone: "pelvis", dir: BK, force: 5, amount: 0.3, pain: 0.6, label: "HIT: gut" }] },
  { title: "8. Chromebook brains: walk, then a chest shot", sub: "The small quantized brains that run on Chromebooks", clip: "walk", tier: "chromebook", dur: 7,
    events: [{ t: 2, zone: "chest", dir: BK, force: 4.5, amount: 0.25, pain: 0.5, label: "HIT: chest, from the front" }] },
  { title: "9. Chromebook brains: run, then a side shove", sub: "The small quantized brains that run on Chromebooks", clip: "run", tier: "chromebook", dur: 6,
    events: [{ t: 2, zone: "chest", dir: L, force: 6, amount: 0.15, pain: 0.3, label: "SHOVE: from the side" }] }
];

const world = { heightAt: () => 0, grid: { resolve() {} } };   // flat, empty ground
const ZPT = { head: "top", neck: "neck", chest: "chest", pelvis: "hips", armL: "elL", armR: "elR", legL: "knL", legR: "knR" };
const PT = ["hips", "spine", "chest", "neck", "top", "shL", "elL", "haL", "shR", "elR", "haR", "thL", "knL", "anL", "toL", "thR", "knR", "anR", "toR"];

function seeded(s) { return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function person(male, seed) { for (let s = seed; ; s++) { const p = randomPerson(seeded(s)); if (p.sex === (male ? 1 : 0) && p.hat == null) return p; } }

const D = await loadHumanData(), motion = await loadMotion(), models = {};
for (const s of ["male", "female"]) for (const tier of ["mac", "chromebook"]) models[s + "-" + tier] = await loadModel2(s, tier);
if (!motion || Object.values(models).some((m) => !m)) throw new Error("Pulse Instinct 2 models missing");

// each skinned part's colour: the biggest fill on its painted texture, times the material colour
function partColour(m) {
  const c = new THREE.Color(1, 1, 1), img = m.material.map && m.material.map.image;
  if (img && img.fills && img.fills.size) { let best = "", a = -1; for (const [k, v] of img.fills) if (v > a) { a = v; best = k; } try { c.setStyle(best); } catch (e) { /* gradient */ } }
  else if (m.name === "body" || m.name === "head") c.set(0xc89a7a);
  return c.multiply(m.material.color);
}
function makeChar(male, x) {
  const h = new Human(D, person(male, male ? 11 : 23), { lod: male ? "male1591" : "female1605" });
  const mixer = new THREE.AnimationMixer(h.group), act = {};
  for (const c of h.clips) { act[c.name] = mixer.clipAction(c); act[c.name].play(); act[c.name].setEffectiveWeight(0); }
  const parts = []; h.group.traverse((m) => { if (m.isSkinnedMesh) parts.push({ m, col: m.name === "outfit" ? new THREE.Color(male ? 0x3f6fae : 0xb0475a) : partColour(m) }); });   // clothes in a clear colour so the limbs read
  const rest = h.bones.map((o) => [o.position.clone(), o.quaternion.clone(), o.scale.clone()]);   // the ragdoll moves bones; start each test from here
  return { male, x, h, mixer, act, parts, rest, rag: null, brain: null, state: "", fellAt: -1 };
}
const chars = [makeChar(true, -1.3), makeChar(false, 1.3)];

let seg = null, t = 0;
function start(c, s) {
  const clip = s.clip, ph = s.phase || 0, mc = motion.clips[clip];
  c.h.bones.forEach((o, i) => { o.position.copy(c.rest[i][0]); o.quaternion.copy(c.rest[i][1]); o.scale.copy(c.rest[i][2]); });
  c.h.group.position.set(c.x, 0, 0); c.h.group.rotation.set(0, 0, 0);
  for (const k in c.act) c.act[k].setEffectiveWeight(0);
  const a = c.act[clip] || c.act.idle; a.setEffectiveWeight(1); a.time = ph / 30; c.mixer.update(0);
  c.h.group.updateMatrixWorld(true);
  const sp = mc.speed || 0;
  c.rag = new Ragdoll(findBones(c.h.group), world, new THREE.Vector3(0, 0, sp), { calm: true });
  c.brain = new Instinct2(models[(c.male ? "male" : "female") + "-" + s.tier], motion, c.rag, {
    injury: Object.assign({}, s.injury || {}), clip: { name: clip, phase: ph, speed: sp },
    onFall: () => { c.state = "fell"; c.fellAt = t; }
  });
  c.state = "up"; c.fellAt = -1;
}
function hit(c, e) {
  const r = c.rag, p = r.p[PT.indexOf(ZPT[e.zone])].clone(), dir = new THREE.Vector3(...e.dir).normalize();
  r.impulse(p, dir, e.force, e.zone);
  if (r.brain) r.brain.hurt(e.zone, e.amount ?? 0.3, e.pain ?? 0.4);
  return p;
}

/* ---- software rasterizer ---- */
const cam = new THREE.PerspectiveCamera(40, W / Hh, 0.1, 200), VP = new THREE.Matrix4();
const zb = new Float32Array(W * Hh), img = Buffer.alloc(W * Hh * 3), LD = new THREE.Vector3(0.45, 0.8, 0.35).normalize();
const SKY = [125, 147, 168];
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
function clear() {
  for (let y = 0; y < Hh; y++) { const k = y / Hh; for (let x = 0; x < W; x++) { const o = (y * W + x) * 3; img[o] = SKY[0] + 30 * k; img[o + 1] = SKY[1] + 25 * k; img[o + 2] = SKY[2] + 15 * k; } }
  zb.fill(Infinity);
}
function tri(p0, p1, p2, col, fog = true, shade = true) {
  const P = [p0, p1, p2];
  for (let k = 0; k < 3; k++) { _v.copy(P[k]).applyMatrix4(VP); if (!isFinite(_v.z) || _v.z < -1 || _v.z > 1) return; S[k][0] = (_v.x + 1) / 2 * W; S[k][1] = (1 - _v.y) / 2 * Hh; S[k][2] = _v.z; }
  _a.subVectors(p1, p0); _b.subVectors(p2, p0); const n = _a.cross(_b); const nl = n.length(); if (nl < 1e-12) return; n.multiplyScalar(1 / nl);
  _v.copy(p0).sub(cam.position); if (n.dot(_v) > 0) n.negate();   // two-sided, lit from the side we see
  const lit = shade ? 0.5 + 0.2 * (n.y * 0.5 + 0.5) + 0.55 * Math.max(0, n.dot(LD)) : 1;
  const d = fog ? Math.min(1, Math.max(0, (p0.distanceTo(cam.position) - 25) / 35)) : 0;
  const r = col[0] * lit * (1 - d) + SKY[0] * d, g = col[1] * lit * (1 - d) + SKY[1] * d, b = col[2] * lit * (1 - d) + SKY[2] * d;
  const [A, B, C] = S, ar = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(ar) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
  const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(Hh - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const w0 = ((B[0] - px) * (C[1] - py) - (C[0] - px) * (B[1] - py)) / ar, w1 = ((C[0] - px) * (A[1] - py) - (A[0] - px) * (C[1] - py)) / ar, w2 = 1 - w0 - w1;
    if (w0 < 0 || w1 < 0 || w2 < 0) continue;
    const z = w0 * A[2] + w1 * B[2] + w2 * C[2], i = y * W + x; if (z >= zb[i]) continue;
    zb[i] = z; img[i * 3] = r; img[i * 3 + 1] = g; img[i * 3 + 2] = b;
  }
}
const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function floor(cx, cz) {
  const R0 = 14, ox = Math.floor(cx), oz = Math.floor(cz);
  for (let i = -R0; i < R0; i++) for (let j = -R0; j < R0; j++) {
    const x = ox + i, z = oz + j, dark = ((x + z) & 1) === 0, col = dark ? [92, 89, 82] : [112, 108, 100];
    q[0].set(x, 0, z); q[1].set(x + 1, 0, z); q[2].set(x + 1, 0, z + 1); q[3].set(x, 0, z + 1);
    tri(q[0], q[1], q[2], col, true, false); tri(q[0], q[2], q[3], col, true, false);
  }
}
function drawChar(c) {
  c.h.group.updateMatrixWorld(true);
  for (const { m, col } of c.parts) {
    m.skeleton.update();
    const g = m.geometry, pos = g.attributes.position, n = pos.count, V = new Array(n);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(); m.getVertexPosition(i, v); V[i] = v.applyMatrix4(m.matrixWorld); }
    const C = [col.r * 255, col.g * 255, col.b * 255], idx = g.index;
    const cnt = idx ? idx.count : n;
    for (let k = 0; k < cnt; k += 3) { const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, cc = idx ? idx.getX(k + 2) : k + 2; tri(V[a], V[b], V[cc], C); }
  }
}
function drawMark(p, size = 0.07) {   // a small red diamond where the hit landed
  const u = [new THREE.Vector3(size, 0, 0), new THREE.Vector3(-size, 0, 0), new THREE.Vector3(0, size, 0), new THREE.Vector3(0, -size, 0), new THREE.Vector3(0, 0, size), new THREE.Vector3(0, 0, -size)].map((d) => d.add(p));
  for (const [a, b, c] of [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]]) tri(u[a], u[b], u[c], [255, 40, 26], false, false);
}

/* ---- labels: an ASS subtitle file, burned in by ffmpeg ---- */
const ass = [`[Script Info]\nScriptType: v4.00+\nPlayResX: ${OW}\nPlayResY: ${OH}\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,DejaVu Sans,26,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2,1,7,18,18,14,1
Style: Sub,DejaVu Sans,17,&H00E0E0E0,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,1.5,1,7,18,18,48,1
Style: Tag,DejaVu Sans,15,&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,0,0,0,0,100,100,0,0,3,4,0,2,0,0,0,1
Style: Hit,DejaVu Sans,30,&H00405AFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2.5,1,2,0,0,28,1
Style: Brand,DejaVu Sans,13,&H90FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,3,14,14,10,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`];
const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s - h * 3600 - m * 60; return `${h}:${String(m).padStart(2, "0")}:${x.toFixed(2).padStart(5, "0")}`; };
const ev = (a, b, style, text) => ass.push(`Dialogue: 0,${ts(a)},${ts(b)},${style},,0,0,0,,${text}`);

const raw = out.replace(/\.mp4$/, ".raw.mp4"), subs = out.replace(/\.mp4$/, ".ass");
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${Hh}`, "-r", String(FPS), "-i", "-", "-vf", `scale=${OW}:${OH}:flags=area`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", raw], { stdio: ["pipe", "inherit", "inherit"] });
const write = (buf) => new Promise((res) => { if (ff.stdin.write(buf)) res(); else ff.stdin.once("drain", res); });

let clock = 0;
const camP = new THREE.Vector3(), camL = new THREE.Vector3(), log = [];
for (const s of only.length ? only.map((i) => SEGS[i]) : SEGS) {
  seg = s; t = 0; let mark = null, markT = -9;
  for (const c of chars) start(c, s);
  const n = Math.round(s.dur * FPS), t0 = clock;
  ev(t0, t0 + s.dur, "Title", s.title); ev(t0, t0 + s.dur, "Sub", s.sub);
  ev(t0, t0 + s.dur, "Brand", "LGE: Pulse Instinct 2 · dev test, not shipped");
  const fallen = { true: null, false: null };
  for (let k = 0; k < n; k++) {
    for (const e of s.events || []) if (e.t > t - 1e-6 && e.t <= t + DT - 1e-6) { for (const c of chars) mark = hit(c, e); markT = t; ev(clock, clock + 1.2, "Hit", e.label); }
    for (const c of chars) {
      c.rag.step(DT); c.rag.pose(false);
      const b = c.rag.brain;
      if (b && b.settled && c.state === "up") c.state = "settled";
      if (b && !b.settled && c.state === "settled") c.state = "up";
      if (c.state === "fell" && fallen[c.male] == null) fallen[c.male] = +t.toFixed(2);
    }
    // camera: 3/4 side view that follows the pair
    const m = new THREE.Vector3(); for (const c of chars) m.add(c.rag.p[0]); m.multiplyScalar(0.5);
    const sep = Math.hypot(chars[0].rag.p[0].x - chars[1].rag.p[0].x, chars[0].rag.p[0].z - chars[1].rag.p[0].z), k2 = Math.max(1, sep / 2.6);   // pull back when they split up
    const wantP = new THREE.Vector3(m.x + 4.2 * k2, 1.8 + 0.4 * (k2 - 1), m.z + 4.6 * k2), wantL = new THREE.Vector3(m.x, 0.9, m.z + 0.4);
    if (k === 0) { camP.copy(wantP); camL.copy(wantL); } else { camP.lerp(wantP, 0.06); camL.lerp(wantL, 0.06); }
    cam.position.copy(camP); cam.lookAt(camL); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    clear(); floor(m.x, m.z);
    for (const c of chars) drawChar(c);
    if (mark && t - markT < 0.6) drawMark(mark);
    await write(img);
    // name tags above each head
    for (const c of chars) {
      const v = c.rag.p[4].clone(); v.y += 0.32; v.project(cam);
      const x = Math.round((v.x + 1) / 2 * OW), y = Math.round((1 - v.y) / 2 * OH), b = c.brain, who = c.male ? "Male" : "Female";
      const txt = c.state === "fell" ? `${who}: went down (game plays the get-up)` : b.rec > 0.05 ? `${who}: fighting to stay up` : c.state === "settled" ? `${who}: back in the animation` : `${who}: ${b.clip}`;
      ev(clock, clock + DT + 0.001, "Tag", `{\\pos(${x},${y})}${txt}`);
    }
    t += DT; clock += DT;
  }
  const st = chars.map((c) => ({ who: c.male ? "male" : "female", state: c.state, fellAt: fallen[c.male], hipsY: +c.rag.p[0].y.toFixed(2), walkedZ: +c.rag.p[0].z.toFixed(2) }));
  log.push({ seg: s.title, st }); console.log(s.title, JSON.stringify(st));
}
ff.stdin.end(); await new Promise((r) => ff.on("close", r));
writeFileSync(subs, ass.join("\n") + "\n");
await new Promise((res, rej) => { const p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-vf", `ass=${subs}`, "-c:v", "libx264", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: "inherit" }); p.on("close", (c) => c ? rej(new Error("ffmpeg " + c)) : res()); });
writeFileSync(out.replace(/\.mp4$/, ".log.json"), JSON.stringify(log, null, 1));
console.log("wrote", out);
