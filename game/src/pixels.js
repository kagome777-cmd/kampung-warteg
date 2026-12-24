// Pixel sprite system for Kampung Warteg.
// Loads the pack sprites + new same-style art from game/assets/pixel/,
// the 3x5 pixel font (PIXEL-REBUILD-PLAN section 9), the palette, and the
// blit helpers. Rendering contract: the world is drawn into an offscreen
// buffer of canvas/2; 1 art px = 1 buffer px = 2 screen px, so every sprite
// is blitted 1:1 into the buffer and the buffer is upscaled exactly 2x with
// smoothing off. All in-scene text uses the 3x5 pixel font — never a system
// font — so no smooth vector text breaks the pixel style.

export const PAL = {
  K: '#2b1d14', W1: '#fff8e7', W2: '#f5e6c8',
  S1: '#f2c89b', S2: '#e0a878', S3: '#b57e52',
  G1: '#8fbf60', G2: '#6f9e4a', G3: '#4e7a34',
  E2: '#c2a06b', E3: '#9a7a4e', F1: '#cbb28a',
  A2: '#4f8fb5', A3: '#356b8c', D2: '#8a6d4b', D3: '#6b4a2f',
  R2: '#b03a2e', R3: '#7e2a20', M1: '#2e8b57', M2: '#d4af37',
  B1: '#2c3e70', N1: '#5d6d7e',
  C1: '#e84393', C2: '#c0392b', C3: '#2e6b34', C5: '#d35400',
  C6: '#f1c40f', C7: '#f39c12', C8: '#7d5a3c', C9: '#6c3483', C10: '#16a085',
};

// 3x5 pixel font: each glyph is 5 rows of 3 chars ('#' = filled). All caps.
// advance = 3*scale + 1 art px per char.
export const FONT_3x5 = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['#.#', '###', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '.#.'], V: ['#.#', '#.#', '#.#', '.#.', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['.#.', '#.#', '#.#', '#.#', '.#.'], '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'], '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '##.', '#.#', '.#.'], '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['.#.', '#.#', '.#.', '#.#', '.#.'], '9': ['.#.', '#.#', '.##', '..#', '##.'],
  ' ': ['...', '...', '...', '...', '...'], ':': ['...', '.#.', '...', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'], '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '?': ['##.', '..#', '.#.', '...', '.#.'], '.': ['...', '...', '...', '...', '.#.'],
  ',': ['...', '...', '...', '.#.', '#..'], '/': ['..#', '..#', '.#.', '#..', '#..'],
  "'": ['.#.', '.#.', '...', '...', '...'], '(': ['..#', '.#.', '.#.', '.#.', '..#'],
  ')': ['#..', '.#.', '.#.', '.#.', '#..'], '\u2022': ['...', '.#.', '...', '...', '...'],
  '&': ['.#.', '#.#', '.#.', '#.#', '.#.'], '+': ['...', '.#.', '###', '.#.', '...'],
};

/** Width of a string in the 3x5 font at the given scale (art px). */
export function pixelTextWidth(text, scale = 1) {
  const s = String(text).toUpperCase();
  return s.length === 0 ? 0 : s.length * (3 * scale + 1) - 1;
}

/** Draw a string in the 3x5 pixel font on ctx at (x, y) (top-left), in colour. */
export function drawPixelText(ctx, text, x, y, colour, scale = 1) {
  const s = String(text).toUpperCase();
  ctx.fillStyle = colour;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of s) {
    const glyph = FONT_3x5[ch];
    if (glyph) {
      for (let r = 0; r < 5; r++) {
        const row = glyph[r];
        for (let c = 0; c < 3; c++) {
          if (row[c] === '#') ctx.fillRect(cx + c * scale, cy + r * scale, scale, scale);
        }
      }
    }
    cx += 3 * scale + 1;
  }
  return cx - 1 - Math.round(x);
}

/** Quantize a buffer coordinate to an integer so pixels never swim. */
export function q(v) { return Math.round(v); }

const BASE = 'assets/pixel/';
const CHAR_IDS = ['sari', 'tini', 'sobri', 'dimas', 'wulan', 'raka', 'riki', 'karso', 'bram', 'sari2', 'cust1', 'cust2', 'cust3', 'cust4', 'cust5'];
const PROP_IDS = ['chest', 'chest_open', 'barrel', 'pot', 'vase', 'sign_east', 'sign_west', 'door_arch', 'door_x', 'rock_big', 'rock1', 'rock2', 'rock3', 'rock4', 'rock5', 'rock6'];
const BUILDING_IDS = ['warteg', 'mosque', 'stall_sayur', 'stall_buah', 'stall_ikan', 'stall_bumbu', 'ronda', 'bengkel', 'bridge'];

