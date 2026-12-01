/* The PS1 look, in one place. The game renders into a small target (270 lines,
   width to suit the screen) that is scaled up with hard pixels; every vertex in
   every material is snapped to that target's pixel grid (the wobble); textures
   are nearest-neighbour; the final image is cut to 15-bit colour with a 4x4
   ordered dither. The wobble is half a target pixel, enough to read as PS1
   without the world shaking. Flat ground layers (ground, roads, pavements, sand,
   sea) don't snap at all: a snapped corner of a huge flat triangle tilts its
   depth enough to push it through whatever lies a few centimetres above it.
   They stack with depth offsets instead. */
import * as THREE from "three";

export const PS1 = { h: 270, w: 480 };
let patched = false, snapOn = true;
// call once, before any material is built, with the screen's aspect
export function configure(aspect, snap = true) {
  PS1.w = Math.round(PS1.h * aspect / 2) * 2;
  snapOn = !!snap;
  if (patched || !snap) return; patched = true;   // the PS1 look off: no wobble
  // every built-in material: snap clip-space xy to the low-res pixel grid
  THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex + `
  #ifndef PS1_NOSNAP
  if (gl_Position.w > 0.0) { vec2 ps1g = vec2(${PS1.w.toFixed(1)}, ${PS1.h.toFixed(1)}); gl_Position.xy = floor(gl_Position.xy / gl_Position.w * ps1g + 0.5) / ps1g * gl_Position.w; }
  #endif`;
}
// the same snap for hand-written shaders
export const snapGLSL = () => snapOn ? `vec4 snap(vec4 c){if(c.w<=0.)return c;vec2 g=vec2(${PS1.w.toFixed(1)},${PS1.h.toFixed(1)});c.xy=floor(c.xy/c.w*g+.5)/g*c.w;return c;}` : `vec4 snap(vec4 c){return c;}`;
// flat ground layers: no snap, and a depth offset so they stack (lower factor = drawn over higher)
// (built-in materials drop a `defines` passed to their constructor, so the opt-out goes in at compile time;
// the depth buffer is logarithmic, so layers stack by real height gaps and the offset is only a fallback)
const noSnap = (sh) => { sh.vertexShader = "#define PS1_NOSNAP\n" + sh.vertexShader; };
export const flat = (offset = 0) => ({ onBeforeCompile: noSnap, ...(offset ? { polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset } : {}) });

// the upscale: tone map, 15-bit colour with an ordered dither, nearest-neighbour onto the screen
export function makeBlit() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, res: { value: new THREE.Vector2(PS1.w, PS1.h) }, uGrey: { value: 0 }, uRetro: { value: 1 }, uFlash: { value: 0 }, uAb: { value: 0 }, uDesat: { value: 0 }, uVig: { value: 0 } },
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `uniform sampler2D tSrc;uniform vec2 res;uniform float uGrey,uRetro,uFlash,uAb,uDesat,uVig;varying vec2 vUv;
      float bayer(vec2 p){ivec2 q=ivec2(mod(p,4.));int i=q.x+q.y*4;
        float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);return m[i]/16.-.47;}
      void main(){
        vec2 px=floor(vUv*res);vec4 c=uRetro>.5?texture2D(tSrc,(px+.5)/res):texture2D(tSrc,vUv);   // PS1: hard pixels; off: smooth
        // fast-travel cuts: the lens splits colour toward the edges, a flash, the sky drained and closed in
        vec2 dc=vUv-.5;
        if(uAb>.001){vec2 o=floor(dc*uAb*14.+.5);c.r=texture2D(tSrc,(px+o+.5)/res).r;c.b=texture2D(tSrc,(px-o+.5)/res).b;}
        float l=dot(c.rgb,vec3(.299,.587,.114));c.rgb=mix(c.rgb,vec3(l)*vec3(1.,.97,.93)*.8,uGrey);   // dying: drained to grey
        c.rgb=mix(c.rgb,vec3(l)*vec3(.94,.97,1.04),uDesat);
        c.rgb*=1.-uVig*smoothstep(.15,.75,dot(dc,dc)*2.);
        c.rgb=mix(c.rgb,vec3(1.,.97,.93)*1.15,uFlash*.8);
        gl_FragColor=vec4(c.rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if(uRetro>.5) gl_FragColor.rgb=floor(gl_FragColor.rgb*31.+bayer(px)*.95+.5)/31.;   // 15-bit colour, dithered
      }`,
    depthTest: false, depthWrite: false
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return { mat, scene, cam };
}
// every texture in the scene to nearest-neighbour (or back to smooth, with the PS1 look off)
export function crunch(root, nearest = true) {
  const seen = new Set();
  root.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) for (const k of ["map", "emissiveMap", "normalMap", "roughnessMap", "alphaMap"]) {
      const t = m[k]; if (!t || seen.has(t) || t.isVideoTexture) continue; seen.add(t);   // a video has no mip chain; a mip filter samples it black
      t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = nearest ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = nearest ? 1 : 4; t.needsUpdate = true;
    }
  });
}
