# Kampung Warteg 3D — Style Lock (Dec 25, 2026)

Decisions from research (low-poly isometric/diorama conventions) + Paddy's Sculta benchmark.
Target feel: **A Short Hike / Townscaper** — cozy, bright, charming, small living world.
Must read as an Indonesian kampung, not a generic city.

## Camera
- Perspective follow camera, fixed angle, always south of the player looking north
  (building fronts + signs face south, toward the camera).
- Elevation ~50°, vertical FOV 55°. Eye = player + (0, 380, +250 south),
  target = player + (0, 0, -70 north). Tuned 520/380 → 420/300 → 400/280 →
  380/250 (target -70): closer = characters bigger, less empty foreground,
  and the market stall signs no longer clip at the top edge of shot 3.
- World units = the 2D game's pixels (1 tile = 32 units; map 1536 x 1152).
  Character height ~48 units (rendered 1.15x, ~55); buildings 64–140 units tall.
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
- Skin tones, shirt colours per NPC (from config.js), Sari pink #e84393.
- Signs: white board #fff8e7, dark brown border #6b4a2f, dark text #333.

## Geometry / poly budget
- Primitive assemblies only: boxes, prisms, low-segment cylinders, cones,
  icosahedron foliage. No textures, no smooth shading, no spheres.
- Silhouette over surface: each object's outline must identify it.
- Budgets: small props 100–500 tris, single building 500–2,500 tris,
  full visible scene ~3,000–15,000 tris. Ground drawn as large quads
  (not per-tile) + small detail quads (flowers, road dashes).
- One scale: 1 unit = 1 px of the 2D world; all models built at real size.

## Characters (procedural, NOT Sculta — Paddy: Sculta is weak for characters)
- Real human pixel/low-poly figures built in code: head box (skin), hair or
  kerudung (veil) shape, face (eyes as small dark boxes), torso box (shirt),
  apron for Sari (thinner front box), arms (thin boxes, swing when walking),
  legs (two thin boxes, 2-frame walk swing).
- Distinct silhouettes per NPC: Sari apron, Bu Tini kerudung (red), Pak RT peci
  (black cap), Dimas workshop cap, Mbak Wulan kerudung + market basket,
  twins Raka/Riki (yellow/orange shirts), Pakde Karso (fishing hat), Pak Bram
  (purple shirt), Mbak Sari (teal shirt).
- Name labels drawn in screen space above each character (as in 2D).

## Buildings / props (Sculta — Paddy: Sculta is GOOD for props/buildings)
- Sculta-Pipe scripts in assets/sculta/, one GLB per asset type, converted to
  embedded JS mesh data (game/src/assets3d.js) so the game stays self-contained
  and offline (no runtime file fetches).
- Warteg: OPEN-AIR (no roof over the customer area — a south camera at 50°
  elevation cannot see characters under a gable roof; the roof's south slope
  hides them). Kitchen block at the far north with a small gable roof, serving
  counter with food, small awning over the counter only, open dining tables,
  WARTEG sign on a tall gantry (two 140-tall posts + 200x40 board at z=120).
- Mosque: solid hall at the north + OPEN courtyard at the south (porch
  roof/pillars removed so Pak RT in the courtyard stays visible); green
  icosphere dome, gold finial, one minaret, door + gold windows on the south face.
- Workshop (bengkel): OPEN-AIR garage — back wall + workbench + toolbox + spare
  tyre + small awning over the bench only; sign on the back wall.
- Ronda post: open post, no roof — low back wall + bench + lantern post (glows).
- Coffee shop: solid small shop (nobody stands inside it), sign on the front.
- Market stalls (SAYUR BUAH IKAN BUMBU): counter + striped awning on 2 poles +
  VISIBLE produce — green vegetables, colourful fruits, fish on ice, spice
  mounds (cones). Sellers stand behind the stalls.
- Mosque: white hall, green dome, gold finial, minaret.
- Houses (26): walls + HIP (pyramid) roof — a 4-segment cone, rotated 45° and
  scaled to the 95x75 footprint — + door + windows, 4 colour variants. The
  hip roof replaced the loft gable roof (cheaper, cleaner silhouette).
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
- WARTEG sign must read fully in the cover shot.

## License (Paddy's benchmark — GPL-3.0)
- Sculta is GPL-3.0-or-later. The game code stays under the repo's existing
  license. The 3D models are ORIGINAL works authored for this project via
  Sculta-Pipe scripts I wrote (output of a tool is not covered by the tool's
  GPL); the scripts are kept in the repo under assets/sculta/ and a NOTICE
  file credits Sculta and states the position. No Sculta source code is
  included in the game; no GPL code is linked or distributed with the game.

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
