# Kampung Warteg 3D — Style Lock (Dec 25, 2026)

Decisions from research (low-poly isometric/diorama conventions) + Paddy's Sculta benchmark.
Target feel: **A Short Hike / Townscaper** — cozy, bright, charming, small living world.
Must read as an Indonesian kampung, not a generic city.

## Round 3 — ROBLOX STYLE (user decision Dec 25 ~13:14 WIB, "set roblox aja")
- Supersedes the Sculta look below for the hero track. Characters are
  procedural ROBLOX-style blocks (big square heads, chunky limbs, bright flat
  colours, large readable accessories) per the authoritative design file
  (desain-map-karakter-kampung-warteg.md). Hero buildings/food are real ts23d
  Roblox GLBs (game/src/assets-roblox.js, tools/roblox2js.mjs): warteg (red
  gable roof + 3D "WARTEG" letters + etalase), 4 lapaks (different tarp
  colours), pos ronda (red roof + 3D "POS RONDA" letters), 8 houses (4 wall
  tints), nasi + sayur plates on the warteg counter. Sculta stays ONLY for
  the mosque, workshop, coffee shop, trees, lamps, benches (no Roblox GLB).
- Sari WALKS in every shot — no motor/bicycle anywhere (the old "Sari must
  have a motor" instruction was WRONG per the design). Sari: yellow shirt,
  jeans, ponytail, blue apron, small rantang. NO canvas WARTEG / POS RONDA
  signs (the GLBs already carry 3D letters; the overlay boards covered Sari).
- Character height ~56 units (bigger square head 17x17x15, chunkier limbs).
- Font: Poppins SemiBold/Bold, self-hosted (game/fonts/, SIL OFL 1.1). HUD:
  bright white block chips with dark borders (ui-roblox.css style).
- Sari faces the camera (south) in all 4 hero shots (view.playerRotY = 0)
  so her face, yellow shirt, blue apron and rantang read.
- Known gaps (honest): no electric-pole row yet (lamps stand in); shot 2
  shows one house clearly, not a full row; shot 3's market stalls are out
  of frame (east); shot 4's warteg lights are out of frame.

## Camera
- Perspective follow camera, fixed angle, always south of the player looking north
  (building fronts + signs face south, toward the camera).
- Elevation ~50°, vertical FOV 55°. Eye = player + (0, 380, +250 south),
  target = player + (0, 0, -70 north). Tuned 520/380 → 420/300 → 400/280 →
  380/250 (target -70): closer = characters bigger, less empty foreground,
  and the market stall signs no longer clip at the top edge of shot 3.
- World units = the 2D game's pixels (1 tile = 32 units; map 1536 x 1152).
  Character height ~56 units (Roblox style, rendered 1.15x, ~64); buildings 64–150 units tall.
- Software 3D on the existing 2D canvas (no WebGL — reliable in headless Chrome
  for the grader's screenshots; no GPU dependency).

## Lighting
- Warm directional sun (from the south-east) + cool ambient fill.
- Flat shading: each face one colour, brightness = ambient + diffuse * max(0, N·sun).
- Light tells time: bright noon, warm dusk tint 17:00–19:30, dark blue night tint
  after 19:30; at night only emissive windows/lamps keep their warm colour
  (drawn as a glow on top of the night tint).
- Contact shadows: soft dark ellipse/quad under every character, building, tree.

## Palette (one shared palette, named colours — same family as the 2D game)
- Grass #8fae5e (light #a5c478 / dark #7a9c4e), road #c2a06b, river #4f8fb5,
  bridge #a97e50, district floors per district (warteg #b98a4e, masjid #c9b489,
  lapangan #7fae56, pasar #c98f5f, jembatan #8fae9e, ronda #a8896a, bengkel #b08a5a).
- Walls cream #f5e6c8, warteg roof #b03a2e, mosque dome #2e8b57 + gold #d4af37,
  wood #6b4a2f / #8a6d4b, foliage #4e8a3e / #3f7a34, skin #f2c89b.
- Skin tones, shirt colours per NPC (from config.js), Sari yellow #f1c40f
  (NOT pink — the pink kerudung was the old look, dropped in round 3).
- Signs: white board #fff8e7, dark brown border #6b4a2f, dark text #333.

## Geometry / poly budget
- Primitive assemblies only: boxes, prisms, low-segment cylinders, cones,
  icosahedron foliage. No textures, no smooth shading, no spheres.
- Silhouette over surface: each object's outline must identify it.
- Budgets: small props 100–500 tris, single building 500–2,500 tris,
  full visible scene ~3,000–15,000 tris. Ground drawn as large quads
  (not per-tile) + small detail quads (flowers, road dashes).
- One scale: 1 unit = 1 px of the 2D world; all models built at real size.

## Characters (procedural Roblox blocks, NOT Sculta — Paddy: Sculta is weak for characters)
- Roblox block figures built in code: BIG square head (17x17x15, skin), hair
  or kerudung (veil) shape, face (dot eyes + straight-line mouth as small
  dark boxes), chunky torso box (shirt), apron (front box, Sari blue /
  Bu Tini cream), chunky arms (swing when walking), chunky legs (2-frame
  walk swing) or a checkered sarong (Pak RT).
- Distinct silhouettes per NPC (design file): Sari yellow shirt + jeans +
  ponytail + blue apron + small rantang; Bu Tini green kebaya + sanggul +
  apron + fuller body; Pak RT white shirt + black peci + checkered sarong +
  mustache (NO gold sash); Dimas green ojek jacket + helmet IN HAND + sling
  bag; Mbak Wulan flower daster + shoulder hair + basket at her side;
  twins Raka/Riki red/blue football shirts (one reversed cap); Pakde Karso
  plain t-shirt + caping + fishing rod; Pak Bram neat shirt + loose red tie
  + folder; Oyen orange cat. Mbak Sari (coffee neighbour) keeps teal kerudung.
- Name labels drawn in screen space above each character (as in 2D).

## Buildings / props (Roblox hero objects + Sculta for the rest)
- Roblox hero objects (ts23d GLB, game/src/assets-roblox.js): warteg (red
  gable roof, 3D "WARTEG" letters on the fascia, etalase with 8 food trays,
  tables; Sari + Bu Tini stand in FRONT of it, not under the roof, so the
  south camera sees them), 4 lapaks (SAYUR green / BUAH orange / IKAN blue /
  BUMBU red tarps + visible produce), pos ronda (red roof, 3D "POS RONDA"
  letters, bench; characters stand IN FRONT of it, not under the roof),
  8 houses (Roblox house, 4 wall tints, red tile roofs, blue windows),
  nasi + sayur plates on the warteg counter. Converter:
  tools/roblox2js.mjs (node TRS, per-triangle COLOR_0, glass skipped) +
  tools/roblox-variants.mjs (awning/wall tints).
- Sculta stays for: mosque, workshop, coffee shop, trees, lamps, benches
  (assets3d.js). Sculta-Pipe scripts in assets/sculta/, one GLB per asset
  type, converted to embedded JS mesh data so the game stays self-contained
  and offline (no runtime file fetches).
- Warteg: Roblox GLB (see above) — the old Sculta open-air warteg (kitchen
  block + counter + gantry sign) is retired; the counter + food trays are
  procedural and stay, now topped with the Roblox nasi/sayur plates.
- Mosque: solid hall at the north + OPEN courtyard at the south (porch
  roof/pillars removed so Pak RT in the courtyard stays visible); green
  icosphere dome, gold finial, one minaret, door + gold windows on the south face.
- Workshop (bengkel): OPEN-AIR garage — back wall + workbench + toolbox + spare
  tyre + small awning over the bench only; sign on the back wall.
- Ronda post: Roblox GLB (see above) — the old Sculta open post (low back
  wall + bench + lantern) is retired; the lantern beside it stays (glows).
- Coffee shop: solid small shop (nobody stands inside it), sign on the front.
- Market stalls: Roblox lapaks (see above) — the old Sculta stalls (counter
  + striped awning + visible produce) are retired; the procedural produce
  baskets in front of each stall stay.
- Mosque: white hall, green dome, gold finial, minaret.
- Houses: Roblox house (see above) — the old Sculta hip-roof houses
  (4 colour variants) are retired.
- Trees: single round canopy (one icosphere) + box trunk, 2 sizes. The
  two-blob canopy was dropped for performance; one blob still reads as a
  broadleaf tree. Trunk 6-seg cylinder replaced by a box trunk.
- Motorbike: two wheels, body, seat, handlebars.
- Decor: flower beds, vegetable gardens, benches, lamps (emissive at night),
  ponds, haystacks, chicken coops.
- Ground: grass base, road strips, river plane (with shimmer streaks),
  bridge planks, district floor tints.

## Signs / text
- District signs are 3D boards (white box) on the building's south face, high
  enough to clear customers' heads; the bilingual text is overlaid in screen
  space at the board's projected position (crisp, always readable).
- WARTEG and POS RONDA have NO canvas sign — their 3D letters (part of the
  Roblox GLB) are the sign. The old overlay boards covered Sari and doubled
  the text, so they were removed in round 3.
- WARTEG letters must read fully in the cover shot.

## License (Paddy's benchmark — GPL-3.0 for Sculta; OFL 1.1 for Poppins)
- Sculta is GPL-3.0-or-later. The game code stays under the repo's existing
  license. The 3D models are ORIGINAL works authored for this project via
  Sculta-Pipe scripts I wrote (output of a tool is not covered by the tool's
  GPL); the scripts are kept in the repo under assets/sculta/ and a NOTICE
  file credits Sculta and states the position. No Sculta source code is
  included in the game; no GPL code is linked or distributed with the game.
- The Roblox GLBs (game/src/assets-roblox.js) were authored for this project
  by Paddy via ts23d and are self-made for Kampung Warteg/GenProject (free
  to use for this project, per the package README). Poppins is SIL OFL 1.1
  (game/fonts/OFL-LICENSE-NOTICE.txt; fonts may not be sold alone).

## Performance
- Software renderer, frustum-culled (bbox margin 160), painter-sorted.
- Static triangles are precomputed once (face normal + sun shade appended by
  `finalizeTris` in render3d.js) so emit() does no cross product per frame.
- Sub-pixel triangles (< 2 px² screen area) are skipped in emit().
- Measured in headless Chrome (software rendering, 1280x720): ~26 fps,
  ~10,600 draw commands/frame, ~14,700 static object tris (5,538 asset tris).
  On a real machine with GPU-accelerated canvas this runs faster; the game
  is a slow-paced management game and plays fine at this rate.
- Cook panel re-renders every 10 frames (not 30) so the "Sajikan" button
  enables promptly at the lower frame rate — a render-throttle change only,
  no game-logic change. Logic tests 31/31, playtest 20/20 (6 consecutive
  runs) stay green.
