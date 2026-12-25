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
    world.player.x = 10.5 * TILE;
    world.player.y = 17.5 * TILE; // one tile lower than round 2 so Sari's
    // name clears the WARTEG sign board (the sign sits at world y 460-496
    // and Sari's name hangs 37px above her feet).
    cooking.jobs = [
      { recipeId: 'soto-ayam', left: 4 },
      { recipeId: 'nasi-goreng', left: 2 },
    ];
    // Row 1 queues above the sign; row 2 stands below it (y 17.5) with its
    // bubbles clear of the sign board, and clear of Bu Tini at (8, 17) —
    // row 2 uses x 12 / 14.5 instead of the old 8.5 / 11. Row 1's x values
    // keep every body clear of the WARTEG sign text (world x 315-357):
    // the old middle customer at x 11 stood on "TEG", so row 1 is now
    // x 8 / 12.5 / 14.5.
    G.customers = G.rush.customers.slice(0, 5).map((c, i) => ({
      x: [8, 12.5, 14.5, 12, 14.5][i] * TILE,
      y: [14.5, 14.5, 14.5, 17.5, 17.5][i] * TILE,
      shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i],
      short: recipeById(c.recipeId).name.split(' ')[0].slice(0, 4),
      patience: c.patience,
    }));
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
    G.rush = null;
    G.customers = [];
    G.panel = null;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'motor-dusk') {
    // Motor di jembatan saat senja: Sari on the bike, on the bridge over the
    // river at 18:00 — golden hour, warm dusk tint, bright enough to read
    // the crossing clearly (19:00 read too dark under the night tint).
    st.day = 2;
    st.clock = 192; // 18:00, golden-hour dusk
    st.coins = 2600;
    st.rep = 20;
    st.inventory = { beras: 3, telur: 2, sayur: 2, sambal: 2, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q6'];
    st.dishes = { 'nasi-goreng': 1 };
    st.upgrades = ['motor'];
    st.hasBike = true;
    st.onBike = true;
    world.player.x = 23.5 * TILE;
    world.player.y = 31.5 * TILE; // centre of the bridge (tiles x 21-26,
    // y 30-33): the bike sits fully on the deck with river on both sides,
    // instead of the old west-end spot where it read as "no motor"
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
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
    world.player.x = 5.5 * TILE;
    world.player.y = 31 * TILE; // inside the pos ronda district
    world.player.dir = 1;
    // Pak RT stands his night watch at the ronda post, not at the mosque.
    // Kept a few tiles from Sari so both figures read under the dialogue panel.
    G.neighbours = G.neighbours.map((n) => (n.id === 'sobri' ? { ...n, tx: 8, ty: 28.5 } : n));
    G.rush = null;
    G.customers = [];
    G.panel = null;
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
