// The kampung itself: a deterministic tile map (roads, river, buildings, trees),
// the player, the neighbours, and the run state (day, clock, coins, reputation,
// inventory, quests, upgrades). No DOM here — render.js draws this state.
import {
  TILE, MAP_W, MAP_H, DAY_SECONDS, DAY_START_HOUR, DAY_END_HOUR,
  DISTRICTS, RIVER, NEIGHBOURS, RECIPES, SAVE_KEY,
} from './config.js';
import { createRandom, intBetween } from './random.js';

// Tile kinds.
export const T_GRASS = 0;
export const T_ROAD = 1;
export const T_WATER = 2;
export const T_BRIDGE = 3;
export const T_FLOOR = 4; // inside a building / stall ground
export const T_WALL = 5;

export function districtAt(tx, ty) {
  for (const d of DISTRICTS) {
    if (tx >= d.x && tx < d.x + d.w && ty >= d.y && ty < d.y + d.h) return d;
  }
  return null;
}

/** Build the tile map for a seed. Roads link the districts; the river runs south. */
export function buildMap(seed) {
  const rnd = createRandom(seed);
  const tiles = new Uint8Array(MAP_W * MAP_H);
  const trees = [];
  const houses = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      let t = T_GRASS;
      if (y >= RIVER.y0 && y <= RIVER.y1) t = T_WATER;
      const d = districtAt(x, y);
      if (d) t = T_FLOOR;
      tiles[y * MAP_W + x] = t;
    }
  }
  // Bridge across the river.
  for (let x = RIVER.bridgeX0; x <= RIVER.bridgeX1; x++) {
    for (let y = RIVER.y0; y <= RIVER.y1; y++) tiles[y * MAP_W + x] = T_BRIDGE;
  }
  // Roads: a main east-west road (y=24) and north-south roads (x=15, x=31),
  // plus short spurs into each district centre. A road never paves over the
  // river or the bridge — the bridge stays the only crossing.
  const road = (x, y) => {
    const t = tiles[y * MAP_W + x];
    if (t !== T_WATER && t !== T_BRIDGE) tiles[y * MAP_W + x] = T_ROAD;
  };
  for (let x = 2; x < MAP_W - 2; x++) road(x, 24);
  for (let y = 2; y < MAP_H - 2; y++) { road(15, y); road(31, y); }
  for (const d of DISTRICTS) {
    const cx = d.x + Math.floor(d.w / 2);
    const cy = d.y + Math.floor(d.h / 2);
    for (let x = Math.min(cx, 15); x <= Math.max(cx, 15); x++) road(x, cy);
    for (let y = Math.min(cy, 24); y <= Math.max(cy, 24); y++) road(cx, y);
  }
  // Houses in rows facing the roads (Paddy design spec: "rumah berderet
  // menghadap jalan/gang", scale locked: character 1.7 units, house 6-8
  // units wide, roof 4.5 units high — the 1.5x render scale puts the roof
  // at ~4.4 units against a 1.7-unit character). The rows run along the
  // north-south roads (x=31 west side, x=15 both sides) and the far-east
  // stretch of the main east-west road (y=24 south side).
  // the same every run. A plot is placed only if its 2x2 block is plain
  // grass outside every district — if a plot ever fails, it is skipped.
  // REVISED: the y=24 rows in front of the warteg sat right in the cover
  // shot's camera path and hid the counter, customers and Sari's parked
  // bike — so the rows now run along the north-south roads and the
  // far-east stretch of the main road instead. rot: 0 = faces south,
  // PI = north, PI/2 = east, -PI/2 = west (front toward the road).
  const HOUSE_ROWS = [
    // Row N — north of the pasar, facing south (4 houses side-by-side).
    // Paddy audit 9.5/10 point 1: the old Row C ran north-south along
    // the x=31 road, so from the map shot it receded into the trees and
    // only 2 roofs read whole. An east-west row facing the market street
    // reads as a neat kampung row from the south camera.
    // SPACING 5 TILES (round-6 fix, Paddy 9/10 points 3-4): a Roblox house
    // renders 160u wide (8.02u at scale 20) but the old 2-tile spacing
    // made adjacent roofs intersect ("atap bertumpuk/pecah" in shot 1).
    // At 5 tiles the houses just touch, never overlap. x=22,27 west of
    // the x=31 road and x=35,40 east of it (a house centred on the road
    // would straddle it; the gap at the road reads as a natural break).
    // Row D's y=12 house meets Row N at the corner, so Row N starts at
    // x=22 (the old x=19 house shared the corner plot with Row D).
    [22, 12, 0], [27, 12, 0], [35, 12, 0], [40, 12, 0],
    // Row D — east side of the x=15 road, facing west (2 houses around
    // the warteg junction, clear of the stall and the cover staging).
    // (A 3rd at y=17 was dropped: its plot sits on the pasar spur road
    // y=18, so placement silently skipped it; y=22 is inside the moved
    // ronda district (x 16-23, y 20-24).)
    // Round 10 note: moving the north Row D house (17,7) north to (17,5)
    // was TRIED and REVERTED — its 2x2 plot includes y=6, which is the
    // lapangan spur road (x 15..37 at y=6), so placement silently skipped
    // it and the house VANISHED from the map. (17,4) would put its roof
    // behind the HUD in shot 2, and east/west moves only increase the
    // overlap with Row N #1. So (17,7) stays; the 3 clean separate
    // houses in shot 2 are Row N #2/#3/#4 once the stall move (below)
    // reveals #3/#4's walls.
    [17, 7, -Math.PI / 2], [17, 12, -Math.PI / 2],
    // Row E — west side of the x=15 road, facing east (between masjid
    // and warteg)
    [12, 10, Math.PI / 2],
  ];
  const houseColors = ['#c96f4a', '#7d9b6a', '#b5533c', '#8a6d4b'];
  HOUSE_ROWS.forEach(([x, y, rot], i) => {
    let clear = true;
    for (let dy = 0; dy < 2 && clear; dy++) {
      for (let dx = 0; dx < 2 && clear; dx++) {
        if (tiles[(y + dy) * MAP_W + x + dx] !== T_GRASS) clear = false;
        if (districtAt(x + dx, y + dy)) clear = false;
      }
    }
    if (!clear) return;
    houses.push({ x, y, w: 2, h: 2, rot, color: houseColors[i % 4] });
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) tiles[(y + dy) * MAP_W + x + dx] = T_WALL;
  });
  // Trees on grass — but NEVER in front of a warung/warteg, stall or the
  // bridge (gomen Dec 25 ~14:43 WIB: "benerin juga letak pohon jangan di
  // depan warung gitu"). The warteg front (south of the warteg district),
  // the kelontong front, the market front and the bridge sightline stay
  // clear so the etalase, the WARTEG/WARUNG signs and the customers read
  // without a tree in the way. The random scatter is also kept OUT of
  // the hero sightlines; the neat roadside row below gives the "rapi"
  // (aligned, like the power poles in the design) instead.
  const noTree = (x, y) =>
    (x >= 6 && x <= 15 && y >= 20 && y <= 23) || // warteg front
    (x >= 25 && x <= 31 && y >= 22 && y <= 25) || // kelontong front:
    // round 9 — extended west to x25 so the (25,23) scatter tree stops
    // being cut off at shot 2's left edge (Paddy 9.5/10 nit: no tree cut
    // at the frame edge). Verified: x25-26 y22-25 holds ONLY that tree.
    (x >= 33 && x <= 45 && y >= 19 && y <= 23) || // market front:
    // round 9 — extended north to y19 so the (45,19) scatter tree stops
    // being cut off at shot 2's right edge. Verified: x33-45 y19 holds
    // ONLY that tree. Both extensions remove exactly one tree each.
    (x >= 18 && x <= 42 && y >= 13 && y <= 16) || // Row N house fronts:
    // the strip south of the house row must stay clear so the houses'
    // walls + roofs read whole from the south camera (round 6, Paddy
    // 9/10 point 3) — a scatter tree in front of a house hides its front
    (x >= 4 && x <= 20 && y >= 25 && y <= 26) || // shot-1 foreground:
    // scatter trees south of the y=24 road loom huge and cut off at the
    // bottom of the SW hero camera (round 8, Paddy 9/10 point 4: the
    // (9,25) tree filled the bottom-left quarter, (18,25) the right edge)
    (x >= 26 && x <= 42 && y >= 25 && y <= 28) || // shot-2 foreground:
    // the same, south of the market floor for the SE/SW market camera —
    // the (37,25)+(37,25B) clump filled the bottom-centre, (30,26) and
    // (32,25) the bottom-left. Round 11 (Paddy 9.5/10 point 3): extended
    // to y28 — the (32,28) scatter tree's canopy sat cut off at the
    // bottom edge of shot 2. Verified: y27-28 holds ONLY that tree.
    // The neat roadside row (30,27) is NOT covered by this strip (the
    // row is added below without a noTree check) — it is removed from
    // the row list itself, for the same reason: its canopy filled the
    // bottom-centre-left of shot 2, cut off at the frame edge.
    (x >= 21 && x <= 26 && (y === 28 || y === 29 || y === 34 || y === 35)); // bridge sightline
  for (let i = 0; i < 150; i++) {
    const x = intBetween(rnd, 1, MAP_W - 2);
    const y = intBetween(rnd, 1, MAP_H - 2);
    if (tiles[y * MAP_W + x] !== T_GRASS) continue;
    // Draw `big` BEFORE the exclusion check: the seeded RNG must advance
    // identically whether the tree is kept or skipped, otherwise every
    // tree after the first exclusion lands on a different tile (that
    // silently moved ~10 trees and broke the play test's rush/fishing).
    const big = rnd() < 0.25;
    if (noTree(x, y)) continue;
    trees.push({ x, y, big });
  }
  // Neat roadside row (gomen "yang rapi", Dec 25 ~14:43 WIB): trees along
  // the west side of the x=31 road, evenly spaced like power poles, so
  // the road edge reads aligned instead of randomly scattered. All four
  // plots are plain grass, clear of districts, houses, roads and the
  // kelontong (the gap at y 21-25 is deliberate — no tree in front of
  // the warung; y=18 is the pasar spur road, so the row steps around it).
  // (30,27) was in the row until round 11: its canopy filled the
  // bottom-centre-left of shot 2, cut off at the frame edge (Paddy
  // 9.5/10 point 3). The row still reads as a neat aligned row at
  // [14,16,20] along the road's west side; the gap south of y20 is the
  // warung gap extended, not a missing tree.
  for (const [x, y] of [[30, 14], [30, 16], [30, 20]]) {
    if (tiles[y * MAP_W + x] !== T_GRASS) continue;
    if (trees.some((t) => t.x === x && t.y === y)) continue;
    trees.push({ x, y, big: false });
  }
  // Decorations (visual only — no tiles change, no collision): flower beds,
  // vegetable gardens, benches, lamps, ponds, haystacks, chicken coops.
  // Each sits on a 2x2 block of plain grass, clear of roads, river and
  // districts, so the kampung reads as lived-in from any camera angle.
  const decor = [];
  const decorKinds = ['flowers', 'garden', 'bench', 'lamp', 'pond', 'hay', 'coop'];
  for (let i = 0; i < 90; i++) {
    const x = intBetween(rnd, 2, MAP_W - 4);
    const y = intBetween(rnd, 2, MAP_H - 4);
    let clear = true;
    for (let dy = 0; dy < 2 && clear; dy++) {
      for (let dx = 0; dx < 2 && clear; dx++) {
        if (tiles[(y + dy) * MAP_W + x + dx] !== T_GRASS) clear = false;
        if (districtAt(x + dx, y + dy)) clear = false;
      }
    }
    if (!clear) continue;
    for (const h of houses) {
      if (x >= h.x - 2 && x <= h.x + h.w + 1 && y >= h.y - 2 && y <= h.y + h.h + 1) { clear = false; break; }
    }
    if (!clear) continue;
    const kind = decorKinds[i % decorKinds.length];
    // Round 11 (Paddy 9.5/10 point 2): two random ponds read as stray
    // blue puddles in shot 2 — (28,21) in front of the warung and
    // (33,26) on the market floor's south foreground. Ponds stay only in
    // the north/east grass, clear of the market, warung and shot-2
    // foreground. (Round-11 probe: this rect holds exactly those two.)
    if (kind === 'pond' && x >= 24 && x <= 46 && y >= 13 && y <= 30) continue;
    // Round 11 (Paddy 9.5/10 point 3, foreground): benches in the shot-2
    // foreground strip read cut off at the bottom edge — the (26,26)
    // bench's centre sat exactly on the frame's bottom edge (sy 720).
    // (The (28,27) bench in the same strip is fully below the frame, so
    // removing it is invisible.) Flower beds in the strip stay — the
    // (34,25) bed reads whole in the foreground, not cut off.
    if (kind === 'bench' && x >= 26 && x <= 42 && y >= 25 && y <= 28) continue;
    decor.push({ kind, x, y });
  }
  return { tiles, trees, houses, decor };
}

