/* Authentic Indie PS1 Horror pipeline — applied directly to 3D models & textures
   with ZERO display gridlines, ZERO vertex wobble, and ZERO affine UV distortion.

   - Clean full-resolution display blit (no 270p pixel lattice or 4x4 screen grid);
     post-processing handles only filmic tone-mapping, weather/horror vignette,
     chromatic fast-travel cuts, and ultra-fine native-pixel analog grain.
   - Crisp nearest-neighbour textures, 15-bit posterization, micro-dithering,
     and grime baked directly into texture canvases (bakePS1Canvas), plus fixed
     crunch() covering human skin uniform maps (mapA/mapB/mapC) and aoMap. */
import * as THREE from "three";

export const PS1 = { h: 270, w: 480, grit: "off" };
export const PS1_UNIFORMS = {
  uPs1Grid: { value: new THREE.Vector2(220, 124) },
  uPs1Snap: { value: 0.0 },
  uPs1Affine: { value: 0.0 }
};

let aspectNow = 16 / 9;

export function setPs1Grit(mode = "off", aspect = aspectNow) {
  aspectNow = aspect || aspectNow;
  PS1.grit = "off";
  PS1_UNIFORMS.uPs1Snap.value = 0.0;
  PS1_UNIFORMS.uPs1Affine.value = 0.0;
}

// call once at boot (and on resize) with viewport aspect
export function configure(aspect) {
  aspectNow = aspect || 16 / 9;
  PS1.w = Math.round(PS1.h * aspectNow / 2) * 2;
  setPs1Grit("off", aspectNow);
}

// hand-written vertex shader helper (identity — zero vertex wobble)
export const snapGLSL = () => "vec4 snap(vec4 c){return c;}";

// flat ground/road/decal helper with optional polygonOffset
export const flat = (offset = 0) => ({
  userData: { ps1NoSnap: true },
  ...(offset ? { polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset } : {})
});

// no-op: vertex wobble and affine UV distortion removed so roads & 3D window interiors stay rock-solid
export function applyPS1(mat) {
  return mat;
}

// 4x4 ordered dither table used EXCLUSIVELY inside texture canvases (never on the display!)
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
];

