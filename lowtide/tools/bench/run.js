/* node lowtide/tools/bench/run.js [quality] [out.json] [query...]
   Headless Chromium on SwiftShader (a CPU GPU: slow like a weak Chromebook, so compare runs, not absolutes). */
const path = require("path"), fs = require("fs");
const { chromium } = require("playwright");
const ROOT = path.resolve(__dirname, "../.."), HOST = "http://bench.local/";
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".bin": "application/octet-stream", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css", ".mp3": "audio/mpeg", ".webp": "image/webp", ".obj": "text/plain", ".ktx2": "application/octet-stream" };
const q = process.argv[2] || "low", out = process.argv[3] || "bench.json", extra = process.argv[4] || "";
const W = +(process.env.BW || 640), H = +(process.env.BH || 360);
(async () => {
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-gpu-vsync", "--disable-frame-rate-limit"] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on("console", (m) => { if (m.type() === "error") console.log("[page]", m.text().slice(0, 400)); });
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  await page.route(HOST + "**", (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" });
    route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": TYPES[path.extname(f)] || "application/octet-stream" } });
  });
  await page.goto(HOST + "tools/bench/index.html?quality=" + q + (extra ? "&" + extra : ""));
  let prof = null;
  if (process.env.PROF) {   // CPU profile of the run (after load): self time by function
    await page.waitForFunction(() => window.BENCH && (window.BENCH.ready || window.BENCH.error), null, { timeout: 900000, polling: 500 });
    prof = await page.context().newCDPSession(page);
    await prof.send("Profiler.enable"); await prof.send("Profiler.setSamplingInterval", { interval: 200 }); await prof.send("Profiler.start");
  }
  await page.waitForFunction(() => window.BENCH && (window.BENCH.results || window.BENCH.error), null, { timeout: 900000, polling: 1000 });
  if (prof) {
    const { profile } = await prof.send("Profiler.stop");
    const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const dt = profile.timeDeltas; const cnt = new Map();
    for (let i = 0; i < profile.samples.length; i++) cnt.set(profile.samples[i], (cnt.get(profile.samples[i]) || 0) + (dt[i] || 0));
    let total = 0;
    for (const [id, us] of cnt) { const n = byId.get(id), f = n.callFrame; const k = (f.functionName || "(anon)") + " " + f.url.replace(/^.*\/(?=[^/]+$)/, "").replace(/\?.*$/, "") + ":" + (f.lineNumber + 1); if (/^\((idle|program|garbage collector)\)/.test(f.functionName)) { self.set(f.functionName, (self.get(f.functionName) || 0) + us); continue; } total += us; self.set(k, (self.get(k) || 0) + us); }
    const byFile = new Map(); for (const [k, us] of self) { if (k.startsWith("(")) continue; const f = k.split(" ")[1].replace(/:\d+$/, "") || "native"; byFile.set(f, (byFile.get(f) || 0) + us); }
    console.log("by file:", [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([f, us]) => f + " " + (us / 1000).toFixed(0)).join(" | "));
    const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, +process.env.PROF || 40);
    console.log("JS self time total", (total / 1000).toFixed(0), "ms");
    for (const [k, us] of top) console.log((us / 1000).toFixed(1).padStart(8), "ms", k);
  }
  const r = await page.evaluate(() => window.BENCH.error || window.BENCH.results);
  if (typeof r === "string") { console.error(r); process.exit(1); }
  fs.writeFileSync(out, JSON.stringify(r, null, 1));
  console.log(q, extra, "load", r.load, "ms", JSON.stringify(r.info));
  if (r.shots && process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    for (let i = 0; i < r.shots; i++) { await page.evaluate((i) => window.BENCH_VIEW(i), i); await page.screenshot({ path: path.join(process.env.SHOTS, q + "-" + i + ".png") }); }
    console.log("shots in", process.env.SHOTS);
  }
  if (r.find) console.log(JSON.stringify(r.find, null, 0).slice(0, 3000));
  if (r.census) { const c = r.census; console.log(JSON.stringify(c.chunkInfo)); console.log("top-level", c.tops, "visible auto-matrix by group:", JSON.stringify(c.autoBy)); console.log("objects", c.objs, "matrixAutoUpdate", c.auto, "visible", c.vis); for (const x of c.rows.slice(0, +process.env.TOP || 60)) console.log(String(x[0]).padStart(5), String(x[1]).padStart(8), x[2]); }
  for (const s of r.res) console.log(s.name.padEnd(14), "cpu avg", s.cpu.avg, "p95", s.cpu.p95, "max", s.cpu.max, "| dt avg", s.dt && s.dt.avg, "p95", s.dt && s.dt.p95, "| calls", s.calls.avg, "tris", s.tris.avg, "n", s.cpu.n, s.scale ? "| res " + s.scale.avg + " " + s.drs : "");
  await browser.close();
})();
