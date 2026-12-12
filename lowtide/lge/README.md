# LGE (Ludo Games Engine)

Engine modules shared by Ludo games. Plain ES modules on three.js r180, no build. A Ludo game can use any of
it, or none. Built for the Ludo target: **60 FPS on a Chromebook** (Celeron/Pentium CPU, Intel UHD / Mali GPU),
where the CPU cost of each draw call and the GPU's fill rate are the walls you hit first.

`lge/index.js` exports everything; or import one file. Measure with `lowtide/tools/bench` (below).

| Module | What | Game hook (Vela Keys) |
|---|---|---|
| `render/atlas.js` | **LGE Atlas**: many materials, one draw (texture arrays) | `game/city/build.js` `kitAtlas()`, flushed in `world.js` |
| `render/scale.js` | **LGE Scale**: dynamic resolution held by GPU timing | `game/main.js` (`drs`), blit in `game/ps1.js` |
| `render/cull.js` | **LGE Cull**: sub-pixel, fogged-out and off-screen bodies skip drawing | `game/main.js` (`lgeCull`) |
| `render/depth.js` | **LGE Depth**: reversed-Z float depth, polygonOffset fixed for it | `game/main.js` (`setupDepth`) |
| `render/sector.js` | **LGE Sector**: cut island-wide meshes into cullable cells | not on in Vela Keys (measured a loss) |
| `pulse/reflex.js` | **LGE: Pulse Reflex**: procedural active ragdolls | `game/pulse.js` |
| `pulse/instinct.js` | **LGE: Pulse Instinct**: trained neural balance | `game/pulse.js` |

## Render core: the rules it follows
1. **Draw calls are the CPU budget.** ~30-50 µs each on a Chromebook between three.js and the driver. Batch by
   shader, not by texture: textures go into arrays (Atlas). Cull what can't be seen before it reaches three.
2. **Never change the look to buy speed.** Every module is pixel-exact where it is on (Atlas tiles each texture
   so texel density, wrapping and mips match; Cull only drops sub-pixel or 98%-fogged objects; Depth keeps every
   decal's offset). Checked with before/after shots from the bench.
3. **Drop pixels before frames.** Scale renders into a sub-rect of one target (no reallocation, no hitch) and
   steers by GPU time; quality steps and the 30 FPS cap come only after it hits its floor or the CPU is the slow part.
4. **Flat per-frame cost.** Cull checks a slice of objects per frame; queries allocate nothing.
5. **Fail safe.** Missing extension: standard path (no timer query → frame-time estimate; no EXT_clip_control →
   standard depth). Atlas falls back to per-material if a group can't share state.

## LGE Atlas (`render/atlas.js`)
`atlasMaterial(template, layers, { extras, data, key, patch })` → `{ material, textures, uniforms }`.
Each source texture becomes a layer of a `sampler2DArray`, **tiled** to `lcm(widths) x lcm(heights)` and sampled
with its UV scaled by `(w/W, h/H)`: same on-screen texel density, same repeat, same mip choice. Vertices carry
`aLayer`. Per layer: colour (+ whether vertex colours apply), emissive colour x intensity, emissive map, `unlit`
(a MeshBasicMaterial folded in), extra masks (`lgeExtra_<name>(uv)` in GLSL) and vec4 data rows
(`uLgeData_<name>[lgeLayer]`). `patch(shader)` runs after LGE's own patch for game shader extras (Vela Keys'
window-room raymarch reads its per-layer cells/room size from data rows).
Group materials only when they share side, polygonOffset, blending and lighting model.

## LGE Scale (`render/scale.js`)
`new DynamicRes(renderer, { min, max, budgetMs })`, `attach(rt, w, h)`, `begin()`/`end()` around the scene draw,
`frame(dtMs, cpuMs)` once a frame. Blit side: `patchSampler(fragmentShader, "tSrc")` and the uniforms
`uLgeDrs = drs.uniform`, `uLgeDrsLo = drs.lo`. GPU time from `EXT_disjoint_timer_query_webgl2` (read late, never
stalls); without it, frame time minus CPU time, and it holds still when the CPU is the slow part. Down fast and in
proportion (pixels ~ scale²), up slowly, 1/32 steps, hysteresis. `atFloor()` tells the game when it's out of room.

