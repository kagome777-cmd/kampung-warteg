# ASSETS — Kampung Warteg (pixel-asset rebuild)

One locked style: **16px grid top-down pixel art**. All sprites are 16px-based,
one consistent tile/sprite size, one harmonious palette (the Kampung-31 palette
in `tools/build-pixel-assets.py`). The game is rendered into an offscreen
buffer of canvas/2 and upscaled exactly 2x with smoothing off.

## Pack sprites used (copied into `game/assets/pixel/`)

### Farm RPG FREE 16x16 — Tiny Asset Pack — Maeve
- Source: `maevedevs.itch.io/farm-rpg` (KantorAI/Aset/Pixel)
- License: free for commercial and non-commercial use; modify OK; **no resale
  or redistribution as a standalone pack**; no crypto/NFT; no AI training.
- Used: the farmer character sheet (base for Sari), the two farmhouses, maple
  trees, spring-crop sprites (market goods), grass tiles.
- Files: `chars/sari.png`, `house_farm1.png`, `house_farm2.png`,
  `tree_big.png`, `tree_med.png`, `tree_bush.png`, `tree_sprout.png`,
  `crops/*`, `tiles.png` (grass tiles).

### Legacy Collection / TinyRPG — Luis Zuno (Ansimuz)
- Source: `KantorAI/Aset/Pixel/Legacy Collection` (`public-license.pdf`)
- License: **CC0** — no restrictions, no attribution required.
- Used: the three human character sheets (Guy, PirateGirl, Blond_kid) as the
  base for all 9 neighbours + 5 rush customers (palette-remapped per NPC),
  and the top-down town house.
- Files: `chars/tini,sobri,dimas,wulan,raka,riki,karso,bram,sari2,cust1-5.png`,
  `house_town.png`.

### Pixel Art Top Down — Basic v1.2.3 — Cainos
- Source: Unity Asset Store (KantorAI/Aset/Pixel)
- License: Unity Asset Store EULA — use in games (including commercial) OK;
  **do not redistribute the raw asset files as a standalone pack**.
- Used: grass + stone-paver + stone-slab tiles, chest, barrel, clay pot/vase,
  wooden signposts, wooden doors, rocks, small bushes.
- Files: `tiles.png` (paver/floor), `props/*`, `tree_cainos_bush.png`,
  `tree_cainos_small.png`.

### Tiny Swords (Free Pack) / (Update 010) — Pixel Frog
- **EXCLUDED.** Medieval/RTS theme, 64px grid (inconsistent with the 16px
  lock), and a no-redistribution licence. No Tiny Swords asset is in this game.

## New art drawn in the pack style (not pack sprites)

No pack contains a warteg, a mosque, market stalls, a ronda post, a bengkel,
a bridge, a motorbike, or a fish — so those were drawn new in the same 16px
grid + pack palette, so the style stays cohesive. They are original art for
this game, built with the `tools/build-pixel-assets.py` script:
`buildings/warteg.png` (Farm house + striped awning + food counter),
`buildings/mosque.png` (white hall + green dome + minaret),
`buildings/stall_sayur.png`, `stall_buah.png`, `stall_ikan.png`,
`stall_bumbu.png` (posts + striped awning + table + goods),
`buildings/ronda.png`, `buildings/bengkel.png` (Farm house2 + barrel + chest),
`buildings/bridge.png`, `motorbike.png`, `fish.png`,
`house_small0-3.png` (scattered houses), `tiles.png` (plank + dirt tiles).

Headgear (hijab, peci, cap, straw hat) is achieved by recolouring the base
characters' hair region, not by new overlay art.

## Licence note

All pack assets are used **as part of this game only**, not redistributed as
a standalone asset pack. Credit to Maeve, Luis Zuno (Ansimuz) and Cainos is
given here and in `game/assets/pixel/manifest.json`. The build script
(`tools/build-pixel-assets.py`) records every file's source; the original
packs live in the Kantor AI Aset folder and are not modified.
