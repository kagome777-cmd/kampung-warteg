// Staged screenshot scenes behind ?shot=title|market|fish|rush|festival|map|motor-dusk|ronda-night.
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
  // angle) so staged shots read bigger; charScale enlarges every person
  // relative to the buildings; bikeRotY turns the motorbike to a 3/4 angle.
  // Defaults are live-play values; each shot below overrides what it needs.
  G.camZoom = 1;
  G.charScale = 1;
  G.bikeRotY = null;
  G.parkedBike = null; // {x, z, rotY} — Sari's parked motorbike (rush,
  // ronda-night: she is on foot, bike parked beside her — Uchul: "Sari
  // harus punya motor atau sepeda").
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
    st.upgrades = ['stove', 'motor'];
    st.hasBike = true; // she owns the bike — it is parked beside the stall
    G.rush = startRush(7, st, 0);
    G.rush.left = 41;
    world.player.x = 9.5 * TILE;
    world.player.y = 20 * TILE; // just inside the stall front (z 640),
    // behind the serving counter (z 656-680) — her upper body shows above
    // the food trays instead of drowning behind the stall (Paddy audit
    // 8.5/10: "Bu Tini dan Sari hampir tenggelam di belakang counter").
    // 9.5 (not 10.5): a tree stood at (11,20) and overlapped her right
    // side in the last cover; half a tile west clears it.
    // Bu Tini beside her, also behind the counter.
    G.neighbours = G.neighbours.map((n) => (n.id === 'tini' ? { ...n, tx: 8, ty: 20 } : n));
    // Sari's motorbike parked beside the warteg (west side, on the open
    // grass) so the cover shows her WITH a vehicle, on foot serving
    // (Uchul: "Sari tanpa motor/sepeda" — she must be seen with a
    // motor/bike). West side, not east: the east spot sat half out of the
    // frame's right edge, and the counter/customers fill the east; the
    // west grass is open and the bike reads fully in frame there.
    G.parkedBike = { x: 6 * TILE, z: 21.5 * TILE, rotY: Math.PI / 4 };
    cooking.jobs = [
      { recipeId: 'soto-ayam', left: 4 },
      { recipeId: 'nasi-goreng', left: 2 },
    ];
    // Customers queue IN FRONT of the serving counter (south side, y 22-23.5),
    // facing it — an arc across the stall front, close to the camera, so
    // their upper bodies and order bubbles read. The old rows stood north
    // of / inside the stall and read as tiny heads over the roof.
    G.customers = G.rush.customers.slice(0, 5).map((c, i) => ({
      x: [7.5, 9.5, 12, 13.5, 11][i] * TILE,
      // All five in the y 22-22.5 band: the old 5th customer at y 23.5
      // sat so far south that the RUSH banner covered their lower body.
      y: [22.5, 22, 22.5, 22, 22.5][i] * TILE,
      shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i],
      short: recipeById(c.recipeId).name.split(' ')[0],
      patience: c.patience,
    }));
    // Closer camera + bigger people for the cover (Paddy audit 8.5/10:
    // "kamera lebih dekat, badan atas Bu Tini/Sari dan pelanggan terlihat").
    // 0.72 (was 0.65): at 0.65 Sari's parked bike sat half out of the
    // right edge of the frame; 0.72 pulls it fully in while the people
    // stay big and readable.
    G.camZoom = 0.72;
    G.charScale = 1.25;
    // No panel: the cover shows the living warteg — customers with their
    // order bubbles, Sari among them, the rush banner in the HUD.
    G.panel = null;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'map') {
    // Peta + rute: Sari on the bike in the morning market, far from the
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
    st.upgrades = ['motor'];
    st.hasBike = true;
    st.onBike = true;
    world.player.x = 37.5 * TILE;
    world.player.y = 20.5 * TILE; // south edge of the pasar, stalls + Wulan
    // and Bram ahead (north), road and river behind (south)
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
    // of empty grass. 0.72 (was 0.78): the market fills the frame and the
    // new produce baskets + Row A houses fill the foreground.
    G.camZoom = 0.72;
    G.charScale = 1.25;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'motor-dusk') {
    // Motor di jembatan saat senja: Sari on the bike, on the bridge over the
    // river at 18:30 — golden hour, warm dusk tint, bright enough to read
    // the crossing clearly (19:00 read too dark under the night tint).
    st.day = 2;
    st.clock = 200; // 18:30, stronger golden-hour dusk (was 18:00)
    st.coins = 2600;
    st.rep = 20;
    st.inventory = { beras: 3, telur: 2, sayur: 2, sambal: 2, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q6'];
    st.dishes = { 'nasi-goreng': 1 };
    st.upgrades = ['motor'];
    st.hasBike = true;
    st.onBike = true;
    world.player.x = 23.5 * TILE;
    world.player.y = 32.5 * TILE; // south end of the bridge deck (tiles
    // x 21-26, y 30-33): less empty deck behind her, more river and road
    // in the foreground, instead of the old centre spot where the wide
    // deck dominated the frame (Paddy audit 8.5/10).
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    // 3/4 bike angle + closer camera (Paddy audit 8.5/10: "ambil sudut
    // 3/4, motor lebih besar dan jelas, kurangi deck kosong, cahaya senja
    // diperkuat"). The bike's front points south-east, toward the camera.
    G.bikeRotY = -Math.PI / 4;
    G.camZoom = 0.72;
    G.charScale = 1.25;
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
    st.upgrades = ['motor'];
    st.hasBike = true; // she owns the bike — parked west of the post
    world.player.x = 5.5 * TILE;
    world.player.y = 31 * TILE; // inside the pos ronda district
    world.player.dir = 1;
    // Sari's motorbike parked west of the post, filling the empty left
    // half of the frame, so she is seen WITH a vehicle at the ronda too
    // (Uchul: "Sari tanpa motor/sepeda").
    G.parkedBike = { x: 3 * TILE, z: 31 * TILE, rotY: -Math.PI / 4 };
    // Pak RT stands his night watch at the ronda post, not at the mosque.
    // Right at the post (7, 29.5), central in frame and clear of the
    // dialogue panel (which now sits at the bottom) — Paddy audit 8.5/10:
    // "Sobri tidak terlihat di shot 4 padahal dialognya dari dia".
    G.neighbours = G.neighbours.map((n) => (n.id === 'sobri' ? { ...n, tx: 7, ty: 29.5 } : n));
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.camZoom = 0.8;
    G.charScale = 1.25;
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
    st.upgrades = ['motor', 'stove', 'pot', 'chairs', 'rod'];
    st.onBike = true;
    st.hasBike = true;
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
  // title: dawn over the warteg, Sari on her bike by the road.
  st.day = 1;
  st.clock = 8; // 06:30
  st.coins = 500;
  st.rep = 0;
  st.inventory = { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 };
  st.questsActive = ['q1', 'q2'];
  st.hasBike = true;
  st.onBike = true; // the motorbike shows in the cover shot
  world.player.x = 5.5 * TILE;
  world.player.y = 16.5 * TILE; // left of the title panel, by the warteg
  world.player.dir = 1;
  G.rush = null;
  G.customers = [];
  G.panel = null;
  return { screen: SCREEN_TITLE };
}

export { DISTRICTS };