## LGE Cull (`render/cull.js`)
`new Cull(camera, { px: 1.5, fog })`, `addRoot(scene)` (every plain top-level object), `addBody(root, bone, r)`
(skinned/ragdolled characters: a sphere round a live bone, frustum-tested every frame, since three can't cull
skinned meshes from bind-pose bounds), `update(renderHeight)` each frame. Moves meshes to layer 31 instead of
touching `visible`, so the game's own show/hide keeps working.

## LGE Depth (`render/depth.js`)
Create the renderer with `reversedDepthBuffer: true`, then `setupDepth(renderer)` → `{ reversed, near(n), targetOptions() }`.
Float depth target + reversed-Z: near-constant relative precision to the far plane, so distant geometry stops
z-fighting and the near plane comes in from 0.2 to 0.08 (less camera clipping into walls). Flips polygonOffset for
reversed depth on the fly. Still follow the stand-off rules in the repo CLAUDE.md: precision is not an excuse to
share a plane.

## Bench (`lowtide/tools/bench`, dev only)
```bash
NODE_PATH=$(npm root -g) node lowtide/tools/bench/run.js low out.json            # frame bench: CPU ms, calls, tris, res
NODE_PATH=$(npm root -g) node lowtide/tools/bench/run.js low out.json census     # what one frame draws
PROF=40 NODE_PATH=$(npm root -g) node lowtide/tools/bench/run.js low out.json    # CPU profile, by function and file
SHOTS=/tmp/shots NODE_PATH=$(npm root -g) node lowtide/tools/bench/run.js high out.json shots   # fixed views
```
Query flags: `nodrs`, `nocull`, `noreverse`, `night`, `secs=N`. SwiftShader is a CPU GPU: compare runs, don't read
absolutes; the draw-call and triangle counts are exact.

## LGE: Pulse Reflex (`pulse/reflex.js`)
Procedural active ragdolls. Muscles drive a verlet ragdoll (Vela Keys: `game/rig.js`) so a body fights
to stay up instead of going limp:

- **Balance:** capture point over the support polygon, ankle and hip strategies, steps to catch a push,
  feet that grip with friction (they slide only when they would).
- **Falling:** brace with the hands where the body is going, tuck the head, roll; grab a car edge or rail in reach.
- **Getting up:** from front or back through a crouch; hands back to the game's clips (`risen` / `stood`).
- **Injuries:** per body part damage, fractures and bleeding; pain, blood loss, adrenaline and shock.
  Strength per limb comes from these, so a broken knee buckles, a hurt leg limps, a shot arm hangs,
  hands go to the worst wound, and the body weakens as it bleeds. Nothing is keyed to a canned reaction.
- **Water:** buoyancy plus a treading posture (`swim`).
- **Tiers:** `high` (6 bodies, 8 solver passes), `low` (3, 6), `verylow` (1, 5, no grabs/flailing/spasms),
  with a per-frame time budget; bodies past the budget or slots go passive.

API: `Reflex.setTier(t)`, `Reflex.frame()`, `new Active(ragdoll, { inj, state, dying, hard, alive })`,
`Injuries.of(owner).add(zone, damage, kind, point, pts, energy)`, `buoy`, `snapshot` / `blendIn` (handback blend).
Vela Keys glue: `game/pulse.js` (peds.js calls it). Setting: Settings > Ragdolls (LGE: Pulse Reflex / Classic).

## LGE: Pulse Instinct (`pulse/instinct.js`)
Trained neural balance brains for the same 19-point ragdoll. A small network (30 decisions a second) drives
10 muscles (waist, neck, shoulders, hips: 2 axes; elbows, knees: 1) so a hit person steps, braces and catches
themselves. Reads the same injuries (per limb strength, pain shakes, blood loss). If they settle, the game hands
straight back to the clips; if they can't stay up, the brain lets go mid-fall and Pulse Reflex takes the fall,
the ground and the get-up.

- **Model:** `instinct-light.json` (148-64-64-16, ~15 k MACs, built for Chromebooks). Plain synchronous JS,
  no ONNX Runtime download.
- **API:** `pickModel(setting)` → Promise of a `Model` (or null), `new Instinct(model, ragdoll, { injuries, onFall })`,
  `.settled`, `.standing()`, `.hurt(zone)`, `.detach()`, `injuryOf(reflexInjuries, zone)`. The ragdoll calls
  `brain.pre()` once per substep and `brain.solve(ragdoll, passes)` after its joints each solver pass.
- Training, export and checks: `tools/pulse-instinct/` (repo root, not shipped). Setting: Settings > Ragdolls
  (LGE: Pulse Instinct Light; Pulse Reflex is the default).
