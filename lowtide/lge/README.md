# LGE (Ludo Games Engine)

Engine modules shared by Ludo games. Optional: a Ludo game can use any of it, or none.
Plain ES modules, no build. Physics lives here too.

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

- **Models:** `instinct-light.json` (148-64-64-16, ~15 k MACs: Chromebooks), `instinct-heavy.json`
  (148-256-256-256-16: stronger machines). Plain synchronous JS, no ONNX Runtime download.
- **API:** `pickModel(setting, lowEnd)` → Promise of a `Model` (or null), `new Instinct(model, ragdoll, { injuries, onFall })`,
  `.settled`, `.standing()`, `.hurt(zone)`, `.detach()`, `injuryOf(reflexInjuries, zone)`. The ragdoll calls
  `brain.pre()` once per substep and `brain.solve(ragdoll, passes)` after its joints each solver pass.
- Training, export and checks: `tools/pulse-instinct/` (repo root, not shipped). Setting: Settings > Ragdolls
  (Instinct Auto / Light / Heavy).
