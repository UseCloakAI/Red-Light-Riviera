# Red Light Riviera — notes for Claude

The game lives in `lowtide/` (three.js, no build step; `lowtide/game/` is the source).

## Z-fighting / clipping: never share a plane

Two visible faces on the same plane flicker (z-fight). Depth precision with the exterior camera
(near 0.2, far 2200, 24-bit depth) is ~1 mm at 10 m, ~2.7 cm at 300 m. Interior camera near is 0.08.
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
