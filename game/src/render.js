// Canvas renderer: paints the kampung, its people, the motorbike, the minimap
// and the day/night light. All art is procedural — no image files.
import {
  TILE, MAP_W, MAP_H, DISTRICTS, RIVER,
} from './config.js';
import {
  T_GRASS, T_ROAD, T_WATER, T_BRIDGE, T_FLOOR, T_WALL, tileAt, districtAt,
} from './world.js';
import { clockText, daylight, hourOf } from './world.js';

const GROUND_COLORS = {
  [T_GRASS]: '#8fae5e',
  [T_ROAD]: '#c2a06b',
  [T_WATER]: '#4f8fb5',
  [T_BRIDGE]: '#a97e50',
  [T_FLOOR]: '#cbb28a',
  [T_WALL]: '#8a6d4b',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(r.width));
    canvas.height = Math.max(240, Math.floor(r.height));
  }
  resize();
  window.addEventListener('resize', resize);

  /** Camera: centre on the player, clamped to the map. */
  function cameraFor(player) {
    const w = MAP_W * TILE;
    const h = MAP_H * TILE;
    const x = Math.max(0, Math.min(w - canvas.width, player.x - canvas.width / 2));
    const y = Math.max(0, Math.min(h - canvas.height, player.y - canvas.height / 2));
    return { x, y };
  }

  function drawPerson(x, y, shirt, name, opts = {}) {
    const bob = opts.moving ? Math.sin((opts.t || 0) * 10) * 1.5 : 0;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // body (larger so a character reads as a figure, not a dot, at 1280x720)
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(x, y + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    // head
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x, y - 17 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    // hair / headscarf
    ctx.fillStyle = opts.scarf || '#3a2a1a';
    ctx.beginPath();
    ctx.arc(x, y - 20 + bob, 10, Math.PI, 0);
    ctx.fill();
    if (opts.bike) {
      ctx.fillStyle = '#b03a2e';
      ctx.fillRect(x - 20, y + 6, 40, 8);
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(x - 16, y + 16, 7, 0, Math.PI * 2);
      ctx.arc(x + 16, y + 16, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (name) {
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(name, x + 1, y - 36 + bob);
      ctx.fillStyle = '#fff';
      ctx.fillText(name, x, y - 37 + bob);
    }
  }

  function drawBuilding(d, t) {
    const x0 = d.x * TILE;
    const y0 = d.y * TILE;
    const w = d.w * TILE;
    const h = d.h * TILE;
    if (d.id === 'masjid') {
      // Mosque: white hall, green dome, one minaret.
      ctx.fillStyle = '#f5efe0';
      ctx.fillRect(x0 + 20, y0 + 30, w - 40, h - 50);
      ctx.fillStyle = '#2e8b57';
      ctx.beginPath();
      ctx.arc(x0 + w / 2, y0 + 32, 34, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(x0 + w / 2 - 2, y0 + 2, 4, 14);
      ctx.fillStyle = '#e8e0cc';
      ctx.fillRect(x0 + 8, y0 + 8, 14, h - 30);
      ctx.fillStyle = '#2e8b57';
      ctx.beginPath();
      ctx.moveTo(x0 + 15, y0 + 8);
      ctx.lineTo(x0 + 8, y0 - 6);
      ctx.lineTo(x0 + 22, y0 - 6);
      ctx.closePath();
      ctx.fill();
      return;
    }
    if (d.id === 'lapangan') {
      // Football field: mowed stripes, lines, two goals.
      ctx.fillStyle = '#79a94e';
      ctx.fillRect(x0 + 8, y0 + 8, w - 16, h - 16);
      ctx.fillStyle = '#8cbf60';
      for (let i = 0; i < 5; i++) ctx.fillRect(x0 + 8 + i * ((w - 16) / 5), y0 + 8, (w - 16) / 10, h - 16);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 20, y0 + 20, w - 40, h - 40);
      ctx.beginPath();
      ctx.moveTo(x0 + w / 2, y0 + 20);
      ctx.lineTo(x0 + w / 2, y0 + h - 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x0 + w / 2, y0 + h / 2, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(x0 + 14, y0 + h / 2 - 22, 6, 44);
      ctx.fillRect(x0 + w - 20, y0 + h / 2 - 22, 6, 44);
      return;
    }
    if (d.id === 'pasar') {
      // Market stalls: striped awnings in a row.
      const cols = ['#e74c3c', '#f39c12', '#27ae60', '#2980b9'];
      for (let i = 0; i < 4; i++) {
        const sx = x0 + 14 + i * ((w - 28) / 4);
        ctx.fillStyle = '#8a6d4b';
        ctx.fillRect(sx, y0 + 40, (w - 28) / 4 - 8, 34);
        ctx.fillStyle = cols[i % 4];
        ctx.beginPath();
        ctx.moveTo(sx - 4, y0 + 42);
        ctx.lineTo(sx + (w - 28) / 8, y0 + 18);
        ctx.lineTo(sx + (w - 28) / 4 - 4, y0 + 42);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(['SAYUR', 'BUAH', 'IKAN', 'BUMBU'][i], sx + (w - 28) / 8 - 4, y0 + 62);
      }
      return;
    }
    // Default: a house/shop with a pitched roof and a sign.
    const roofColors = { warteg: '#b03a2e', ronda: '#5d6d7e', bengkel: '#2c3e70', jembatan: '#7d5a3c' };
    ctx.fillStyle = '#f5e6c8';
    ctx.fillRect(x0 + 12, y0 + 34, w - 24, h - 46);
    ctx.fillStyle = roofColors[d.id] || '#b03a2e';
    ctx.beginPath();
    ctx.moveTo(x0 + 4, y0 + 38);
    ctx.lineTo(x0 + w / 2, y0 + 6);
    ctx.lineTo(x0 + w - 4, y0 + 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x0 + w / 2 - 12, y0 + h - 26, 24, 26);
    // Sign board with the district name, bilingual: Indonesian + English.
    ctx.fillStyle = '#fff8e7';
    ctx.fillRect(x0 + w / 2 - 52, y0 + 44, 104, 36);
    ctx.strokeStyle = '#6b4a2f';
    ctx.strokeRect(x0 + w / 2 - 52, y0 + 44, 104, 36);
    ctx.fillStyle = '#333';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.label, x0 + w / 2, y0 + 58);
    ctx.fillStyle = '#666';
    ctx.font = '9px sans-serif';
    ctx.fillText(d.labelEn || '', x0 + w / 2, y0 + 73);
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
    // Route: the road from the player to the warteg.
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(mx + world.player.x * sx, my + world.player.y * sy);
    const warteg = DISTRICTS[0];
    ctx.lineTo(mx + (warteg.x + warteg.w / 2) * TILE * sx, my + (warteg.y + warteg.h / 2) * TILE * sy);
    ctx.stroke();
    ctx.setLineDash([]);
    // Player dot.
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.arc(mx + world.player.x * sx, my + world.player.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('PETA KAMPUNG / MAP', mx, my - 8);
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
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`MEMANCING: ${fishing.fish.name} — tekan SPASI di zona hijau!`, canvas.width / 2, by - 14);
    ctx.fillStyle = '#33506b';
    ctx.fillRect(bx, by, bw, bh);
    const zx = bx + (fishing.zoneAt - fishing.zoneW / 2) * bw;
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(zx, by, fishing.zoneW * bw, bh);
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(bx + fishing.pos * bw - 3, by - 4, 6, bh + 8);
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.fillText(`Percobaan ${fishing.tries + 1}/3`, canvas.width / 2, by + bh + 20);
  }

  function draw(view, screen, t) {
    const { world, neighbours, customers, toasts, fishing } = view;
    const { map, state, player } = world;
    const cam = cameraFor(player);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    const x0 = Math.max(0, Math.floor(cam.x / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE));
    const x1 = Math.min(MAP_W - 1, Math.ceil((cam.x + canvas.width) / TILE));
    const y1 = Math.min(MAP_H - 1, Math.ceil((cam.y + canvas.height) / TILE));
    // Ground.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const tile = tileAt(map, x, y);
        ctx.fillStyle = GROUND_COLORS[tile];
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        if (tile === T_WATER) {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1;
          const wob = Math.sin(t * 2 + y * 1.3 + x * 0.7) * 3;
          ctx.beginPath();
          ctx.moveTo(x * TILE + 4, y * TILE + 16 + wob);
          ctx.lineTo(x * TILE + 28, y * TILE + 16 + wob);
          ctx.stroke();
        }
        // Wildflowers: small but clearly flowers — a stem, five petals and a
        // yellow heart — so the grass reads as planted, never as static.
        if (tile === T_GRASS && (x * 5 + y * 11) % 17 === 0) {
          const fx = x * TILE + 16;
          const fy = y * TILE + 16;
          const petal = ['#e84393', '#f1c40f', '#ffffff', '#e67e22'][(x + y) % 4];
          ctx.fillStyle = '#2e7d32';
          ctx.fillRect(fx - 1, fy - 2, 2, 8);
          ctx.fillStyle = petal;
          for (const [ox, oy] of [[-4, -4], [4, -4], [0, -8], [-5, 1], [5, 1]]) {
            ctx.beginPath();
            ctx.arc(fx + ox, fy + oy, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#f1c40f';
          ctx.beginPath();
          ctx.arc(fx, fy - 3, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (tile === T_ROAD) {
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(x * TILE + 14, y * TILE + 14, 4, 4);
        }
      }
    }
    // District floors tint + labels on the ground.
    for (const d of DISTRICTS) {
      ctx.fillStyle = d.ground;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(d.x * TILE, d.y * TILE, d.w * TILE, d.h * TILE);
      ctx.globalAlpha = 1;
    }
    // Houses and trees.
    for (const h of map.houses) {
      ctx.fillStyle = h.color;
      ctx.fillRect(h.x * TILE, h.y * TILE, h.w * TILE, h.h * TILE);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(h.x * TILE, h.y * TILE, h.w * TILE, 6);
    }
    for (const tr of map.trees) {
      if (tr.x < x0 - 1 || tr.x > x1 + 1 || tr.y < y0 - 1 || tr.y > y1 + 1) continue;
      const cx = tr.x * TILE + 16;
      const cy = tr.y * TILE + 16;
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(cx - 2, cy + 2, 4, 10);
      ctx.fillStyle = tr.big ? '#3f7a34' : '#4e8a3e';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, tr.big ? 15 : 11, 0, Math.PI * 2);
      ctx.fill();
    }
    // Kampung decorations (visual only): flower beds, vegetable gardens,
    // benches, lamps, ponds, haystacks, chicken coops.
    for (const d of map.decor || []) {
      const dx = d.x * TILE;
      const dy = d.y * TILE;
      if (d.x < x0 - 2 || d.x > x1 + 2 || d.y < y0 - 2 || d.y > y1 + 2) continue;
      if (d.kind === 'flowers') {
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(dx + 4, dy + 6, 56, 44);
        const cols = ['#e84393', '#f1c40f', '#ffffff', '#e67e22', '#9b59b6'];
        for (let i = 0; i < 10; i++) {
          const fx = dx + 12 + (i % 5) * 10;
          const fy = dy + 14 + Math.floor(i / 5) * 18;
          ctx.fillStyle = cols[(i + d.x + d.y) % 5];
          ctx.beginPath();
          ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f1c40f';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.kind === 'garden') {
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(dx + 4, dy + 8, 88, 44);
        for (let r = 0; r < 3; r++) {
          ctx.fillStyle = r % 2 ? '#4e8a3e' : '#6fbf4a';
          for (let c = 0; c < 7; c++) {
            ctx.beginPath();
            ctx.arc(dx + 14 + c * 11, dy + 18 + r * 13, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (d.kind === 'bench') {
        ctx.fillStyle = '#8a6d4b';
        ctx.fillRect(dx + 6, dy + 22, 52, 6);
        ctx.fillRect(dx + 6, dy + 10, 52, 5);
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(dx + 10, dy + 28, 5, 10);
        ctx.fillRect(dx + 48, dy + 28, 5, 10);
      } else if (d.kind === 'lamp') {
        ctx.fillStyle = '#333';
        ctx.fillRect(dx + 28, dy + 6, 4, 40);
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.arc(dx + 30, dy + 6, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 215, 106, 0.25)';
        ctx.beginPath();
        ctx.arc(dx + 30, dy + 6, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'pond') {
        ctx.fillStyle = '#4f8fb5';
        ctx.beginPath();
        ctx.ellipse(dx + 32, dy + 28, 28, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(dx + 32, dy + 28, 20, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#2e7d32';
        ctx.beginPath();
        ctx.moveTo(dx + 8, dy + 44);
        ctx.lineTo(dx + 6, dy + 30);
        ctx.moveTo(dx + 56, dy + 44);
        ctx.lineTo(dx + 58, dy + 30);
        ctx.stroke();
      } else if (d.kind === 'hay') {
        ctx.fillStyle = '#d9a441';
        ctx.beginPath();
        ctx.moveTo(dx + 32, dy + 4);
        ctx.lineTo(dx + 54, dy + 44);
        ctx.lineTo(dx + 10, dy + 44);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#a87c2a';
        ctx.beginPath();
        ctx.moveTo(dx + 32, dy + 12);
        ctx.lineTo(dx + 20, dy + 40);
        ctx.moveTo(dx + 32, dy + 12);
        ctx.lineTo(dx + 44, dy + 40);
        ctx.stroke();
      } else if (d.kind === 'coop') {
        ctx.fillStyle = '#8a6d4b';
        ctx.fillRect(dx + 8, dy + 20, 48, 30);
        ctx.fillStyle = '#b03a2e';
        ctx.beginPath();
        ctx.moveTo(dx + 4, dy + 22);
        ctx.lineTo(dx + 32, dy + 4);
        ctx.lineTo(dx + 60, dy + 22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(dx + 16, dy + 54, 5, 0, Math.PI * 2);
        ctx.arc(dx + 48, dy + 56, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.arc(dx + 16, dy + 48, 2, 0, Math.PI * 2);
        ctx.arc(dx + 48, dy + 50, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // District buildings.
    for (const d of DISTRICTS) drawBuilding(d, t);
    // Pennant banners strung across the warteg and the market — the kampung's
    // colours, visible from anywhere on the map.
    const bannerCols = ['#e74c3c', '#f1c40f', '#2ecc71', '#2980b9', '#e84393'];
    for (const d of [DISTRICTS[0], DISTRICTS[3]]) {
      const y = d.y * TILE + 4;
      for (let i = 0; i < d.w * 2; i++) {
        const x = d.x * TILE + 8 + i * 16;
        ctx.fillStyle = bannerCols[i % bannerCols.length];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12, y);
        ctx.lineTo(x + 6, y + 10);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Festival decorations on day 3 evening at the lapangan.
    if (state.day === 3 && hourOf(state.clock) >= 17) {
      const lap = DISTRICTS.find((d) => d.id === 'lapangan');
      const cols = ['#e74c3c', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];
      for (let i = 0; i < 10; i++) {
        const lx = lap.x * TILE + 20 + i * 40;
        const ly = lap.y * TILE + 16 + Math.sin(t * 2 + i) * 3;
        ctx.fillStyle = cols[i % 5];
        ctx.beginPath();
        ctx.arc(lx, ly, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd76a';
        ctx.fillRect(lx - 1, ly + 7, 2, 5);
      }
      // Fireworks.
      for (let i = 0; i < 3; i++) {
        const fx = lap.x * TILE + 60 + i * 140;
        const fy = lap.y * TILE - 30 + Math.sin(t * 3 + i * 2) * 8;
        ctx.strokeStyle = cols[(i + 2) % 5];
        ctx.lineWidth = 2;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(fx + Math.cos(ang) * 18, fy + Math.sin(ang) * 18);
          ctx.stroke();
        }
      }
    }
    // Rush customers waiting at the warteg.
    if (customers) {
      for (const c of customers) {
        drawPerson(c.x, c.y, c.shirt, null, { t });
        // Order bubble.
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(c.x + 16, c.y - 42, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#333';
        ctx.stroke();
        ctx.fillStyle = '#333';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.short || '?', c.x + 16, c.y - 38);
        // Patience bar.
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(c.x - 14, c.y - 32, 28, 4);
        ctx.fillStyle = c.patience > 10 ? '#2ecc71' : '#e74c3c';
        ctx.fillRect(c.x - 14, c.y - 32, Math.max(0, 28 * (c.patience / 30)), 4);
      }
    }
    // Neighbours.
    for (const n of neighbours) {
      drawPerson(n.tx * TILE + 16, n.ty * TILE + 16, n.shirt, n.name, { scarf: n.id === 'tini' ? '#c0392b' : '#3a2a1a', t });
    }
    // Player Sari.
    drawPerson(player.x, player.y, '#e84393', 'Sari', {
      scarf: '#e84393', moving: player.moving, t, bike: state.onBike,
    });
    // Toasts (floating world text).
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    for (const toast of toasts || []) {
      ctx.globalAlpha = Math.max(0, 1 - toast.age / 2.5);
      ctx.fillStyle = '#fff';
      ctx.fillText(toast.text, player.x, player.y - 58 - toast.age * 12);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Day/night tint.
    const light = daylight(state.clock);
    if (light < 0.95) {
      ctx.fillStyle = `rgba(10, 16, 48, ${(0.95 - light) * 0.45})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    // Warm dusk tint.
    if (hourOf(state.clock) >= 17 && hourOf(state.clock) < 19.5) {
      ctx.fillStyle = 'rgba(255, 140, 60, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    drawMinimap(world, view);
    drawFishingBar(fishing);
  }

  return { draw, resize, cameraFor };
}
