/* Authentic Indie PS1 Horror pipeline — applied directly to 3D models & textures
   with ZERO display gridlines or fullscreen Bayer crosshatch.

   - Clean full-resolution display blit (no 270p pixel lattice or 4x4 screen grid);
     post-processing handles only filmic tone-mapping, weather/horror vignette,
     chromatic fast-travel cuts, and ultra-fine native-pixel analog grain.
   - Live uniform-driven clip-space vertex jitter (uPs1Grid / uPs1Snap) and exact
     WebGL2-safe affine texture warping (vAffUv = vMapUv * w, divided by vAffW in
     fragment) applied directly to scene materials so toggling PS1 Grit updates
     immediately without reloading.
   - Texture-space PS1 posterization, ordered micro-dithering, and grime baked
     directly into 64x64 / 128x128 textures (bakePS1Canvas), plus fixed crunch()
     covering human skin uniform maps (mapA/mapB/mapC) and aoMap. */
import * as THREE from "three";

export const PS1 = { h: 270, w: 480, grit: "classic" };
export const PS1_UNIFORMS = {
  uPs1Grid: { value: new THREE.Vector2(220, 124) },
  uPs1Snap: { value: 1.0 },
  uPs1Affine: { value: 0.36 }
};

let aspectNow = 16 / 9;

export function setPs1Grit(mode = "classic", aspect = aspectNow) {
  aspectNow = aspect || aspectNow;
  PS1.grit = mode;
  if (mode === "off" || mode === false) {
    PS1_UNIFORMS.uPs1Snap.value = 0.0;
    PS1_UNIFORMS.uPs1Affine.value = 0.0;
    return;
  }
  const heavy = mode === "heavy";
  const gy = heavy ? 96 : 132;
  const gx = Math.round(gy * aspectNow);
  PS1_UNIFORMS.uPs1Grid.value.set(gx, gy);
  PS1_UNIFORMS.uPs1Snap.value = 1.0;
  PS1_UNIFORMS.uPs1Affine.value = heavy ? 0.52 : 0.32;
}

// call once at boot (and on resize) with viewport aspect
export function configure(aspect, snap = true) {
  aspectNow = aspect || 16 / 9;
  PS1.w = Math.round(PS1.h * aspectNow / 2) * 2;
  setPs1Grit(snap === false ? "off" : (typeof snap === "string" ? snap : "classic"), aspectNow);
}

// hand-written vertex shader snap helper (reads live PS1 grid scale)
export const snapGLSL = () =>
  `vec4 snap(vec4 c){if(c.w<=0.)return c;vec2 g=vec2(${Math.round(132 * aspectNow).toFixed(1)},132.);c.xy=floor(c.xy/c.w*g+.5)/g*c.w;return c;}`;

// flat ground/road/decal opt-out: no vertex snap (prevents coplanar depth tilt) + optional polygonOffset
export const flat = (offset = 0) => ({
  userData: { ps1NoSnap: true },
  ...(offset ? { polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset } : {})
});

// apply live uniform-driven vertex jitter & optional affine UV swim to any Three.js material
export function applyPS1(mat, opts = {}) {
  if (!mat || mat.userData.ps1Applied || mat.isShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial || mat.isLineBasicMaterial) return mat;
  if (mat.userData && mat.userData.ps1NoSnap && !opts.affine) return mat;
  const doSnap = opts.snap !== false && !(mat.userData && mat.userData.ps1NoSnap);
  const doAffine = !!(opts.affine && mat.map);
  if (!doSnap && !doAffine) return mat;

  mat.userData.ps1Applied = true;
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  mat.onBeforeCompile = (sh, renderer) => {
    if (prevCompile) prevCompile.call(mat, sh, renderer);
    Object.assign(sh.uniforms, PS1_UNIFORMS);
    if (doSnap) {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec2 uPs1Grid; uniform float uPs1Snap;")
        .replace("#include <project_vertex>", `#include <project_vertex>
          if (uPs1Snap > 0.5 && gl_Position.w > 0.05) {
            gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uPs1Grid + 0.5) / uPs1Grid * gl_Position.w;
          }`);
    }
    if (doAffine && sh.vertexShader.includes("#include <uv_vertex>") && sh.fragmentShader.includes("#include <map_fragment>")) {
      sh.vertexShader = sh.vertexShader
        .replace("#include <uv_pars_vertex>", "#include <uv_pars_vertex>\nvarying vec2 vPs1AffUv; varying float vPs1AffW;")
        .replace("#include <project_vertex>", `#include <project_vertex>
          #ifdef USE_MAP
            vPs1AffW = max(0.35, gl_Position.w);
            vPs1AffUv = vMapUv * vPs1AffW;
          #else
            vPs1AffW = 1.0; vPs1AffUv = vec2(0.0);
          #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <uv_pars_fragment>", "#include <uv_pars_fragment>\nuniform float uPs1Affine; varying vec2 vPs1AffUv; varying float vPs1AffW;")
        .replace("#include <map_fragment>", `
          #ifdef USE_MAP
            vec2 ps1Uv = mix(vMapUv, vPs1AffUv / max(0.001, vPs1AffW), uPs1Affine);
            vec4 sampledDiffuseColor = texture2D( map, ps1Uv );
            diffuseColor *= sampledDiffuseColor;
          #endif`);
    }
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|ps1:" + (doSnap ? "s" : "") + (doAffine ? "a" : "");
  mat.needsUpdate = true;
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
      uMoodVig: { value: 0.22 },
      uMoodTint: { value: new THREE.Color(0.96, 0.98, 1.02) }
    },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
      uniform sampler2D tSrc; uniform vec2 res;
      uniform float uTime, uGrey, uRetro, uFlash, uAb, uDesat, uVig, uMoodVig;
      uniform vec3 uMoodTint;
      varying vec2 vUv;
      float grain(vec2 p, float t){
        vec3 q = fract(vec3(p.xyx) * 0.1031 + fract(t * 7.13));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z) - 0.5;
      }
      void main(){
        vec4 c = texture2D(tSrc, vUv);
        vec2 dc = vUv - 0.5;
        if (uAb > 0.001) {
          vec2 o = dc * uAb * 0.018;
          c.r = texture2D(tSrc, vUv + o).r;
          c.b = texture2D(tSrc, vUv - o).b;
        }
        float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        // subtle atmospheric tint & desaturation (no screen gridlines)
        c.rgb = mix(c.rgb, c.rgb * uMoodTint, 0.35);
        c.rgb = mix(c.rgb, vec3(l) * vec3(1.0, 0.97, 0.93) * 0.8, uGrey);
        c.rgb = mix(c.rgb, vec3(l) * vec3(0.94, 0.97, 1.04), uDesat);
        float vig = max(uVig, uMoodVig);
        c.rgb *= 1.0 - vig * smoothstep(0.18, 0.85, dot(dc, dc) * 2.1);
        c.rgb = mix(c.rgb, vec3(1.0, 0.97, 0.93) * 1.15, uFlash * 0.8);
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // ultra-fine native-pixel analog film grain (completely grid-free)
        if (uRetro > 0.5) gl_FragColor.rgb += grain(gl_FragCoord.xy, uTime) * 0.02;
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