export function tileAt(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return T_WALL;
  return map.tiles[ty * MAP_W + tx];
}

export function isSolid(map, tx, ty) {
  const t = tileAt(map, tx, ty);
  return t === T_WALL || t === T_WATER;
}

/** Fresh run state. */
export function newState() {
  return {
    day: 1,
    clock: 0, // seconds into the day (0..DAY_SECONDS)
    coins: 500,
    rep: 0,
    inventory: { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 },
    dishes: {}, // cooked dishes ready to serve, by recipe id
    questsDone: [],
    questsActive: ['q1', 'q2'],
    upgrades: [],
    onBike: false,
    hasBike: false,
    festivalDone: false,
    ending: null,
    rushServed: 0,
    rushEarned: 0,
    fishCaught: 0,
    totalServed: 0,
    bestRep: 0,
  };
}

/** Hour of day from the clock: 06:00 at clock 0, 21:00 at clock DAY_SECONDS. */
export function hourOf(clock) {
  return DAY_START_HOUR + (clock / DAY_SECONDS) * (DAY_END_HOUR - DAY_START_HOUR);
}

export function clockText(clock) {
  const h = hourOf(clock);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** 0 = dawn, 1 = noon, 2 = dusk — for the light tint. */
export function daylight(clock) {
  const h = hourOf(clock);
  if (h < 8) return 0.25 + ((h - 6) / 2) * 0.5;
  if (h < 17) return 1;
  if (h < 19.5) return 1 - ((h - 17) / 2.5) * 0.55;
  return 0.45;
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function unlockedRecipes(state) {
  return RECIPES.filter((r) => state.rep >= r.unlockRep);
}

export function canCook(state, recipe) {
  for (const [ing, n] of Object.entries(recipe.needs)) {
    if ((state.inventory[ing] ?? 0) < n) return false;
  }
  return true;
}

export function cookDish(state, recipe) {
  if (!canCook(state, recipe)) return false;
  for (const [ing, n] of Object.entries(recipe.needs)) state.inventory[ing] -= n;
  state.dishes[recipe.id] = (state.dishes[recipe.id] ?? 0) + 1;
  return true;
}

/** Save / load through localStorage; returns null when nothing is saved. */
export function saveGame(state, player) {
  try {
    const data = { state, player: { x: player.x, y: player.y } };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadGame() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearSave() {
  try { window.localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

/** Neighbours with their live positions (they wander a little around home). */
export function neighbourPositions(seed, clock) {
  const rnd = createRandom(seed * 7 + Math.floor(clock / 30));
  return NEIGHBOURS.map((n) => {
    const dx = intBetween(rnd, -1, 1);
    const dy = intBetween(rnd, -1, 1);
    return { ...n, tx: n.x + dx, ty: n.y + dy };
  });
}

/** Create the world object the loop owns. */
export function createWorld(seed) {
  const map = buildMap(seed);
  return {
    seed,
    map,
    state: newState(),
    player: { x: (10.5) * TILE, y: (16.5) * TILE, dir: 1, moving: false },
    camera: { x: 0, y: 0 },
  };
}
