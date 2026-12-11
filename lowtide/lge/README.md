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

## LGE: Pulse Instinct
Trained neural ragdoll controller (separate work). Same body and injuries; swaps the controller.
