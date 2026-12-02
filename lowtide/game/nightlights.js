/* Light at night that lands on things. No cones in the air and no bright decals on the ground: every lit surface
   (road, pavement, walls, cars, people) sums the light of the nearest lamps itself, in its own shader.

   Three's built-in lit materials (Lambert, Phong, Standard, Physical, Toon) are taught a few extra lights at boot,
   before anything compiles: a list of up to NL lights, each a position and reach, a direction and cone (or none),
   and a colour and strength. The list is refilled every frame with what matters near the camera:
   - street lamps (sodium, aimed down with a wide soft spread, an even falloff to ~20 m so the whole street between
     two posts is lit, not one spot under each), the broken ones out;
   - car headlights (a forward cone, dipped, reaching ~28 m), from carrender.js, the smashed ones out;
   - the police helicopter's and the drones' searchlights (a tight cone onto where they're looking), from spotlight.js.
   The arrays are shared by reference with every material's uniforms (three copies an array's slots, not the vectors
   in them), so filling them here reaches every shader with no per-material work. */
import * as THREE from "three";

const NL = 28;
const P = Array.from({ length: NL }, () => new THREE.Vector4()), D = Array.from({ length: NL }, () => new THREE.Vector4()), C = Array.from({ length: NL }, () => new THREE.Vector4());

// teach the built-in lit shaders the extra lights
for (const id of ["lambert", "phong", "standard", "physical", "toon"]) {
  const L = THREE.ShaderLib[id]; if (!L) continue;
  L.uniforms.nlP = { value: P }; L.uniforms.nlD = { value: D }; L.uniforms.nlC = { value: C };
}
THREE.ShaderChunk.lights_pars_begin += `
#define NL_N ${NL}
uniform vec4 nlP[NL_N]; uniform vec4 nlD[NL_N]; uniform vec4 nlC[NL_N];
`;
THREE.ShaderChunk.lights_fragment_end = `
{
  vec3 nlAcc = vec3(0.0);
  for (int i = 0; i < NL_N; i++) {
    vec4 Lp = nlP[i]; if (Lp.w <= 0.0) break;
    vec3 lv = (viewMatrix * vec4(Lp.xyz, 1.0)).xyz - geometryPosition; float dist = length(lv); if (dist >= Lp.w) continue;
    vec3 l = lv / max(dist, 1e-3); float x = dist / Lp.w; float att = 1.0 - x * x; att *= att;
    float sp = 1.0; vec4 Ld = nlD[i];
    if (Ld.w > -1.0) { vec3 dv = normalize((viewMatrix * vec4(Ld.xyz, 0.0)).xyz); sp = smoothstep(Ld.w, Ld.w + (1.0 - Ld.w) * 0.45 + 0.01, dot(-l, dv)); }
    float ndl = saturate(dot(geometryNormal, l) * 0.9 + 0.1);
    nlAcc += nlC[i].rgb * (nlC[i].a * att * sp * ndl);
  }
  reflectedLight.directDiffuse += nlAcc * BRDF_Lambert(material.diffuseColor);
}
` + THREE.ShaderChunk.lights_fragment_end;

const SODIUM = [1.0, 0.72, 0.42], HEAD = [1.0, 0.94, 0.82], SEARCH = [0.95, 0.97, 1.0];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _f = new THREE.Vector3();

export const NIGHT = {
  night: 0, indoors: false, lamps: [], cars: [], searchlights: new Set(), _sel: [], _t: 0,
  // the street lamps (world.js props.lamps): their heads, over the road on the arm; the old flat glow decals go
  setLamps(list, meshes) {
    this.lamps = (list || []).map((L) => { const l = Math.hypot(L.dx, L.dz) || 1, a = Math.atan2(L.dx / l, L.dz / l), y = L.obj && L.obj.top !== undefined ? L.obj.top - 0.3 : null; return { L, x: L.x + Math.sin(a) * 1.5, z: L.z + Math.cos(a) * 1.5, y }; });
    if (meshes && meshes.lI) meshes.lI.visible = false;
    this._sel = []; this._t = 0;
  },
  // fill the light list for this frame (call after the cars are drawn, before the scene renders)
  update(cam, heightAt) {
    let n = 0;
    const put = (x, y, z, r, dx, dy, dz, cos, col, k) => { if (n >= NL || k <= 0.002) return; P[n].set(x, y, z, r); D[n].set(dx, dy, dz, cos); C[n].set(col[0], col[1], col[2], k); n++; };
    if (!this.indoors && cam) {
      // where you're looking: lights near a point a little ahead of the camera matter most
      cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
      const fx = cam.position.x + _f.x * 18, fz = cam.position.z + _f.z * 18, lit = smooth(0.28, 0.7, this.night);
      // searchlights first (they're the few that matter most), then the cars' headlights, then the street
      for (const rig of this.searchlights) {
        if (!rig.beam.parent) { if (rig.seen) this.searchlights.delete(rig); continue; }   // gone (once it's been in the scene)
        rig.seen = true; if (!rig.beam.visible) continue;
        const o = rig.beam.position, h = rig.hitPos, len = Math.max(1, o.distanceTo(h));
        put(o.x, o.y, o.z, len + 14, (h.x - o.x) / len, (h.y - o.y) / len, (h.z - o.z) / len, Math.cos(Math.atan2(rig.radius * 1.3, Math.min(len, 38)) + 0.06), SEARCH, 5.5 * (0.35 + 0.65 * lit));
      }
      if (lit > 0) {
        const cars = this.cars.sort((a, b) => a.d2 - b.d2);
        for (let i = 0; i < cars.length && i < 10; i++) { const h = cars[i]; put(h.x, h.y, h.z, 28, h.dx, h.dy, h.dz, 0.84, HEAD, 3.4 * lit * h.k); }
        // the street: re-chosen a few times a second (they don't move), faded out toward the edge of the chosen set
        if ((this._t -= 1) <= 0 || !this._sel.length) {
          this._t = 6; const sel = this._sel; sel.length = 0;
          for (const l of this.lamps) { if (l.L.broken) continue; const d2 = (l.x - fx) ** 2 + (l.z - fz) ** 2; if (d2 < 150 * 150) sel.push([d2, l]); }
          sel.sort((a, b) => a[0] - b[0]);
        }
        const room = NL - n, far = this._sel.length > room ? Math.sqrt(this._sel[room - 1][0]) : 150;
        for (let i = 0; i < this._sel.length && n < NL; i++) {
          const [d2, l] = this._sel[i]; if (l.L.broken) continue;
          if (l.y === null) l.y = (heightAt ? heightAt(l.L.x, l.L.z) : 0) + 6.6;
          const fade = 1 - smooth(far * 0.7, far, Math.sqrt(d2));
          put(l.x, l.y, l.z, 20, 0, -1, 0, 0.16, SODIUM, 2.4 * lit * fade);
        }
      }
    }
    for (let i = n; i < NL; i++) P[i].w = 0;
    this.cars.length = 0;
  }
};
