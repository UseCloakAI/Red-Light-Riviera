# Red Light Riviera — notes for Claude

Repo for **The Vela Keys** (Cloak Studios), an open-world crime game. Older names in code/docs: *Offshore*, *Lowtide*: same game.
Shipped game = `lowtide/` only: three.js r180, vanilla ES modules, **no build, no npm, no test suite**.
Run: `cd lowtide && python3 -m http.server 8000`. Deploy: push to `main` → `.github/workflows/pages.yml` (stamps `?v=dev`, writes Ludo's `ludo.json` via `.github/scripts/ludo_manifest.py`).

## Map
| Path | What |
|---|---|
| `lowtide/index.html` | Intro, title, main + pause menus. Loads `js/` |
| `lowtide/js/` | Front end: `intro.js` (menus), `audio.js` (all WebAudio, 126 KB), `pad.js` (controllers, DualSense), `settings.js`, `cues.js`, `scene.js` (title shader), `ludo.js` (bridge to the Ludo console) |
| `lowtide/game/` | The game, loaded from Story Mode. Entry `main.js` (renderer, loop, adaptive quality tiers). Every file opens with a `/* … */` header saying what it owns; read that before the body |
| `lowtide/game/city/` | Building kit (`build.js`), building types, district exteriors, roads |
| `lowtide/lge/` | **LGE (Ludo Games Engine)**, shared with other Ludo games: render core (`render/`: Atlas texture-array batching, Scale dynamic resolution, Cull, reversed-Z Depth, Sector) and physics (`pulse/` ragdolls). Read `lge/README.md` |
| `lowtide/css/offshore.css` | UI styles |
| `lowtide/assets/`, `lowtide/media/`, `lowtide/fonts/` | Binary data: textures, GLB, audio, video. Not code |
| `lowtide/vendor/` | Pinned third party (three, mespeak, ngraph). Never edit, don't read |
| `lowtide/tools/` | Dev-only, not shipped: `zfight/` scanner, `bench/` (frame bench, draw-call census, CPU profile, shots), `carlab/`, `tv/` (bakes `media/tv`) |
| `story/` | `STORY.md` / `OFFSHORE_BIBLE.md` (story), `missions.json` (missions + ambient lines read by `game/lines.js`) |
| `tools/` | Offline asset pipelines (human, music, loading art, retarget). Each has a README |
| `archive/`, `audio-src/`, `brand-concepts/` | Old masters and concept art. Ignore unless asked |

Game systems by file: player `player.js` · cars `vehicles.js` `carphys.js` `carmodels.js` `carrender.js` `cardamage.js` · traffic `traffic.js` `nav.js` · people `peds.js` `human.js` `ps1char_*.js` `rig.js` `streetlife.js` `routines.js` · police/wanted `police.js` `drones.js` · weapons `weapons.js` `gore.js` `boom.js` · world `world.js` `sky.js` `nightlights.js` · interiors `interiors.js` `home.js` `homelife.js` · UI `hud.js` `travel.js` `debug.js` · input feel `feel.js`.

## Reading cheaply
- Big files: `interiors.js` (213 KB), `audio.js` (126 KB), `world.js`, `police.js`, `weapons.js`, `peds.js`, `streetlife.js`, `traffic.js` (65–90 KB). Grep for the symbol, then read a line range. `interiors.js` has `/* ---- name ---- */` section banners.
- `story/missions.json` (147 KB) and `story/STORY.md` (61 KB): grep, don't read whole.
- `.ignore` hides vendor, binaries and huge data JSON from Grep/Glob. Use `ls` to see them.
- `lowtide/README.md` is player/dev docs and partly stale (Offshore era). Code wins.

## Conventions
- Low-end first (Chromebooks): quality tiers auto/low/verylow, LGE Scale dynamic resolution, 30 fps fallback only after it. New per-frame work needs a cheap path.
- Draw calls are the CPU budget: a new city kit material goes in a `KIT_GROUPS` group (`city/build.js`, LGE Atlas) so it costs no extra draws; new props are plain top-level meshes so LGE Cull can drop them far away. Check with `tools/bench` (`census`) before and after.
- Shipped files must live under `lowtide/` (Pages uploads only that folder; `tools/` and `README.md` are left out of the Ludo manifest).
- Script/style URLs carry `?v=dev`; keep it on new imports so deploy stamping covers them.

## Z-fighting / clipping: never share a plane

Two visible faces on the same plane flicker (z-fight). Depth precision with the exterior camera
(near 0.2, far 2200, 24-bit depth) is ~1 mm at 10 m, ~2.7 cm at 300 m. LGE Depth (reversed-Z float depth, near 0.08)
is far better where EXT_clip_control exists, but not everywhere: keep the rules below. Interior camera near is 0.08.
Every new surface must **stand off** anything it touches, or abut it edge-to-edge without overlap.

| Where | Minimum offset | How it's enforced |
|---|---|---|
| Interiors (`game/interiors.js` `build()`) | `ZF_IN` = 3 mm | automatic guard |
| City kit (`game/city/build.js` `emit()`) | `ZF_OUT` = 4 cm | automatic guard |
| Everything else (`world.js`, `carmodels.js`, props, merged `BoxGeometry`) | ≥ 1 cm near the player, ≥ 4 cm for things seen from far | by hand |

### Interiors guard (`interiors.js`)
- Every axis-aligned face from `box()` / `quad()` goes into a plane registry with its facing side.
- `box()` grows by `ZF_IN` until none of its faces sits on a registered same-facing face; boxes raised
  off the floor (`y0 > 0.02`) get an underside face. Loose `quad()`s step off along their normal.
- Opposite-facing contact (a box standing on the floor, a cabinet against a wall) is fine and ignored.
- Room shells pass `zfSide` (floor `1`, ceiling `-1`, walls `Math.sign(ix + iz)`); trim on a wall must pass
  the same `{ zfSide }`. Use `{ zf: false }` only for faces that are deliberately inside something.
- Recipes run boxes first, then `"q"` quads, so decals always step off the furniture they sit on.

### City kit guard (`city/build.js`)
- `emit()` registers each quad (normal, offset, in-plane rect). If a new quad overlaps a coplanar
  same-facing one, the **smaller** of the two is pushed out along its normal by `ZF_OUT` (repeats until clear).
- DoubleSide buffers (`B.ds`) collide with either facing. `resetZf()` runs per kit (`makeKit`).
- Decal materials (`signs, blades, lamp, door, entry, glass, water`) use `polygonOffset` (-1, -2) as a second layer.
- Plinths (`skirt`) are outset by `ZF_OUT`; awning undersides are dropped by `ZF_OUT`.

### By hand (no guard)
- Ground decals: spread `...flat(-2)` from `ps1.js` into the material (polygonOffset) or lift ≥ 8 mm (kerb fans use `KERB + 0.008`).
- Repeated blocks in a row (quay blocks, bridge segments): alternate size so neighbours' faces never align
  (e.g. `(i % 2) * 0.08`), or butt them exactly with no overlap.
- Car parts (`carmodels.js`): stop panels 1 cm short of faces they meet; the wheel hub sticks out past the spokes.
- Transparent overlays (blood, puddles, blob shadows): `depthWrite: false` + `polygonOffset`.
- Props must not be walk-through: keep overhead props above head height (≥ 2.0 m) or outside nav cells.

### Scanner — run it after touching geometry
```bash
NODE_PATH=$(npm root -g) node lowtide/tools/zfight/run.js all /tmp/zf.json '{"int":{"perKind":3}}'
```
Modes: `ext`, `int`, `cars`, `all`. Headless Chromium (swiftshader), files served from disk, no server.
It renders ID + depth-peel buffers from many viewpoints, flags pixels whose two nearest surfaces are within
depth precision, then verifies the triangle pair is really coplanar and overlapping. Each report entry has
`px` (pixels seen), `at` (world point), `n` (normal), `a`/`b` (`file:line` where each material was made), and the
two triangles. Baseline after the Dec 2026 pass: interiors ~5 tiny pairs, cars ~30 hidden roof-joint pairs,
exterior only far-distance (≥150 m) hits beyond depth precision. Anything new and close-up is a bug.
