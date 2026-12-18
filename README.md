# Sk8 Spl@ (Skate Splat) — Level 1 browser prototype

Retro 480×320 neon-on-black skate platformer for **Chipee Originals** ("Wear the Weird").
Vanilla JS + Canvas2D + WebAudio, no build step, no dependencies.

## Run locally

Serve the parent folder so both `/prototype/` and `/art/` resolve:

```bash
cd /workspace/sk8-splat
python3 -m http.server 8787
# open http://localhost:8787/prototype/
```

It also works with `/prototype/` itself as the web root (`prototype/art` is a symlink to `../art`;
if symlinks are not served, the game falls back to procedural art).
ES modules need HTTP, so don't open `index.html` via `file://`.

## Controls

| Action | Keyboard | Handheld bezel |
|---|---|---|
| Move / carve | Arrows or A/D | D-Pad Left/Right |
| Crouch / drop off rail or one-way ledge | Down or S | D-Pad Down |
| Ollie (hold = higher, tap = short hop) | Space, Z, Up, W | A (OLLIE), D-Pad Up |
| Throw Splat Drip | X, Shift, K | B (SPLAT) |
| Start / confirm | Enter | START |
| Pause | P, Esc | START |
| Switch skater (pause / end screens) | Tab, Backspace | SELECT |
| Restart level | R | – |
| Mute | M | MUTE |

Bezel: the BEZEL button on the shell (or the corner BEZEL button when hidden) toggles the WT32-SC01 Plus style shell.

## Gameplay

- Skate momentum, skid particles, variable-height ollie with coyote time + jump buffering.
- Ollie-splat stomps: bounce, splat particles, persistent splat decals, combo multiplier (up to x8).
- Splat Drips are throwable from the start (short cooldown, bounce along floors). `?` drip blocks give
  Drip Tokens or the **Mega-Drip**: rapid throws, double drip, extra hit. Breakable neon bricks shatter.
- Grind rails (sparks, rising score, ollie-off boost), kick ramps that launch at speed, one-way ledges.
- Enemies: Cone Creep, Slime Hop (shroom hopper), Patrol Drone (boombox). Hazards: spikes, acid pits.
- Checkpoint, timer, lives, Level 1 finish portal, score summary with Replay / Switch Skater.

## Files

```
prototype/
  index.html, style.css        canvas + optional handheld bezel
  src/game.js                  game loop (fixed 60 Hz), physics, scenes, rendering, bezel input
  src/sprites.js               art loader (Art Director manifest or default) + procedural fallback art
  src/audio.js                 WebAudio synth SFX (no audio files)
  src/font.js                  5x7 pixel font
  data/physics.json            all tuning constants, 60 Hz units
  data/level1.json             180x20 tilemap (16x16 tiles) + entities/pickups/portal
  data/gen_level1.mjs          regenerates level1.json (node data/gen_level1.mjs)
  data/sprites.json            default sprite manifest (procedural layout)
  screenshots/                 title.png, gameplay.png
```

## Art drop-in contract (`/workspace/sk8-splat/art/`)

At boot the game fetches `../art/manifest.json`, then `./art/manifest.json`. It understands the
Game Art Director manifest (`assets` keyed by file name, `dropInSheets`) and uses:

- `tileset.png` 128×96, 16×16 tiles (named tiles from manifest)
- `squatch.png`, `dead_shift.png`, `alien.png` 768×48 strips, 16 frames of 48×48 (Art v2; 32×32 strips also work). Frame size and the manifest `anchor` (bottom-centre, e.g. {x:24, y:47}) drive placement: the skater is centred on the hitbox with its anchor row planted on the ground/rail. Title cards and the end screen scale the skater to fit.
- `enemies.png` 72×72, 24×24 (row 0 cone_creep, row 1 slime_hop, row 2 cop_drone)
- `items_fx.png` 64×64, 16×16
- `bg_layer0_sky.png`, `bg_layer1_skyline.png`, `bg_layer2_skatepark.png` (parallax 0, 0.25, 0.5)
- Per-character parallax (v4): `manifest.json` → `backgrounds_by_character.{squatch,dead_shift,alien}.layer0..2` = `{file, scroll_factor}` (0.1 / 0.35 / 0.65). All 9 background PNGs are preloaded; the Title screen preview and Level 1 use the selected skater's set. If `backgrounds_by_character` is missing, the top-level `parallax` list is used. `window.SK8.sprites.backgrounds` shows which set each skater got.
- `logo_sk8_splat.png` 192×64, `hud_ui.png`

Any sheet that is missing falls back to procedural neon-on-black art, so the game always runs.
`window.SK8.sprites` reports which sheets came from the art pack.

## Level format (`data/level1.json`)

Rows are strings, one char per tile. `tileLegend` / `railLegend` map chars to ids and collision flags.
Layers: `tiles`, `rails`, `entities` (enemies + checkpoint), `pickups`, `blocks` (? contents), `portal`.
Entity x,y are tile coordinates; y is the tile the object stands in.

| char | tile |
|---|---|
| `.` | empty |
| `#` `=` | ground top / ground fill |
| `B` | breakable brick |
| `?` `U` | drip block / used block |
| `X` | hard block |
| `-` | one-way neon ledge |
| `/` `\` | kick ramp rising right / left |
| `^` | spikes |
| `~` | acid |
| rails: `[` `=` `]` | rail start / mid / end |

## ESP32-S3 porting notes (WT32-SC01 Plus, 480×320)

- Logic runs on a fixed 60 Hz step; all speeds in `physics.json` are px/frame.
- Level, physics and sprite layout are plain JSON, easy to convert to C arrays / headers for
  PixelRoot32 (C++) or Lua tables for pinyol.
- Tile collision is grid based (solid / one-way / ramp / hazard flags), no floating geometry.
- Art is palette-locked RGB565-exact by the Art Director, so sheets convert directly to RGB565.
- SFX are simple square/triangle/noise sweeps that map to a small NES-style synth.

## OG arcade high scores & name entry

- Top 8 leaderboard persisted in `localStorage` (`sk8_splat_highscores_v1`), pre-seeded with CHPE / SQCH / SHFT / ALEN / DRIP. Each entry: `name` (up to 6 A-Z / 0-9), `skater`, `score`, `cleared`.
- After Level Clear or Game Over, a score above 0 that makes the Top 8 opens the arcade name-entry screen: type A-Z / 0-9, Up/Down spin the letter, Left/Right move slot, Backspace / B back, Enter / Space / A / START save. The new row is highlighted `<NEW` in the HIGH SCORES table.
- HUD shows `HI` next to `SCORE`. Title screen: `H` or SELECT flips to the HIGH SCORES table.

## Screen modes: 480x320 | Round 466x466

- `V` or the `SCREEN:` button toggles modes (remembered in `localStorage`; `?screen=round` forces round).
- 480x320: landscape handheld layout (unchanged).
- Round 466x466: the live view is clipped to a circle with a glowing neon ring and drips, the camera centres on the skater, the view is lifted so the ground sits near the middle, a compact HUD sits inside the top arc, and circular touch controls sit on the sides.
- Backgrounds: Game Art Director v6 brightened / rich-detail pass on all 9 parallax background PNGs.
