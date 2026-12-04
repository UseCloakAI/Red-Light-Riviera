# Red Light Riviera — notes for Claude

Repo for **The Vela Keys** (Cloak Studios), an open-world crime game. Older names in code/docs: *Offshore*, *Lowtide*: same game.
Shipped game = `lowtide/` only: three.js r180, vanilla ES modules, **no build, no npm, no test suite**.
Run: `cd lowtide && python3 -m http.server 8000`. Deploy: push to `main` → `.github/workflows/pages.yml` (stamps `?v=dev`, writes Ludo's `ludo.json` via `.github/scripts/ludo_manifest.py`).

**Geometry rules (z-fighting, scanner) are in `lowtide/game/CLAUDE.md`. Read them before adding or moving any surface.**

## Map
| Path | What |
|---|---|
| `lowtide/index.html` | Intro, title, main + pause menus. Loads `js/` |
| `lowtide/js/` | Front end: `intro.js` (menus), `audio.js` (all WebAudio, 126 KB), `pad.js` (controllers, DualSense), `settings.js`, `cues.js`, `scene.js` (title shader), `ludo.js` (bridge to the Ludo console) |
| `lowtide/game/` | The game, loaded from Story Mode. Entry `main.js` (renderer, loop, adaptive quality tiers). Every file opens with a `/* … */` header saying what it owns; read that before the body |
| `lowtide/game/city/` | Building kit (`build.js`), building types, district exteriors, roads |
| `lowtide/css/offshore.css` | UI styles |
| `lowtide/assets/`, `lowtide/media/`, `lowtide/fonts/` | Binary data: textures, GLB, audio, video. Not code |
| `lowtide/vendor/` | Pinned third party (three, mespeak, ngraph). Never edit, don't read |
| `lowtide/tools/` | Dev-only, not shipped: `zfight/` scanner, `carlab/`, `tv/` (bakes `media/tv`) |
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
- Low-end first (Chromebooks): quality tiers auto/low/verylow, 30 fps fallback. New per-frame work needs a cheap path.
- Shipped files must live under `lowtide/` (Pages uploads only that folder; `tools/` and `README.md` are left out of the Ludo manifest).
- Script/style URLs carry `?v=dev`; keep it on new imports so deploy stamping covers them.
