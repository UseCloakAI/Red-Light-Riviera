/* LGE Atlas — many materials, one draw.

   Static scenery built from a kit of small tiling textures (one material each) costs one draw call per
   material per cell. On a Chromebook every draw is ~30-50 µs of CPU in three.js + the driver, so 30 kit
   materials x 10 visible cells is a whole frame gone before a pixel is shaded. LGE Atlas folds a set of
   materials that share a shader into ONE material sampling a texture ARRAY (WebGL2 sampler2DArray):
   each source texture becomes a layer, and every vertex carries its layer (attribute aLayer).

   Exact look, not an approximation:
   - Each layer is the source texture TILED to fill a layer of size lcm(widths) x lcm(heights), and the UV is
     scaled per layer by (w / W, h / H). So the texel density on screen, the repeat wrap and the mip level
     the GPU picks are the same as the original texture's, and mips (box-filtered from a periodic tile)
     match the original's repeat-wrapped mips. Nearest-neighbour stays pixel-exact.
   - Per layer: diffuse colour (vec4: rgb, a = use vertex colours), emissive colour x intensity, optional
     emissive map, and any number of extra per-layer arrays (masks) and vec4 data rows for game shaders.

   API
     const A = atlasMaterial(template, layers, { extras: { win: [...] }, data: { room: [...] }, key, patch })
       template: a MeshLambertMaterial / MeshBasicMaterial with the shared state (side, polygonOffset,
                 vertexColors true). Its map/emissiveMap are ignored.
       layers:   [{ map, emissiveMap, color, emissive, vertexColors, unlit }] (unlit: drawn like MeshBasicMaterial) — map/emissiveMap: Texture | canvas | null
                 (null map = white), color: THREE.Color | null, emissive: THREE.Color (already x intensity) | null.
       extras:   per-layer extra textures (same rules as map; null = black), sampled in GLSL as
                 lgeExtra_<name>(uv) with the same tiling.
       data:     per-layer vec4 rows, readable in GLSL as uLgeData_<name>[lgeLayer].
       patch(sh): optional, runs after LGE's own patch (game shader extras; GLSL names below).
     A.material   the material to draw with
     A.layerOf(i) the aLayer value for source i (just i)
     A.textures   the array textures (for filters: see setFilter)
     tagLayer(geometry, i) writes a constant aLayer attribute; mergeTagged(...) see below.

   GLSL available to patch(): vertex & fragment: flat int lgeLayer (vLgeLayer); vec2 vLgeUv (scaled, the one
   to sample with), vec2 vLgeRawUv (the mesh's own uv, what the original vMapUv was).
   Requires WebGL2 (every browser Ludo runs on). */
import * as THREE from "three";

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a / gcd(a, b)) * b;
const imgOf = (t) => (!t ? null : t.isTexture ? t.image : t);

/* Tile every image into a layer of W x H (rows flipped: GL rows go bottom-up, like CanvasTexture flipY). */
export function layerArray(images, { srgb = true, fill = [255, 255, 255, 255], maxSide = 512 } = {}) {
  let W = 1, H = 1;
  for (const im of images) if (im) { W = lcm(W, im.width); H = lcm(H, im.height); }
  if (W > maxSide || H > maxSide) throw new Error(`LGE Atlas: layer ${W}x${H} too large; split this group`);
  const n = images.length, data = new Uint8Array(W * H * 4 * n), scale = [];
  const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true });
  images.forEach((im, L) => {
    const o = L * W * H * 4;
    if (!im) { for (let i = 0; i < W * H; i++) data.set(fill, o + i * 4); scale.push([1, 1]); return; }
    const w = im.width, h = im.height;
    cv.width = w; cv.height = h; g.clearRect(0, 0, w, h); g.drawImage(im, 0, 0);
    const src = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < H; y++) {
      const sy = h - 1 - (y % h);
      for (let x = 0; x < W; x++) {
        const s = (sy * w + (x % w)) * 4, d = o + (y * W + x) * 4;
        data[d] = src[s]; data[d + 1] = src[s + 1]; data[d + 2] = src[s + 2]; data[d + 3] = src[s + 3];
      }
    }
    scale.push([w / W, h / H]);
  });
  const tex = new THREE.DataArrayTexture(data, W, H, n);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return { tex, scale, W, H };
}

/* Nearest (PS1 look) or linear filtering for every array texture of an atlas material. */
export function setFilter(textures, nearest) {
  for (const t of textures) {
    t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
    t.minFilter = nearest ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
  }
}

const v4 = (a) => new THREE.Vector4(a[0], a[1], a[2], a[3]);
const lin = (c, k = 1) => (c ? [c.r * k, c.g * k, c.b * k] : null);

