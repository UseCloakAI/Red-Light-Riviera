/* LGE (Ludo Games Engine): one import for a Ludo game.
     import * as LGE from "../lge/index.js?v=dev";
   Modules are plain ES modules with no build; import a single file instead when only one part is needed
   (the game's import map must provide "three"). See lge/README.md. */
export const VERSION = "1.0.0";
export { atlasMaterial, layerArray, setFilter, tagLayer } from "./render/atlas.js?v=dev";
export { DynamicRes, patchSampler, drsGLSL } from "./render/scale.js?v=dev";
export { Cull, LGE_CULLED, eligible } from "./render/cull.js?v=dev";
export { setupDepth } from "./render/depth.js?v=dev";
export { sectorize } from "./render/sector.js?v=dev";