function loadImg(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

/**
 * Load every sprite. Resolves to { tiles, chars, houses, trees, props,
 * buildings, motorbike, fish, missing[] }. A failed image resolves to null
 * and is listed in missing[] — draw() falls back to a palette rect, so a
 * missing file never crashes the game.
 */
export async function loadSprites() {
  const missing = [];
  const one = async (rel) => {
    const im = await loadImg(BASE + rel);
    if (!im) missing.push(rel);
    return im;
  };
  const chars = {};
  for (const id of CHAR_IDS) chars[id] = await one(`chars/${id}.png`);
  const props = {};
  for (const id of PROP_IDS) props[id] = await one(`props/${id}.png`);
  const buildings = {};
  for (const id of BUILDING_IDS) buildings[id] = await one(`buildings/${id}.png`);
  const houses = {
    farm1: await one('house_farm1.png'),
    farm2: await one('house_farm2.png'),
    town: await one('house_town.png'),
    small: [
      await one('house_small0.png'), await one('house_small1.png'),
      await one('house_small2.png'), await one('house_small3.png'),
    ],
  };
  const trees = {
    big: await one('tree_big.png'),
    med: await one('tree_med.png'),
    bush: await one('tree_bush.png'),
    sprout: await one('tree_sprout.png'),
    cainosBush: await one('tree_cainos_bush.png'),
    cainosSmall: await one('tree_cainos_small.png'),
  };
  return {
    tiles: await one('tiles.png'),
    chars, houses, trees, props, buildings,
    motorbike: await one('motorbike.png'),
    fish: await one('fish.png'),
    missing,
  };
}

// Tile indices in tiles.png (16px tiles, left to right).
export const TILE_IDX = { grass: 0, grassSpk: 1, grassFlw: 2, paver: 3, floor: 4, plank: 5, dirt: 6 };

/** Blit one 16px tile from the tiles atlas onto ctx at buffer (bx, by). */
export function drawTile(ctx, sprites, idx, bx, by) {
  const img = sprites.tiles;
  if (!img) { ctx.fillStyle = '#8fae5e'; ctx.fillRect(bx, by, 16, 16); return; }
  ctx.drawImage(img, idx * 16, 0, 16, 16, bx, by, 16, 16);
}

/** Blit a whole sprite image onto ctx at buffer (bx, by). Falls back to a rect. */
export function drawSprite(ctx, img, bx, by, fallback = '#8a6d4b') {
  if (!img) { ctx.fillStyle = fallback; ctx.fillRect(Math.round(bx), Math.round(by), 16, 16); return; }
  ctx.drawImage(img, Math.round(bx), Math.round(by));
}

/**
 * Draw one 32x32 character frame onto ctx. `sheet` is a char sheet image,
 * `cols` is its frame-column count (6 for the Farm farmer, 4 for Legacy),
 * `frame` is the column, `row` is 0 (down), 1 (up) or 2 (side).
 * (bx, by) is the buffer top-left of the 32x32 frame.
 */
export function drawCharFrame(ctx, sheet, cols, frame, row, bx, by) {
  if (!sheet) { ctx.fillStyle = '#e84393'; ctx.fillRect(Math.round(bx) + 8, Math.round(by), 16, 32); return; }
  const f = ((frame % cols) + cols) % cols;
  ctx.drawImage(sheet, f * 32, row * 32, 32, 32, Math.round(bx), Math.round(by), 32, 32);
}

/** Character sheet column counts (frames per row). */
export const CHAR_COLS = { sari: 6 };
for (const id of CHAR_IDS) if (!(id in CHAR_COLS)) CHAR_COLS[id] = 4;

/** Map a neighbour id to its character sheet id (same ids). */
export function charForNeighbour(id) { return CHAR_IDS.includes(id) ? id : 'cust1'; }

/** Map a rush-customer shirt colour to the nearest customer variant sheet. */
export function charForShirt(shirt) {
  const variants = { cust1: '#e74c3c', cust2: '#2980b9', cust3: '#27ae60', cust4: '#f1c40f', cust5: '#9b59b6' };
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  let target;
  try { target = hex(String(shirt)); } catch { return 'cust1'; }
  let best = 'cust1';
  let bestD = Infinity;
  for (const [id, c] of Object.entries(variants)) {
    const v = hex(c);
    const d = (v[0] - target[0]) ** 2 + (v[1] - target[1]) ** 2 + (v[2] - target[2]) ** 2;
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}
