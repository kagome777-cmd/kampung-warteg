// Canvas renderer — pixel version. All art is the pack sprites + new
// same-style art in game/assets/pixel/ (see ASSETS.md); the world is drawn
// into an offscreen buffer of canvas/2 and upscaled exactly 2x with
// smoothing off, so 1 art px = 1 buffer px = 2 screen px. All in-scene
// text uses the 3x5 pixel font (pixels.js) — no system font in the scene,
// no smooth arcs/circles anywhere in the world.
import {
  TILE, MAP_W, MAP_H, DISTRICTS, RIVER,
} from './config.js';
import {
  T_GRASS, T_ROAD, T_WATER, T_BRIDGE, T_FLOOR, T_WALL, tileAt, districtAt,
} from './world.js';
import { clockText, daylight, hourOf } from './world.js';
import {
  PAL, loadSprites, drawPixelText, pixelTextWidth,
  drawTile, drawSprite, drawCharFrame, CHAR_COLS,
  charForNeighbour, charForShirt, TILE_IDX, q,
} from './pixels.js';

// Buffer scale: world px -> buffer px.
const S = 0.5;
// A character sprite is 32x32 buffer px; its feet sit 16 world px below the
// centre point the old drawPerson used, so the ground point is y + 16.
const CHAR_W = 32;
const CHAR_H = 32;
const FEET_DY = 16;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const buf = document.createElement('canvas');
  const b = buf.getContext('2d');
  b.imageSmoothingEnabled = false;
  ctx.imageSmoothingEnabled = false;
  let sprites = null;
  const ready = loadSprites().then((s) => {
    sprites = s;
    if (s.missing.length) console.warn('[pixel] missing sprites:', s.missing.join(', '));
    return s;
  });

  function resize() {
    const r = canvas.getBoundingClientRect();
    // Keep the canvas even so the buffer is exactly canvas/2 (exact 2x upscale).
    canvas.width = Math.max(320, Math.floor(r.width / 2) * 2);
    canvas.height = Math.max(240, Math.floor(r.height / 2) * 2);
    buf.width = canvas.width / 2;
    buf.height = canvas.height / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Camera: centre on the player, clamped to the map (world coords). */
  function cameraFor(player) {
    const w = MAP_W * TILE;
    const h = MAP_H * TILE;
    const x = Math.max(0, Math.min(w - canvas.width, player.x - canvas.width / 2));
    const y = Math.max(0, Math.min(h - canvas.height, player.y - canvas.height / 2));
    return { x, y };
  }

  /** Walk frame: 2-frame swap (frame 0 and the half-cycle frame). */
  function walkFrame(id, moving, t) {
    if (!moving) return 0;
    const cols = CHAR_COLS[id] || 4;
    return (Math.floor(t * 8) % 2 === 0) ? 0 : Math.floor(cols / 2);
  }

  /**
   * Draw a character sprite. (x, y) is the centre point in world px (the
   * same point the old drawPerson took); the sprite's bottom-centre lands
   * on the ground point (x, y + FEET_DY). Name in 3x5 pixel font above.
   */
  function drawChar(id, x, y, opts = {}) {
    const sheet = sprites?.chars[id];
    const frame = walkFrame(id, opts.moving, opts.t || 0);
    const bx = q(x * S - CHAR_W / 2);
    const by = q((y + FEET_DY) * S - CHAR_H);
    // shadow: a flat pixel rect under the feet
    b.fillStyle = 'rgba(0,0,0,0.25)';
    b.fillRect(bx + 8, q((y + FEET_DY) * S) - 2, 16, 2);
    if (opts.bike && sprites?.motorbike) {
      // Motorbike under the rider: the bike sits on the ground, the rider
      // sits on it (legs overlap the bike body).
      b.drawImage(sprites.motorbike, bx, q((y + FEET_DY) * S) - 14);
    }
    drawCharFrame(b, sheet, CHAR_COLS[id] || 4, frame, 0, bx, by);
    if (opts.name) {
      const w = pixelTextWidth(opts.name, 1);
      const nx = q(x * S - w / 2);
      const ny = by - 7;
      drawPixelText(b, opts.name, nx + 1, ny + 1, PAL.K, 1);
      drawPixelText(b, opts.name, nx, ny, '#fff', 1);
    }
  }

  /** A freestanding signpost: post + board with two lines of pixel text. */
  function drawSignpost(bx, by, line1, line2) {
    const w1 = pixelTextWidth(line1, 1);
    const w2 = pixelTextWidth(line2, 1);
    const bw = Math.max(w1, w2) + 10;
    const bh = 16;
    const x = Math.round(bx - bw / 2);
    b.fillStyle = PAL.D2;
    b.fillRect(Math.round(bx) - 2, by + bh, 4, 18);
    b.fillStyle = PAL.W1;
    b.fillRect(x, by, bw, bh);
    b.strokeStyle = PAL.K;
    b.lineWidth = 1;
    b.strokeRect(x + 0.5, by + 0.5, bw - 1, bh - 1);
    drawPixelText(b, line1, x + (bw - w1) / 2, by + 2, '#333', 1);
    drawPixelText(b, line2, x + (bw - w2) / 2, by + 9, '#666', 1);
  }

  /** A sign board mounted on a building wall (two lines of pixel text). */
  function drawWallSign(bx, by, bw, line1, line2, scale1 = 2) {
    const bh = 18;
    b.fillStyle = PAL.W1;
    b.fillRect(bx, by, bw, bh);
    b.strokeStyle = PAL.D3;
    b.lineWidth = 1;
    b.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    const w1 = pixelTextWidth(line1, scale1);
    const w2 = pixelTextWidth(line2, 1);
    drawPixelText(b, line1, bx + (bw - w1) / 2, by + 2, '#333', scale1);
    drawPixelText(b, line2, bx + (bw - w2) / 2, by + 11, '#666', 1);
  }

  function drawBuilding(d, t) {
    const bx0 = d.x * TILE * S;
    const by0 = d.y * TILE * S;
    const bw = d.w * TILE * S;
    const bh = d.h * TILE * S;
    if (!sprites) return;
    if (d.id === 'warteg') {
      const img = sprites.buildings.warteg;
      if (img) b.drawImage(img, q(bx0 + (bw - img.width) / 2), q(by0 + (bh - img.height) / 2));
      // WARTEG rooftop sign: a board on posts above the roof peak. The
      // wall gap is too narrow — the 64-world-px characters standing in
      // front of the warteg cover any wall-mounted board — so the sign
      // rides above the roof, clear of every head (row-1 heads sit at
      // world y 416; the board bottom is at world y 408).
      const sx = q(bx0 + bw / 2 - 30);
      const sy = q(by0 - 24);
      b.fillStyle = PAL.D2;
      b.fillRect(sx + 14, sy + 20, 3, 8);
      b.fillRect(sx + 43, sy + 20, 3, 8);
      b.fillStyle = PAL.W1;
      b.fillRect(sx, sy, 60, 20);
      b.strokeStyle = PAL.D3;
      b.lineWidth = 1;
      b.strokeRect(sx + 0.5, sy + 0.5, 59, 19);
      drawPixelText(b, 'WARTEG', sx + (60 - pixelTextWidth('WARTEG', 2)) / 2, sy + 2, '#333', 2);
      drawPixelText(b, 'WARTEG STALL', sx + (60 - pixelTextWidth('WARTEG STALL', 1)) / 2, sy + 13, '#666', 1);
      return;
    }
    if (d.id === 'masjid') {
      const img = sprites.buildings.mosque;
      if (img) b.drawImage(img, q(bx0 + (bw - img.width) / 2), q(by0 + (bh - img.height) / 2));
      drawSignpost(bx0 + bw / 2, by0 + bh + 4, 'MASJID', 'MOSQUE');
      return;
    }
    if (d.id === 'lapangan') {
      // Football field: mowed stripes, white lines, centre square, goals.
      b.fillStyle = '#79a94e';
      b.fillRect(bx0 + 4, by0 + 4, bw - 8, bh - 8);
      b.fillStyle = '#8cbf60';
      for (let i = 0; i < 5; i++) b.fillRect(bx0 + 4 + i * ((bw - 8) / 5), by0 + 4, (bw - 8) / 10, bh - 8);
      b.strokeStyle = '#fff';
      b.lineWidth = 1;
      b.strokeRect(bx0 + 10, by0 + 10, bw - 20, bh - 20);
      b.beginPath();
      b.moveTo(bx0 + bw / 2, by0 + 10);
      b.lineTo(bx0 + bw / 2, by0 + bh - 10);
      b.stroke();
      // centre square (pixel ring, not a circle)
      b.strokeRect(bx0 + bw / 2 - 13, by0 + bh / 2 - 13, 26, 26);
      b.fillStyle = '#fff';
      b.fillRect(bx0 + 7, by0 + bh / 2 - 11, 3, 22);
      b.fillRect(bx0 + bw - 10, by0 + bh / 2 - 11, 3, 22);
      return;
    }
    if (d.id === 'pasar') {
      // Four market stalls in a row, each with its goods and a label on
      // the table front.
      const ids = ['stall_sayur', 'stall_buah', 'stall_ikan', 'stall_bumbu'];
      const labels = ['SAYUR', 'BUAH', 'IKAN', 'BUMBU'];
      const sw = 44;
      const total = ids.length * sw + (ids.length - 1) * 4;
      let sx = bx0 + (bw - total) / 2;
      const sy = by0 + (bh - 40) / 2;
      for (let i = 0; i < ids.length; i++) {
        const img = sprites.buildings[ids[i]];
        if (img) b.drawImage(img, q(sx), q(sy));
        const lw = pixelTextWidth(labels[i], 1);
        drawPixelText(b, labels[i], q(sx + sw / 2 - lw / 2), q(sy + 30), PAL.K, 1);
        sx += sw + 4;
      }
      return;
    }
    if (d.id === 'jembatan') {
      // A real bridge over the river (not a house): planks + rails on the
      // bridge tiles, with a SUNGAI signpost on the west bank.
      const img = sprites.buildings.bridge;
      const bridgeCx = (RIVER.bridgeX0 + RIVER.bridgeX1 + 1) / 2 * TILE * S;
      const bridgeCy = (RIVER.y0 + RIVER.y1 + 1) / 2 * TILE * S;
      if (img) b.drawImage(img, q(bridgeCx - img.width / 2), q(bridgeCy - img.height / 2));
      drawSignpost(bridgeCx - 84, bridgeCy - 42, 'SUNGAI', 'RIVER BRIDGE');
      return;
    }
    if (d.id === 'ronda') {
      const img = sprites.buildings.ronda;
      if (img) b.drawImage(img, q(bx0 + (bw - img.width) / 2), q(by0 + (bh - img.height) / 2));
      // Sign on the post front, between the roof and the bench.
      const sx = q(bx0 + bw / 2 - 28);
      const sy = q(by0 + (bh - 72) / 2 + 26);
      b.fillStyle = PAL.W1;
      b.fillRect(sx, sy, 56, 16);
      b.strokeStyle = PAL.D3;
      b.lineWidth = 1;
      b.strokeRect(sx + 0.5, sy + 0.5, 55, 15);
      drawPixelText(b, 'POS RONDA', sx + (56 - pixelTextWidth('POS RONDA', 1)) / 2, sy + 2, '#333', 1);
      drawPixelText(b, 'NIGHT POST', sx + (56 - pixelTextWidth('NIGHT POST', 1)) / 2, sy + 9, '#666', 1);
      return;
    }
    if (d.id === 'bengkel') {
      const img = sprites.buildings.bengkel;
      if (img) b.drawImage(img, q(bx0 + (bw - img.width) / 2), q(by0 + (bh - img.height) / 2));
      drawSignpost(bx0 + 40, by0 + bh + 4, 'BENGKEL', 'WORKSHOP');
      return;
    }
  }

  function drawMinimap(world, view) {
    const mw = 168;
    const mh = Math.round((168 * MAP_H) / MAP_W);
    const mx = canvas.width - mw - 12;
    const my = 64;
    const sx = mw / (MAP_W * TILE);
    const sy = mh / (MAP_H * TILE);
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = '#1d2b1d';
    ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = '#8fae5e';
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = '#4f8fb5';
    ctx.fillRect(mx, my + RIVER.y0 * TILE * sy, mw, (RIVER.y1 - RIVER.y0 + 1) * TILE * sy);
    for (const d of DISTRICTS) {
      ctx.fillStyle = d.id === 'warteg' ? '#e74c3c' : '#d9c27a';
      ctx.fillRect(mx + d.x * TILE * sx, my + d.y * TILE * sy, d.w * TILE * sx, d.h * TILE * sy);
    }
    // Route: the road from the player to the warteg (dashed line).
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(mx + world.player.x * sx, my + world.player.y * sy);
    const warteg = DISTRICTS[0];
    ctx.lineTo(mx + (warteg.x + warteg.w / 2) * TILE * sx, my + (warteg.y + warteg.h / 2) * TILE * sy);
    ctx.stroke();
    ctx.setLineDash([]);
    // Player marker: a square, not a dot.
    ctx.fillStyle = '#ffeb3b';
    ctx.fillRect(mx + world.player.x * sx - 4, my + world.player.y * sy - 4, 8, 8);
    ctx.strokeStyle = '#222';
    ctx.strokeRect(mx + world.player.x * sx - 4, my + world.player.y * sy - 4, 8, 8);
    // Label in the 3x5 pixel font (scale 2 on the main canvas = 1 buffer px).
    drawPixelText(ctx, 'PETA KAMPUNG / MAP', mx, my - 14, '#fff', 2);
    ctx.restore();
  }

  function drawFishingBar(fishing) {
    if (!fishing.active) return;
    const bw = 420;
    const bh = 26;
    const bx = (canvas.width - bw) / 2;
    const by = canvas.height - 150;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx - 10, by - 34, bw + 20, 84);
    const title = `MEMANCING: ${fishing.fish.name}`;
    const tw = pixelTextWidth(title, 2);
    drawPixelText(ctx, title, canvas.width / 2 - tw / 2, by - 28, '#fff', 2);
    ctx.fillStyle = '#33506b';
    ctx.fillRect(bx, by, bw, bh);
    const zx = bx + (fishing.zoneAt - fishing.zoneW / 2) * bw;
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(zx, by, fishing.zoneW * bw, bh);
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(bx + fishing.pos * bw - 3, by - 4, 6, bh + 8);
    const tries = `PERCOBAAN ${fishing.tries + 1}/3 - SPASI DI ZONA HIJAU`;
    const trw = pixelTextWidth(tries, 2);
    drawPixelText(ctx, tries, canvas.width / 2 - trw / 2, by + bh + 8, '#fff', 2);
  }

  function draw(view, screen, t) {
    const { world, neighbours, customers, toasts, fishing } = view;
    const { map, state, player } = world;
    const cam = cameraFor(player);
    // ---- world pass: into the buffer at half scale ----
    b.clearRect(0, 0, buf.width, buf.height);
    b.save();
    b.translate(-q(cam.x * S), -q(cam.y * S));
    const x0 = Math.max(0, Math.floor(cam.x / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE));
    const x1 = Math.min(MAP_W - 1, Math.ceil((cam.x + canvas.width) / TILE));
    const y1 = Math.min(MAP_H - 1, Math.ceil((cam.y + canvas.height) / TILE));
    // Ground: one 16px tile per map tile.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const tile = tileAt(map, x, y);
        const tx = x * TILE * S;
        const ty = y * TILE * S;
        if (tile === T_GRASS) {
          // Deterministic variation: flower tiles where the old game drew
          // wildflowers, speckled tiles elsewhere.
          if ((x * 5 + y * 11) % 17 === 0) drawTile(b, sprites, TILE_IDX.grassFlw, tx, ty);
          else if ((x * 7 + y * 3) % 11 === 0) drawTile(b, sprites, TILE_IDX.grassSpk, tx, ty);
          else drawTile(b, sprites, TILE_IDX.grass, tx, ty);
        } else if (tile === T_ROAD) {
          drawTile(b, sprites, TILE_IDX.paver, tx, ty);
        } else if (tile === T_WATER) {
          b.fillStyle = '#4f8fb5';
          b.fillRect(tx, ty, 16, 16);
          // Pixel wave dashes, wobbling by one pixel.
          const wob = Math.round(Math.sin(t * 2 + y * 1.3 + x * 0.7));
          b.fillStyle = 'rgba(255,255,255,0.5)';
          b.fillRect(tx + 3 + wob, ty + 7, 5, 1);
          b.fillRect(tx + 8 - wob, ty + 11, 5, 1);
        } else if (tile === T_BRIDGE) {
          drawTile(b, sprites, TILE_IDX.plank, tx, ty);
        } else if (tile === T_FLOOR) {
          // Stone courtyard for the mosque, packed earth elsewhere.
          const d = districtAt(x, y);
          drawTile(b, sprites, d && d.id === 'masjid' ? TILE_IDX.floor : TILE_IDX.dirt, tx, ty);
        } else if (tile === T_WALL) {
          drawTile(b, sprites, TILE_IDX.grass, tx, ty);
        }
      }
    }
    // Houses (2x2-tile footprints): one small pixel house each.
    const houseCols = { '#c96f4a': 0, '#7d9b6a': 1, '#b5533c': 2, '#8a6d4b': 3 };
    for (const h of map.houses) {
      const idx = houseCols[h.color] ?? ((h.x * 7 + h.y * 3) % 4);
      const img = sprites?.houses.small[idx];
      if (img) b.drawImage(img, h.x * TILE * S, h.y * TILE * S);
      else { b.fillStyle = h.color; b.fillRect(h.x * TILE * S, h.y * TILE * S, 32, 32); }
    }
    // Trees.
    for (const tr of map.trees) {
      if (tr.x < x0 - 1 || tr.x > x1 + 1 || tr.y < y0 - 1 || tr.y > y1 + 1) continue;
      const img = tr.big ? sprites?.trees.big : sprites?.trees.med;
      const cx = tr.x * TILE * S + 8;
      const base = tr.y * TILE * S + 16;
      if (img) b.drawImage(img, q(cx - img.width / 2), q(base - img.height));
      else { b.fillStyle = '#4e8a3e'; b.fillRect(q(cx - 8), q(base - 16), 16, 16); }
    }
    // Kampung decorations (visual only), all pixel.
    for (const d of map.decor || []) {
      const dx = d.x * TILE * S;
      const dy = d.y * TILE * S;
      if (d.x < x0 - 2 || d.x > x1 + 2 || d.y < y0 - 2 || d.y > y1 + 2) continue;
      if (d.kind === 'flowers') {
        b.fillStyle = '#7a5230';
        b.fillRect(dx + 2, dy + 3, 28, 22);
        const cols = ['#e84393', '#f1c40f', '#ffffff', '#e67e22', '#9b59b6'];
        for (let i = 0; i < 10; i++) {
          const fx = dx + 6 + (i % 5) * 5;
          const fy = dy + 7 + Math.floor(i / 5) * 9;
          b.fillStyle = cols[(i + d.x + d.y) % 5];
          b.fillRect(fx - 1, fy - 1, 3, 3);
          b.fillStyle = '#f1c40f';
          b.fillRect(fx, fy, 1, 1);
        }
      } else if (d.kind === 'garden') {
        b.fillStyle = '#6b4a2f';
        b.fillRect(dx + 2, dy + 4, 44, 22);
        for (let r = 0; r < 3; r++) {
          b.fillStyle = r % 2 ? '#4e8a3e' : '#6fbf4a';
          for (let c = 0; c < 7; c++) b.fillRect(dx + 7 + c * 5, dy + 9 + r * 6, 3, 3);
        }
      } else if (d.kind === 'bench') {
        b.fillStyle = '#8a6d4b';
        b.fillRect(dx + 3, dy + 11, 26, 3);
        b.fillRect(dx + 3, dy + 5, 26, 2);
        b.fillStyle = '#6b4a2f';
        b.fillRect(dx + 5, dy + 14, 2, 5);
        b.fillRect(dx + 24, dy + 14, 2, 5);
      } else if (d.kind === 'lamp') {
        b.fillStyle = '#333';
        b.fillRect(dx + 14, dy + 3, 2, 20);
        b.fillStyle = '#ffd76a';
        b.fillRect(dx + 12, dy + 1, 6, 4);
        b.fillStyle = 'rgba(255, 215, 106, 0.25)';
        b.fillRect(dx + 8, dy - 2, 14, 10);
      } else if (d.kind === 'pond') {
        b.fillStyle = '#4f8fb5';
        b.fillRect(dx + 4, dy + 8, 24, 14);
        b.fillStyle = 'rgba(255,255,255,0.4)';
        b.fillRect(dx + 8, dy + 12, 16, 1);
        b.fillStyle = '#2e7d32';
        b.fillRect(dx + 3, dy + 20, 2, 4);
        b.fillRect(dx + 27, dy + 20, 2, 4);
      } else if (d.kind === 'hay') {
        b.fillStyle = '#d9a441';
        b.fillRect(dx + 14, dy + 2, 4, 4);
        b.fillRect(dx + 11, dy + 6, 10, 4);
        b.fillRect(dx + 8, dy + 10, 16, 4);
        b.fillRect(dx + 5, dy + 14, 22, 4);
        b.fillStyle = '#a87c2a';
        b.fillRect(dx + 15, dy + 6, 2, 12);
      } else if (d.kind === 'coop') {
        const img = sprites?.houses.small[(d.x + d.y) % 4];
        if (img) b.drawImage(img, dx + 4, dy + 2);
        // Two pixel chickens in front of the coop.
        for (const [cx, cy] of [[dx + 8, dy + 26], [dx + 24, dy + 27]]) {
          b.fillStyle = '#fff';
          b.fillRect(cx, cy, 5, 4);
          b.fillStyle = '#e74c3c';
          b.fillRect(cx + 1, cy - 2, 2, 2);
          b.fillStyle = '#f1c40f';
          b.fillRect(cx + 5, cy + 1, 2, 1);
        }
      }
    }
    // District buildings.
    for (const d of DISTRICTS) drawBuilding(d, t);
    // Pennant banners strung across the warteg and the market.
    const bannerCols = ['#e74c3c', '#f1c40f', '#2ecc71', '#2980b9', '#e84393'];
    for (const d of [DISTRICTS[0], DISTRICTS[3]]) {
      const y = d.y * TILE * S + 2;
      for (let i = 0; i < d.w * 2; i++) {
        const x = d.x * TILE * S + 4 + i * 8;
        b.fillStyle = bannerCols[i % bannerCols.length];
        b.beginPath();
        b.moveTo(x, y);
        b.lineTo(x + 6, y);
        b.lineTo(x + 3, y + 5);
        b.closePath();
        b.fill();
      }
    }
    // Festival decorations on day 3 evening at the lapangan: pixel
    // lanterns (nested M2 squares) + pixel starburst fireworks.
    if (state.day === 3 && hourOf(state.clock) >= 17) {
      const lap = DISTRICTS.find((dd) => dd.id === 'lapangan');
      const cols = ['#e74c3c', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];
      for (let i = 0; i < 10; i++) {
        const lx = lap.x * TILE * S + 10 + i * 20;
        const ly = lap.y * TILE * S + 8 + Math.round(Math.sin(t * 2 + i) * 2);
        b.fillStyle = cols[i % 5];
        b.fillRect(lx - 3, ly - 3, 7, 7);
        b.fillStyle = '#ffd76a';
        b.fillRect(lx - 1, ly + 4, 2, 3);
      }
      for (let i = 0; i < 3; i++) {
        const fx = lap.x * TILE * S + 30 + i * 70;
        const fy = lap.y * TILE * S - 15 + Math.round(Math.sin(t * 3 + i * 2) * 4);
        b.strokeStyle = cols[(i + 2) % 5];
        b.lineWidth = 1;
        for (const [ox, oy] of [[-9, 0], [9, 0], [0, -9], [0, 9], [-6, -6], [6, -6], [-6, 6], [6, 6]]) {
          b.beginPath();
          b.moveTo(fx, fy);
          b.lineTo(fx + ox, fy + oy);
          b.stroke();
        }
      }
    }
    // Rush customers waiting at the warteg.
    if (customers) {
      for (const c of customers) {
        const id = charForShirt(c.shirt);
        drawChar(id, c.x, c.y, { t });
        // Order bubble: a white square with the short order in pixel font.
        const bx = q(c.x * S + 8);
        const by = q((c.y + FEET_DY) * S - CHAR_H - 16);
        b.fillStyle = '#fff';
        b.fillRect(bx - 9, by - 7, 18, 14);
        b.strokeStyle = '#333';
        b.lineWidth = 1;
        b.strokeRect(bx - 8.5, by - 6.5, 17, 13);
        const short = c.short || '?';
        const sw = pixelTextWidth(short, 1);
        drawPixelText(b, short, bx - sw / 2, by - 3, '#333', 1);
        // Patience bar.
        b.fillStyle = 'rgba(0,0,0,0.4)';
        b.fillRect(q(c.x * S) - 7, q((c.y + FEET_DY) * S) + 2, 14, 2);
        b.fillStyle = c.patience > 10 ? '#2ecc71' : '#e74c3c';
        b.fillRect(q(c.x * S) - 7, q((c.y + FEET_DY) * S) + 2, Math.max(0, 14 * (c.patience / 30)), 2);
      }
    }
    // Neighbours.
    for (const n of neighbours) {
      drawChar(charForNeighbour(n.id), n.tx * TILE + 16, n.ty * TILE + 16, { t, name: n.name });
    }
    // Player Sari.
    drawChar('sari', player.x, player.y, {
      moving: player.moving, t, bike: state.onBike, name: 'Sari',
    });
    // Toasts (floating world text, pixel font).
    for (const toast of toasts || []) {
      const tw = pixelTextWidth(toast.text, 1);
      const tx = q(player.x * S - tw / 2);
      const ty = q((player.y + FEET_DY) * S - CHAR_H - 14 - toast.age * 6);
      b.globalAlpha = Math.max(0, 1 - toast.age / 2.5);
      drawPixelText(b, toast.text, tx + 1, ty + 1, PAL.K, 1);
      drawPixelText(b, toast.text, tx, ty, '#fff', 1);
      b.globalAlpha = 1;
    }
    b.restore();

    // ---- composite: buffer -> canvas at exactly 2x ----
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);

    // Day/night tint (flat rects, on the main canvas).
    const light = daylight(state.clock);
    if (light < 0.95) {
      ctx.fillStyle = `rgba(10, 16, 48, ${(0.95 - light) * 0.45})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (hourOf(state.clock) >= 17 && hourOf(state.clock) < 19.5) {
      ctx.fillStyle = 'rgba(255, 140, 60, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    drawMinimap(world, view);
    drawFishingBar(fishing);
  }

  return { draw, resize, cameraFor, ready };
}