export function atlasMaterial(template, layers, opt = {}) {
  const n = layers.length;
  const imgs = (k) => layers.map((l) => imgOf(l[k]));
  // All layers share one UV scale, so every array of a group must tile to the same W x H: build the
  // map array first, then the others with the map's dims forced by including a blank of that size.
  const maps = layerArray(imgs("map"));
  const build = (list, srgb, fill) => {
    if (!list.some(Boolean)) return null;
    // a mask/emissive must have its layer's map size (it is sampled with the map's UV)
    list.forEach((im, i) => { const m = imgOf(layers[i].map); if (im && m && (im.width !== m.width || im.height !== m.height)) throw new Error("LGE Atlas: layer " + i + " mask size differs from its map"); });
    const pad = list.map((im, i) => im || null), r = layerArray(pad, { srgb, fill });
    if (r.W !== maps.W || r.H !== maps.H) {   // fewer sizes in this list than in the maps: rebuild at map dims
      const blank = document.createElement("canvas"); blank.width = maps.W; blank.height = maps.H;
      const g = blank.getContext("2d"); g.fillStyle = `rgba(${fill.join(",")})`; g.fillRect(0, 0, maps.W, maps.H);
      return layerArray([...pad, blank], { srgb, fill }).tex;
    }
    return r.tex;
  };
  const emi = build(imgs("emissiveMap"), true, [255, 255, 255, 255]);
  const extras = {};
  for (const [k, list] of Object.entries(opt.extras || {})) extras[k] = build(list.map(imgOf), false, [0, 0, 0, 255]);

  const U = {
    uLgeMap: { value: maps.tex },
    uLgeEmi: { value: emi },
    uLgeScale: { value: maps.scale.map((s) => new THREE.Vector2(s[0], s[1])) },
    uLgeCol: { value: layers.map((l) => v4([...(lin(l.color) || [1, 1, 1]), l.vertexColors === false ? 0 : 1])) },
    uLgeEmiK: { value: layers.map((l) => v4([...(lin(l.emissive) || [0, 0, 0]), l.unlit ? 1 : 0])) }
  };
  for (const [k, t] of Object.entries(extras)) U["uLgeX_" + k] = { value: t };
  for (const [k, rows] of Object.entries(opt.data || {})) U["uLgeData_" + k] = { value: rows.map((r) => v4([r[0] || 0, r[1] || 0, r[2] || 0, r[3] || 0])) };

  const m = template;
  m.map = null; m.emissiveMap = null; m.vertexColors = true;
  if (m.emissive) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 1; }
  m.color && m.color.setRGB(1, 1, 1);
  m.userData.lgeTex = [maps.tex, emi, ...Object.values(extras)].filter(Boolean);
  m.userData.lgeAtlas = U;
  const N = String(n);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    const decl = `flat varying int vLgeLayer; varying vec2 vLgeUv; varying vec2 vLgeRawUv;
uniform vec4 uLgeCol[${N}]; uniform vec4 uLgeEmiK[${N}];` +
      Object.keys(opt.data || {}).map((k) => `uniform vec4 uLgeData_${k}[${N}];`).join("");
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aLayer; uniform vec2 uLgeScale[${N}];\n${decl}`)
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvLgeLayer = int(aLayer + .5); vLgeRawUv = uv; vLgeUv = uv * uLgeScale[vLgeLayer];")
      .replace("#include <color_vertex>", "#include <color_vertex>\n#ifdef USE_COLOR\nif (uLgeCol[vLgeLayer].a < .5) vColor = vec3(1.);\n#endif");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uLgeMap;` +
        (emi ? " uniform sampler2DArray uLgeEmi;" : "") + `\n${decl}\n#define lgeLayer vLgeLayer\n` +
        Object.keys(extras).map((k) => ` uniform sampler2DArray uLgeX_${k}; vec4 lgeExtra_${k}(vec2 uv){return texture(uLgeX_${k}, vec3(uv, float(vLgeLayer)));}`).join(""))
      .replace("#include <map_fragment>", "diffuseColor *= texture(uLgeMap, vec3(vLgeUv, float(vLgeLayer)));\ndiffuseColor.rgb *= uLgeCol[vLgeLayer].rgb;")
      .replace("#include <emissivemap_fragment>", emi
        ? "totalEmissiveRadiance = uLgeEmiK[vLgeLayer].rgb * texture(uLgeEmi, vec3(vLgeUv, float(vLgeLayer))).rgb;"
        : "totalEmissiveRadiance = uLgeEmiK[vLgeLayer].rgb;")
      // unlit layers (a MeshBasicMaterial folded in): the surface colour as is, no lighting
      .replace("#include <opaque_fragment>", "if (uLgeEmiK[vLgeLayer].a > .5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>");
    if (opt.patch) opt.patch(sh);
  };
  m.customProgramCacheKey = () => "lge-atlas:" + (opt.key || "") + ":" + n + (emi ? "e" : "") + Object.keys(extras).join(",");
  m.needsUpdate = true;
  return { material: m, textures: m.userData.lgeTex, layerOf: (i) => i, uniforms: U };
}

/* A constant aLayer attribute for a geometry drawn with an atlas material. */
export function tagLayer(geometry, layer) {
  const n = geometry.attributes.position.count, a = new Float32Array(n).fill(layer);
  geometry.setAttribute("aLayer", new THREE.BufferAttribute(a, 1));
  return geometry;
}
