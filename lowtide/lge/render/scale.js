/* LGE Scale — dynamic resolution that holds the frame rate.

   Consoles hold 60 by drawing fewer pixels when the GPU is behind, not by dropping to 30. LGE Scale does the
   same in WebGL2:
   - The scene renders into a render target allocated ONCE at the tier's full size; each frame draws into a
     sub-rectangle of it (viewport + scissor), so changing the scale never reallocates or stalls.
   - The final blit samples that sub-rectangle (drsGLSL / patchSampler), clamped half a texel inside so linear
     filtering never reads stale pixels from outside it.
   - GPU time comes from EXT_disjoint_timer_query_webgl2 when the browser has it (read 2-4 frames late, never
     stalling). Without it, the frame interval minus the CPU's own time stands in: when the CPU is the slow
     part, fewer pixels would not help, so the scale is left alone.
   - The controller keeps GPU time under a budget (default 13.5 ms of a 16.7 ms frame): down quickly and in
     proportion (pixels ~ scale^2), up slowly after a run of fast frames, in 1/32 steps, with hysteresis.

   API
     const drs = new DynamicRes(renderer, { min: 0.55, max: 1, budgetMs: 13.5 })
     drs.attach(rt, width, height)   // full-size target for this tier (call again on resize / tier change)
     drs.begin(); renderer.render(scene, camera); drs.end()   // around the scene draw: viewport + GPU timer
     drs.frame(dtMs, cpuMs)          // once a frame: feeds the controller
     drs.uniform                     // { value: Vector4(sx, sy, maxU, maxV) } for the blit shader
     drs.scale, drs.gpuMs, drs.source ("timer" | "frame" | "off"), drs.atFloor()
   GLSL for the blit: patchSampler(fragmentShader, "tSrc") rewrites texture2D(tSrc, uv) to sample the live
   rectangle; declare nothing else. */
import * as THREE from "three";

export const drsGLSL = "uniform vec4 uLgeDrs; uniform vec2 uLgeDrsLo;\n" +
  "vec4 lgeDrsTex(sampler2D t, vec2 uv){ return texture2D(t, clamp(uv * uLgeDrs.xy, uLgeDrsLo, uLgeDrs.zw)); }\n";

/* Rewrite every texture2D(name, …) in a fragment shader to read the dynamic-resolution rectangle. */
export function patchSampler(frag, name) {
  const re = new RegExp("texture2D\\(\\s*" + name + "\\s*,", "g");
  const body = frag.replace(re, "lgeDrsTex(" + name + ",");
  // the declarations go after the sampler's own uniform line
  const at = body.indexOf("uniform sampler2D " + name);
  if (at < 0) return drsGLSL + body;
  const end = body.indexOf(";", at) + 1;
  return body.slice(0, end) + "\n" + drsGLSL + body.slice(end);
}

export class DynamicRes {
  constructor(renderer, o = {}) {
    this.r = renderer; this.gl = renderer.getContext();
    this.min = o.min ?? 0.55; this.max = o.max ?? 1; this.budget = o.budgetMs ?? 13.5; this.step = 1 / 32;
    this.enabled = o.enabled !== false;
    this.scale = this.max; this.gpuMs = 0; this.source = "off";
    this.uniform = { value: new THREE.Vector4(1, 1, 1, 1) }; this.lo = { value: new THREE.Vector2(0, 0) };
    this.rt = null; this.W = 1; this.H = 1;
    this.win = []; this.fast = 0; this.cool = 0;
    this.ext = null; this.q = []; this.free = [];
    try { this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2"); } catch (e) { this.ext = null; }
    if (o.timer === false) this.ext = null;
  }
  attach(rt, w, h) { this.rt = rt; this.W = w; this.H = h; rt.setSize(w, h); this.apply(); }
  setRange(min, max) { this.min = min; this.max = max; this.scale = Math.min(max, Math.max(min, this.scale)); this.apply(); }
  reset() { this.scale = this.max; this.win.length = 0; this.fast = 0; this.cool = 0; this.apply(); }
  atFloor() { return !this.enabled || this.scale <= this.min + 1e-3; }
  /* the live rectangle in pixels */
  get width() { return Math.max(16, Math.round(this.W * this.scale)); }
  get height() { return Math.max(16, Math.round(this.H * this.scale)); }
  apply() {
    if (!this.rt) return;
    const w = this.width, h = this.height;
    this.rt.viewport.set(0, 0, w, h); this.rt.scissor.set(0, 0, w, h); this.rt.scissorTest = w < this.W || h < this.H;
    const sx = w / this.W, sy = h / this.H;
    this.uniform.value.set(sx, sy, sx - 0.5 / this.W, sy - 0.5 / this.H);
    this.lo.value.set(0.5 / this.W, 0.5 / this.H);
  }
  begin() {
    if (!this.ext || !this.enabled) return;
    if (this.q.length > 4) return;   // results not coming back: don't pile up queries
    const q = this.free.pop() || this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.live = q;
  }
  end() {
    if (!this.live) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.q.push(this.live); this.live = null;
  }
  poll() {
    const gl = this.gl;
    let ms = -1;
    while (this.q.length) {
      const q = this.q[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.q.shift();
      const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      this.free.push(q);
      if (!disjoint) ms = ns / 1e6;
    }
    return ms;
  }
  /* once a frame, after drawing: dt = frame interval, cpu = this frame's own main-thread work (ms) */
  frame(dt, cpu) {
    if (!this.enabled) { this.source = "off"; return; }
    let g = -1;
    if (this.ext) { g = this.poll(); if (g >= 0) this.source = "timer"; }
    if (g < 0 && this.source !== "timer") {
      // no timer: the GPU's share is what the frame took beyond the CPU's own work
      this.source = "frame";
      g = dt > 0 ? Math.max(0, dt - Math.max(0, cpu)) * 0.9 : -1;
      if (cpu > 15) g = -1;   // CPU-bound: fewer pixels won't help
    }
    if (g < 0) return;
    this.gpuMs = this.gpuMs ? this.gpuMs * 0.85 + g * 0.15 : g;
    this.win.push(g); if (this.win.length < 12) return;
    const s = this.win.slice().sort((a, b) => a - b), med = s[s.length >> 1], hi = s[Math.floor(s.length * 0.8)];
    this.win.length = 0;
    if (this.cool > 0) { this.cool--; return; }
    let next = this.scale;
    if (hi > this.budget * 1.08) {
      // over budget: drop in proportion (GPU time ~ pixels ~ scale^2), at most 15% a step
      next = this.scale * Math.max(0.85, Math.sqrt(this.budget / hi) * 0.98);
      this.fast = 0; this.cool = 1;
    } else if (med < this.budget * 0.72) {
      if (++this.fast >= 3) { next = this.scale + this.step; this.fast = 0; }
    } else this.fast = 0;
    next = next < this.scale ? Math.floor(next / this.step) * this.step : Math.round(next / this.step) * this.step;
    next = Math.min(this.max, Math.max(this.min, next));
    if (next !== this.scale) { this.scale = next; this.apply(); }
  }
  dispose() { for (const q of [...this.q, ...this.free]) this.gl.deleteQuery(q); this.q.length = this.free.length = 0; }
}
