// Staged screenshot scenes behind ?shot=title|market|fish|rush|festival|map|bridge-dusk|ronda-night.
// Each one sets the real game state (day, clock, stock, quests, rush customers) and
// places Sari where a real player would be, so the frame is what a genuine
// game looks like at that moment — the same seed always gives the same frame.
import { TILE, DISTRICTS } from './config.js';
import { startRush } from './cooking.js';
import { startFishing } from './fishing.js';
import { recipeById } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/**
 * Stage the named scene on the live game object G (see main.js) and return
 * the screen to draw. Unknown names stage the title.
 */
export function stageShot(name, G) {
  const { world, cooking } = G;
  const st = world.state;
  // Per-shot camera: camZoom < 1 moves the follow camera closer (same
  // angle) so staged shots read bigger; charScale is LOCKED at 1 — the
  // character scale lives in render.js PERSON_SCALE (1.7u) and must NOT
  // be enlarged in shots for readability (gomen Dec 25 ~14:41 WIB).
  // bikeRotY turns the motorbike to a 3/4 angle.
  // Defaults are live-play values; each shot below overrides what it needs.
  G.camZoom = 1;
  G.charScale = 1;
  G.bikeRotY = null;
  G.playerRotY = null; // staged shots set 0 (face south, toward camera)
  G.camPitch = 50; // hero shots set 35 (3/4); live play is 50
  G.camSide = 0; // hero shots set 70 (gentle 3/4); live play is 0
  G.walkPhase = null; // bridge-dusk sets 1.1 (mid-stride walk pose)
  G.parkedBike = null; // {x, z, rotY} — no longer staged anywhere: Sari
  // walks in every shot (design), so no shot parks a bike beside her.
  if (name === 'market') {
    st.day = 1;
    st.clock = 32; // 08:00, morning market
    st.coins = 1250;
    st.rep = 8;
    st.inventory = { beras: 3, telur: 4, sayur: 5, sambal: 2, gula: 2, ayam: 1, kopi: 2, teh: 2 };
    st.questsActive = ['q2', 'q3'];
    st.dishes = { 'nasi-goreng': 2 };
    world.player.x = 36.5 * TILE;
    world.player.y = 18.5 * TILE;
    world.player.dir = -1;
    G.nearNeighbour = 'wulan';
    G.panel = 'shop';
    G.rush = null;
    G.customers = [];
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fish') {
    st.day = 1;
    st.clock = 48; // 09:00, morning light on the river
    st.coins = 900;
    st.rep = 6;
    st.inventory = { beras: 2, telur: 2, sayur: 2, sambal: 1, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q2'];
    st.dishes = { 'nasi-goreng': 1 };
    world.player.x = 23.5 * TILE;
    world.player.y = 29.5 * TILE;
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    // A live fishing round, staged mid-swing so the bar reads at a glance.
    startFishing(G.fishing, 'lele', false);
    G.fishing.pos = 0.42;
    G.fishing.zoneAt = 0.55;
    G.nearNeighbour = 'karso';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'rush') {
    st.day = 2;
    st.clock = 96; // 12:00, lunch rush
    st.coins = 3420;
    st.rep = 24;
    st.inventory = { beras: 4, telur: 3, sayur: 3, sambal: 2, ayam: 2, mie: 2, gula: 2, kopi: 1 };
    st.dishes = { 'nasi-goreng': 3, 'ayam-goreng': 2, 'mie-goreng': 2, 'es-teh': 2 };
    st.questsActive = ['q7', 'q8'];
    st.upgrades = ['stove'];
    G.rush = startRush(7, st, 0);
    G.rush.left = 41;
    world.player.x = 14.5 * TILE;
    world.player.y = 21.5 * TILE; // east end of the serving counter, in
    // front of it (not behind) — her face, yellow shirt, blue apron and
    // rantang read at 3/4, clear of the queue and the raised etalase.
    // 14.5 (not 9.5): the old spot hid her behind Bu Tini and the
    // counter; the east end is open and the warteg + mosque sit behind.
    // Bu Tini at the counter's FAR EAST end (16, 21), beside Sari and
    // clear of the queue — the old spot (8, 20) hid her behind the sign
    // and the customers, and (14, 20) hid her behind Sari (only 16px
    // apart in x, Sari closer to the camera). At (16, 21) she stands
    // east of Sari, south of the Row D house, her green kebaya + sanggul
    // + apron reading against the grass. (Paddy audit 9.5/10 point 2).
    G.neighbours = G.neighbours.map((n) => (n.id === 'tini' ? { ...n, tx: 16, ty: 21 } : n));
    // Sari is ON FOOT at the warteg (design: she walks, no motor/bicycle
    // in any shot — the old parked bike beside the stall is removed).
    cooking.jobs = [
      { recipeId: 'soto-ayam', left: 4 },
      { recipeId: 'nasi-goreng', left: 2 },
    ];
    // Customers queue IN FRONT of the serving counter (south side), facing
    // it — ONE STRAIGHT, EVENLY-SPACED ROW, not an arc or a random crowd
    // (gomen Dec 25 ~14:43 WIB: "bikin pelanggannya antre" + "yang rapi").
    // All five at the same y (22.25) and 1.5 tiles apart in x, so the
    // queue reads as a neat line with a clear sightline to the raised
    // etalase at the east end; nobody covers Bu Tini or the food.
    G.customers = G.rush.customers.slice(0, 5).map((c, i) => ({
      x: [7.5, 9, 10.5, 12, 13][i] * TILE,
      y: 22.25 * TILE,
      shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i],
      short: recipeById(c.recipeId).name.split(' ')[0],
      patience: c.patience,
    }));
    // Closer camera + bigger people for the cover (Paddy audit 8.5/10:
    // "kamera lebih dekat, badan atas Bu Tini/Sari dan pelanggan terlihat").
    // 0.78 (was 0.72): the wider frame keeps the warteg + mosque in shot
    // now the camera centres on Sari at the counter's east end.
    G.camZoom = 0.60; // closer for 1.7u readability (gomen scale fix): char ~86px, ratio vs house still <0.7
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.9; // Sari at 3/4 (face + left side toward camera) —
    // face, ponytail, blue apron, jeans and rantang read, not just a
    // block head from above (Paddy audit 9/10 point 1).
    G.camPitch = 35; // 3/4 camera (was 50° top-down). NOTE: 26° was tried
    // and reverted — it put the sky in frame and hid the warteg building
    // entirely, leaving the WARTEG sign floating; the mosque stays hidden
    // behind the warteg roof from any south camera (see report).
    G.camSide = 70; // gentle 3/4 from the south-east
    // No panel: the cover shows the living warteg — customers with their
    // order bubbles, Sari among them, the rush banner in the HUD.
    G.panel = null;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'map') {
    // Peta + rute: Sari ON FOOT in the morning market, far from the
    // warteg, so the minimap's dashed route line runs right across the map.
    // Moved here from the football field (Paddy audit 8/10: the field shot
    // was empty grass with stark white lines) — the pasar is dense with
    // stalls, sellers and goods, and the route to the warteg stays long.
    st.day = 2;
    st.clock = 56; // 09:30, morning light
    st.coins = 1800;
    st.rep = 12;
    st.inventory = { beras: 2, telur: 2, sayur: 2, sambal: 1, gula: 1 };
    st.questsActive = ['q4'];
    st.dishes = { 'tempe-orek': 1 };
    world.player.x = 40 * TILE;
    world.player.y = 19.5 * TILE; // south edge of the pasar, stalls + Wulan
    // and Bram ahead (north), road and river behind (south). 40 (was
    // 38): two tiles east, so the Row C house row shifts right into the
    // frame whole — at 38 the westernmost house roof was cut at the left
    // edge (Paddy audit 9.5/10 point 1). Sari stands between the IKAN
    // and BUMBU stalls, still centred in the market.
    world.player.dir = -1;
    // Wulan and Bram stand IN FRONT of their stalls (south side), not
    // behind the awnings where only their name tags showed (Paddy audit
    // 8.5/10: "Wulan dan Bram sembunyi di belakang lapak"). SAYUR stall is
    // at x 1104, BUMBU at x 1392; both sellers stand at z 640, just south
    // of the stall fronts.
    G.neighbours = G.neighbours.map((n) => {
      if (n.id === 'wulan') return { ...n, tx: 34, ty: 19.5 };
      if (n.id === 'bram') return { ...n, tx: 43, ty: 19.5 };
      return n;
    });
    G.rush = null;
    G.customers = [];
    G.panel = null;
    // Tighter crop on the market (Paddy audit 8.5/10: "foreground masih
    // kosong") — the bottom of the frame shows the road and stalls instead
    // of empty grass. 0.85 (was 0.70): pulled back so all three Row N
    // houses (x=25-29, facing south toward the market street) come whole
    // into the upper frame — at 0.70 their roofs were cut off at the top
    // edge, at 0.80 the westernmost roof still grazed the left edge
    // (Paddy audit 9.5/10 point 1). The old Row A rooftops no longer fill
    // the foreground, so the wider view costs nothing.
    G.camZoom = 0.75; // pulled back (was 0.65): Row N roof peaks were cut by the top frame edge; char ~69px still reads, ratio vs Row N still <0.7
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.9; // Sari at 3/4 — her face, yellow shirt, blue
    // apron and rantang read (Paddy audit 9/10 point 1).
    G.camPitch = 35; // 3/4 camera (was 50° top-down)
    G.camSide = 220; // 3/4 from the south-east, angled well west so the
    // Row N east-west row (facing south toward the market street) reads
    // side-by-side across the left of frame, whole — at 180 the
    // westernmost house roof still grazed the left edge (Paddy audit
    // 9.5/10 point 1).
    return { screen: SCREEN_PLAY };
  }
  if (name === 'bridge-dusk') {
    // Sari WALKING across the bridge at dusk (design: she walks, no motor
    // or bicycle in any shot — the old motor-dusk shot had her riding; the
    // mandatory defect in Paddy's revised 8.5/10 audit). She is mid-bridge
    // at 18:30, golden hour, heading north toward Pakde Karso, who fishes
    // just past the north end — warm dusk tint, bright enough to read the
    // crossing clearly (19:00 read too dark under the night tint).
    st.day = 2;
    st.clock = 200; // 18:30, stronger golden-hour dusk (was 18:00)
    st.coins = 2600;
    st.rep = 20;
    st.inventory = { beras: 3, telur: 2, sayur: 2, sambal: 2, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q6'];
    st.dishes = { 'nasi-goreng': 1 };
    world.player.x = 24 * TILE;
    world.player.y = 31.5 * TILE; // mid-bridge (tiles x 21-26, y 30-33):
    // river and the rowboat to the west, market stalls to the east, Karso
    // ahead at the north end — the deck is a crossing, not an empty slab.
    // 24 (was 23.5): the centre of the new narrow Roblox bridge deck
    // (x 738..798), so she walks down its middle, not at its west edge.
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.camZoom = 0.60; // closer for 1.7u readability (gomen scale fix) // pulled back (was 0.72): the narrow bridge + Karso
    // at the north end + the riverbanks all read instead of the deck
    // filling the frame diagonally and cutting off at the bottom.
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.5; // Sari at 3/4 facing the camera — her face (both
    // eyes), ponytail, blue apron and rantang read at dusk (Paddy audit
    // 9.5/10 point 3: at 0.9 she read from above/behind, face + walk
    // pose unreadable; 0.5 is the ronda-night angle, which reads well).
    G.walkPhase = 1.1; // mid-stride: legs split, walk pose reads
    G.camPitch = 35; // 3/4 camera (was 50° top-down)
    G.camSide = 70; // gentle 3/4 from the south-east
    // Minimap to the BOTTOM-LEFT for this shot only (Paddy audit 9.5/10
    // point 3: at top-right it covered the SAYUR/BUAH signs and Wulan's
    // label). The bottom-left foreground is empty grass/dirt path.
    G.minimapCorner = 'bl';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'ronda-night') {
    // Dialog di pos ronda malam: Sari at the ronda post at 20:00 with Pak RT
    // Haji Sobri beside her; main.js opens the real dialogue panel for him.
    st.day = 2;
    st.clock = 224; // 20:00, night
    st.coins = 2100;
    st.rep = 16;
    st.inventory = { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 };
    st.questsActive = ['q3']; // Antar ke Pos Ronda, giver sobri
    st.dishes = { 'telur-balado': 2 };
    world.player.x = 5 * TILE;
    world.player.y = 31.5 * TILE; // just SOUTH of the ronda post (the post
    // spans y 28.5-31.5 at scale 24) — Sari stands in front of it, visible
    // to the south camera, not under its roof where she was hidden.
    // 5 (was 5.5) and 31.5 (was 32.5): both a tile north, so Sari and
    // Sobri stand clear of the (now smaller) dialogue panel — their
    // peci, sarong and Sari's apron read (Paddy audit 9/10 point 5).
    world.player.dir = 1;
    // Sari is ON FOOT at the ronda post (design: she walks, no motor or
    // bicycle in any shot — the old parked bike west of the post is gone).
    // Pak RT stands his night watch IN FRONT of the ronda post (8, 31.5),
    // not under its roof — the roof hid him from the south camera.
    // Right at the post, central in frame and clear of the dialogue panel
    // (which now sits at the bottom) — Paddy audit 8.5/10: "Sobri tidak
    // terlihat di shot 4 padahal dialognya dari dia". 8 (was 7): a tile
    // east, so he stands BESIDE the POS RONDA sign instead of behind it
    // (the canvas sign covered his chest).
    G.neighbours = G.neighbours.map((n) => (n.id === 'sobri' ? { ...n, tx: 8, ty: 31.5 } : n));
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.camZoom = 0.62; // closer for 1.7u readability (gomen scale fix)
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.5; // Sari at 3/4 — face and blue apron read.
    G.camPitch = 35; // 3/4 camera (was 50° top-down)
    G.camSide = 70; // gentle 3/4 from the south-east
    return { screen: SCREEN_PLAY };
  }
  if (name === 'festival') {
    st.day = 3;
    st.clock = 200; // 18:30, festival night
    st.coins = 8750;
    st.rep = 62;
    st.inventory = { beras: 2, telur: 2, lele: 2, sambal: 2 };
    st.dishes = { 'ikan-bakar': 2, 'gado-gado': 3 };
    st.questsDone = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11'];
    st.questsActive = ['q12'];
    st.upgrades = ['stove', 'pot', 'chairs', 'rod'];
    st.festivalDone = true;
    world.player.x = 36.5 * TILE;
    world.player.y = 8.5 * TILE;
    world.player.dir = 1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.festivalCrowd = true;
    return { screen: SCREEN_PLAY };
  }
  // title: dawn over the warteg, Sari on foot by the road.
  st.day = 1;
  st.clock = 8; // 06:30
  st.coins = 500;
  st.rep = 0;
  st.inventory = { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 };
  st.questsActive = ['q1', 'q2'];
  world.player.x = 5.5 * TILE;
  world.player.y = 16.5 * TILE; // left of the title panel, by the warteg
  world.player.dir = 1;
  G.rush = null;
  G.customers = [];
  G.panel = null;
  return { screen: SCREEN_TITLE };
}

export { DISTRICTS };