// bake authentic PS1 15-bit posterization, micro-dither, and subtle weathering directly into a texture canvas
export function bakePS1Canvas(c, levels = 22, dither = 0.72, grime = 0.14) {
  if (!c || !c.getContext) return c;
  const ctx = c.getContext("2d");
  if (!ctx || !ctx.getImageData) return c;
  const w = c.width, h = c.height;
  let img;
  try { img = ctx.getImageData(0, 0, w, h); } catch (e) { return c; }
  const d = img.data, invL = 1 / Math.max(4, levels);
  for (let y = 0; y < h; y++) {
    const row = (y & 3) * 4;
    // subtle top/bottom damp grime falloff baked into tile
    const yNorm = y / Math.max(1, h - 1);
    const damp = grime > 0 ? 1 - grime * (Math.pow(yNorm, 2.2) * 0.75 + Math.pow(1 - yNorm, 3.0) * 0.35) : 1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 8) continue;
      const b = (BAYER4[row + (x & 3)] / 16 - 0.47) * dither * invL * 255;
      for (let ch = 0; ch < 3; ch++) {
        const v = d[i + ch] * damp + b;
        const q = Math.round(Math.max(0, Math.min(255, v)) / 255 * levels) / levels * 255;
        d[i + ch] = q;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// clean full-res display blit: ZERO screen gridlines, ZERO Bayer screen lattice.
// Applies tone-mapping, horror/weather vignette, fast-travel chromatic aberration, and ultra-fine native grain.
export function makeBlit() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tSrc: { value: null },
      res: { value: new THREE.Vector2(1280, 720) },
      uTime: { value: 0 },
      uGrey: { value: 0 },
      uRetro: { value: 1 },
      uFlash: { value: 0 },
      uAb: { value: 0 },
      uDesat: { value: 0 },
      uVig: { value: 0 },
      uMoodVig: { value: 0.24 },
      uLowHp: { value: 0 },
      uBeat: { value: 0 },
      uBlurVec: { value: new THREE.Vector2(0, 0) },
      uBlurRad: { value: 0 },
      uPlayerBot: { value: new THREE.Vector2(0.45, 0.25) },
      uPlayerTop: { value: new THREE.Vector2(0.45, 0.62) },
      uPlayerRad: { value: 0 },
      // fast-travel "switch" lens: barrel/pincushion, zoom + vertical streak blur,
      // tilt-shift at altitude, cold switch grade, exposure kick, frame tear
      uTravel: { value: 0 }, uLens: { value: 0 }, uZoom: { value: 0 }, uStreak: { value: 0 },
      uTilt: { value: 0 }, uGrade: { value: 0 }, uExpo: { value: 0 }, uTear: { value: 0 }, uLift: { value: 0 },
      uFastBlit: { value: 0 },
      uMoodTint: { value: new THREE.Color(0.96, 0.98, 1.02) }
    },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
      uniform sampler2D tSrc; uniform vec2 res;
      uniform float uTime, uGrey, uRetro, uFlash, uAb, uDesat, uVig, uMoodVig, uLowHp, uBeat, uBlurRad, uPlayerRad, uFastBlit;
      uniform vec2 uBlurVec, uPlayerBot, uPlayerTop;
      uniform float uTravel, uLens, uZoom, uStreak, uTilt, uGrade, uExpo, uTear, uLift;
      uniform vec3 uMoodTint;
      varying vec2 vUv;
      float grain(vec2 p, float t){
        vec3 q = fract(vec3(p.xyx) * 0.1031 + fract(t * 7.13));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z) - 0.5;
      }
      float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      // the switch: one lens, one pass. Distort, split the channels radially, then
      // smear the taps toward the centre (zoom), along y (the cut's direction) and
      // over a disc at the top/bottom of frame (tilt-shift, the island as a model)
      vec3 switchLens(vec2 dc){
        vec2 a = vec2(res.x / res.y, 1.0);
        if (uTear > 0.001) {
          float row = floor(vUv.y * 36.0), fr = floor(uTime * 24.0);
          float on = step(0.72, h1(row * 1.7 + fr * 3.1));
          dc.x += (h1(row + fr * 7.3) - 0.5) * uTear * 0.06 * on;
        }
        float r2 = dot(dc * a, dc * a);
        vec2 q0 = dc * (1.0 + uLens * r2) / (1.0 + max(uLens, 0.0) * 1.05);
        float ca = uAb * 0.014 + abs(uLens) * 0.018 + uZoom * 0.01 + 0.004 * uGrade;
        float tb = uTilt * 0.0075 * smoothstep(0.06, 0.46, abs(dc.y) + 0.25 * abs(dc.x));
        float mbMag = length(uBlurVec);
        tb *= 1.0 - clamp(mbMag * 28.0, 0.0, 0.85);
        float jit = grain(vUv * res, uTime) / 11.0;
        vec3 acc = vec3(0.0); float wsum = 0.0;
        for (int i = 0; i < 12; i++) {
          float f = clamp(float(i) / 11.0 + jit, 0.0, 1.0);
          float t = f - 0.5;
          float w = 1.0 - 1.1 * abs(t);
          float ang = float(i) * 2.39996;
          vec2 q = q0 * (1.0 - uZoom * 0.14 * f) + vec2(0.0, uStreak * 0.06 * f) + uBlurVec * t;
          q += vec2(cos(ang) / a.x, sin(ang)) * sqrt(f + 0.05) * tb;
          acc.r += texture2D(tSrc, clamp(0.5 + q * (1.0 + ca), 0.001, 0.999)).r * w;
          acc.g += texture2D(tSrc, clamp(0.5 + q, 0.001, 0.999)).g * w;
          acc.b += texture2D(tSrc, clamp(0.5 + q * (1.0 - ca), 0.001, 0.999)).b * w;
          wsum += w;
        }
        return acc / wsum;
      }
      void main(){
        vec2 dc = vUv - 0.5;
        // low-health heartbeat lens warp (subtle radial breathing pulse)
        vec2 uv = vUv;
        if (uTravel < 0.5 && uLowHp > 0.001) {
          float warp = uBeat * uLowHp * 0.024;
          uv = clamp(0.5 + dc * (1.0 - warp * (0.45 + dot(dc, dc) * 2.4)), 0.001, 0.999);
        }
        vec4 c = texture2D(tSrc, uv);
        if (uTravel > 0.5) c.rgb = switchLens(dc);
        else {
          if (dot(uBlurVec, uBlurVec) + uBlurRad * uBlurRad > 2.5e-7) {
            vec2 mb = uBlurVec + dc * uBlurRad;
            if (dot(mb, mb) > 2.5e-7) {
              // Exact live projected player capsule: 0.0 blur on the player model!
              float pMask = 1.0;
              if (uPlayerRad > 0.001) {
                vec2 asp = vec2(res.x / max(res.y, 1.0), 1.0);
                vec2 pa = (vUv - uPlayerBot) * asp, ba = (uPlayerTop - uPlayerBot) * asp;
                float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
                float d = length(pa - ba * h);
                pMask = smoothstep(uPlayerRad, uPlayerRad * 2.15, d);
              }
              mb *= pMask;
              if (dot(mb, mb) > 2.5e-7) {
                vec3 acc = c.rgb * 0.34;
                acc += texture2D(tSrc, clamp(uv + mb * 0.5, 0.001, 0.999)).rgb * 0.21;
                acc += texture2D(tSrc, clamp(uv - mb * 0.5, 0.001, 0.999)).rgb * 0.21;
                acc += texture2D(tSrc, clamp(uv + mb, 0.001, 0.999)).rgb * 0.12;
                acc += texture2D(tSrc, clamp(uv - mb, 0.001, 0.999)).rgb * 0.12;
                c.rgb = acc;
              }
            }
          }
          if (uAb > 0.001) {
            vec2 o = dc * uAb * 0.018;
            c.r = texture2D(tSrc, clamp(uv + o, 0.001, 0.999)).r;
            c.b = texture2D(tSrc, clamp(uv - o, 0.001, 0.999)).b;
          }
        }
        float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        // subtle atmospheric tint & desaturation (no screen gridlines)
        c.rgb = mix(c.rgb, c.rgb * uMoodTint, 0.35);
        c.rgb = mix(c.rgb, vec3(l) * vec3(1.0, 0.97, 0.93) * 0.8, uGrey);
        c.rgb = mix(c.rgb, vec3(l) * vec3(0.94, 0.97, 1.04), uDesat);
        float vig = max(uVig, uMoodVig);
        c.rgb *= 1.0 - vig * smoothstep(0.22, 0.92, dot(dc, dc) * 2.15);
        // low-health pulsing crimson edge vignette
        if (uLowHp > 0.001) {
          float rv = smoothstep(0.18, 0.92, dot(dc, dc) * 2.25) * uLowHp * (0.44 + 0.36 * uBeat);
          c.rgb = mix(c.rgb, vec3(0.42, 0.015, 0.015), clamp(rv, 0.0, 0.82));
        }
        if (uTravel > 0.5) {
          // the switch grade: steel-blue shadows, warm-white highlights, crushed contrast
          float gl = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
          vec3 gr = mix(vec3(0.93, 0.98, 1.05), vec3(1.02, 1.0, 0.97), smoothstep(0.15, 0.75, gl));
          vec3 cg = clamp(mix(vec3(gl), c.rgb, 0.8) * 1.12 - 0.02, 0.0, 8.0) * gr;
          c.rgb = mix(c.rgb, cg, uGrade);
          // night from altitude: open the exposure up and lift the floor so the island reads
          float lm = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
          c.rgb = c.rgb * (1.0 + uLift * mix(1.2, 0.05, smoothstep(0.04, 0.4, lm))) + vec3(0.008, 0.011, 0.018) * uLift;
          // exposure kick: highlights bloom out on each cut, not a flat white card
          c.rgb *= 1.0 + uExpo * 1.8;
          c.rgb += vec3(0.9, 0.95, 1.0) * uExpo * 0.12 * (1.0 - smoothstep(0.0, 0.9, dot(dc, dc) * 2.0));
        }
        c.rgb = mix(c.rgb, vec3(1.0, 0.97, 0.93) * 1.15, uFlash * 0.8);
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // ultra-fine native-pixel analog film grain (completely grid-free)
        if (uRetro > 0.5 && uFastBlit < 0.5) gl_FragColor.rgb += grain(gl_FragCoord.xy, uTime) * 0.02;
      }`,
    depthTest: false, depthWrite: false
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return { mat, scene, cam };
}

// crunch every texture in the scene to crisp nearest-neighbour (including human skin mapA/mapB/mapC and aoMap)
// and wire live PS1 vertex jitter + affine UV swim onto scene materials
export function crunch(root, nearest = true) {
  const seen = new Set();
  const touchTex = (t) => {
    if (!t || seen.has(t) || t.isVideoTexture) return;
    seen.add(t);
    t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
    t.minFilter = nearest ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter;
    t.anisotropy = nearest ? 1 : 4;
    t.needsUpdate = true;
  };
  root.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) {
      if (!m) continue;
      for (const k of ["map", "emissiveMap", "normalMap", "roughnessMap", "alphaMap", "aoMap"]) touchTex(m[k]);
      // human.js skin textures live on userData.u.mapA/mapB/mapC
      const u = m.userData && m.userData.u;
      if (u) {
        if (u.mapA) touchTex(u.mapA.value);
        if (u.mapB) touchTex(u.mapB.value);
        if (u.mapC) touchTex(u.mapC.value);
      }
      if (nearest && !m.userData.ps1Applied) {
        applyPS1(m, { snap: !(m.userData && m.userData.ps1NoSnap), affine: !!m.map && !o.isSkinnedMesh });
      }
    }
  });
}
