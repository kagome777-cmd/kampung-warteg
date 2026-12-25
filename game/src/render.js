// 3D low-poly renderer for Kampung Warteg — software 3D on the 2D canvas.
// Same interface as the old 2D renderer: createRenderer(canvas) returns
// { draw, resize, cameraFor, pickGround }. Game logic is untouched; only the
// painting changes. All art is procedural (boxes/prisms/cylinders) plus
// Sculta GLB meshes (game/src/assets3d.js) — no image files, no WebGL.
// Style: A Short Hike / Townscaper — cozy, bright, charming. Perspective
// follow camera, south of the player looking north (building fronts + signs
// face south). Warm sun + cool fill, flat shading, one shared palette.
import {
  TILE, MAP_W, MAP_H, DISTRICTS, RIVER,
} from './config.js';
import {
  T_GRASS, T_ROAD, T_WATER, T_BRIDGE, T_FLOOR, T_WALL, tileAt, districtAt,
} from './world.js';
import { clockText, daylight, hourOf } from './world.js';
import {
  PAL, buildStatic, buildPerson, placePerson, pushTri, pushQuad, pushBox, pushBlob, BIKE_TRIS,
} from './render3d.js';

// Font: Noto Sans (clean, readable) with graceful fallbacks — the old
// plain `sans-serif` resolved to DejaVu on Linux, which reads wide and
// clunky (Uchul correction: "font jelek, ganti"). Canvas text and the DOM
// share this stack so HUD, signs, tags and bubbles all match.
const FONT = "'Poppins','Noto Sans','Liberation Sans','Segoe UI','Trebuchet MS',Verdana,sans-serif";

// Food glyphs for order bubbles (Uchul correction: "Nasi/Sayur bentuk
// makanan, bukan orang") — the bubble shows the dish as a tiny food
// pictogram next to the word, so an order reads as food, not just a label
// on a person. Kind + mound colour by the dish's first word.
function foodIconFor(short) {
  switch (short) {
    case 'Nasi': return ['bowl', '#fff8e7'];
    case 'Sayur': return ['leaf', '#27ae60'];
    case 'Ayam': return ['drum', '#a0522d'];
    case 'Mie': return ['bowl', '#f1c40f'];
    case 'Tempe': return ['block', '#8a6d4b'];
    case 'Soto': return ['bowl', '#e67e22'];
    case 'Es': return ['glass', '#5dade2'];
    case 'Kopi': return ['glass', '#6b4a2f'];
    default: return ['bowl', '#f1c40f'];
  }
}
function drawFoodIcon(ctx, cx, cy, kind, col, r) {
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === 'bowl') {
    // White bowl (lower half-disc) + coloured food mound (upper dome).
    ctx.fillStyle = '#f5efe0';
    ctx.beginPath(); ctx.arc(0, 1, r * 0.95, 0, Math.PI); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#8a6d4b'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 1, r * 0.95, 0, Math.PI); ctx.stroke();
  } else if (kind === 'leaf') {
    // Leafy vegetables: three green leaves + a pale stem.
    ctx.fillStyle = '#1e8449';
    ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.45, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a8e6a1'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, r * 0.4); ctx.lineTo(0, r * 0.9); ctx.stroke();
  } else if (kind === 'drum') {
    // Chicken drumstick: brown meat oval + white bone.
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(-r * 0.15, r * 0.1, r * 0.65, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r * 0.35, -r * 0.2); ctx.lineTo(r * 0.8, -r * 0.6); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(r * 0.85, -r * 0.65, r * 0.22, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'glass') {
    // Drink glass: coloured trapezoid + white foam top.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, -r * 0.7); ctx.lineTo(r * 0.6, -r * 0.7);
    ctx.lineTo(r * 0.45, r * 0.8); ctx.lineTo(-r * 0.45, r * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-r * 0.6, -r * 0.85, r * 1.2, r * 0.3);
  } else { // 'block' — tempe: brown block with a pale cut face.
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(-r * 0.7, -r * 0.5, r * 1.4, r, 2); ctx.fill();
    ctx.fillStyle = '#d9c39a';
    ctx.beginPath(); ctx.roundRect(-r * 0.7, -r * 0.5, r * 1.4, r * 0.4, 2); ctx.fill();
  }
  ctx.restore();
}

// ---------- tiny 3D math ----------
function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vcross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vnorm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// Sun: warm, from the south-east and high.
const SUN = vnorm([0.45, 0.85, 0.55]);
const NEAR = 2;

// Camera: south of the player, looking north, ~50° down, 55° vertical FOV.
// zoom < 1 moves the camera closer (same angle) so staged shots read
// bigger: characters and the motorbike stop being tiny blocks at 1280px.
// Live play always uses zoom 1.
// pitchDeg lowers the camera for a 3/4 hero angle (35° for staged shots:
// the 50° top-down view made block heads dominate and hid faces,
// ponytails, aprons and food). (E,S,T) interpolate so 50° reproduces the
// old framing exactly; sideOffset shifts the eye sideways for a gentle
// 3/4 (a 70-unit offset at ~400 distance is ~10°). Live play keeps 50°/0.
function makeCamera(player, W, H, zoom = 1, pitchDeg = 50, sideOffset = 0) {
  const p = Math.max(20, Math.min(50, pitchDeg));
  const E = 380 - (50 - p) * 6.67;
  const S = 250 + (50 - p) * 7.33;
  const T = 70 - (50 - p) * 2;
  const eye = [player.x + sideOffset * zoom, E * zoom, player.y + S * zoom];
  const target = [player.x, 0, player.y - T * zoom];
  const f = vnorm(vsub(target, eye));
  const r = vnorm(vcross(f, [0, 1, 0]));
  const u = vcross(r, f);
  const tanV = Math.tan((55 * Math.PI) / 360);
  const tanH = tanV * (W / H);
  return { eye, f, r, u, tanV, tanH, W, H };
}
function toCam(cam, p) {
  const d = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]];
  return [vdot(d, cam.r), vdot(d, cam.u), vdot(d, cam.f)];
}
function project(cam, c) {
  // c: camera-space [x, y, z]. Returns [sx, sy] or null if behind near.
  if (c[2] < NEAR) return null;
  const sx = cam.W / 2 + (c[0] / (c[2] * cam.tanH)) * (cam.W / 2);
  const sy = cam.H / 2 - (c[1] / (c[2] * cam.tanV)) * (cam.H / 2);
  return [sx, sy];
}
// Clip a triangle (3 camera-space points) against cz >= NEAR.
// Returns a list of triangles (each 3 points) or [].
function clipTri(p0, p1, p2) {
  // Sutherland–Hodgman against the single plane z >= NEAR.
  const input = [p0, p1, p2];
  const output = [];
  for (let i = 0; i < input.length; i++) {
    const cur = input[i];
    const prev = input[(i + input.length - 1) % input.length];
    const curIn = cur[2] >= NEAR;
    const prevIn = prev[2] >= NEAR;
    if (curIn) {
      if (!prevIn) output.push(intersect(prev, cur));
      output.push(cur);
    } else if (prevIn) {
      output.push(intersect(prev, cur));
    }
  }
  if (output.length < 3) return [];
  // Fan-triangulate.
  const tris = [];
  for (let i = 1; i < output.length - 1; i++) tris.push([output[0], output[i], output[i + 1]]);
  return tris;
}
function intersect(a, b) {
  const t = (NEAR - a[2]) / (b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
}
// Ground point under a screen pixel (for click-to-serve). Returns {x, y}
// in world (2D) coords, or null if the ray points at the sky.
function groundAt(cam, sx, sy) {
  const dx = ((sx - cam.W / 2) / (cam.W / 2)) * cam.tanH;
  const dy = ((cam.H / 2 - sy) / (cam.H / 2)) * cam.tanV;
  // World direction = r*dx + u*dy + f*1.
  const dir = [
    cam.r[0] * dx + cam.u[0] * dy + cam.f[0],
    cam.r[1] * dx + cam.u[1] * dy + cam.f[1],
    cam.r[2] * dx + cam.u[2] * dy + cam.f[2],
  ];
  if (dir[1] >= -0.001) return null;
  const t = -cam.eye[1] / dir[1];
  if (t < 0) return null;
  return { x: cam.eye[0] + dir[0] * t, y: cam.eye[2] + dir[2] * t };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let staticScene = null;
  let staticSeed = -1;
  // Fill-string cache, persistent across frames (see fillFor in draw()).
  const fillCache = new Map();

  function resize() {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(r.width));
    canvas.height = Math.max(240, Math.floor(r.height));
  }
  resize();
  window.addEventListener('resize', resize);

  /** Camera: centre on the player, clamped to the map. (2D-compat stub.) */
  function cameraFor(player) {
    return { x: 0, y: 0 };
  }
  function pickGround(sx, sy, player) {
    const cam = makeCamera(player, canvas.width, canvas.height);
    return groundAt(cam, sx, sy);
  }

  // ---- screen-space overlays (from the 2D renderer) ----
  function drawMinimap(world, view) {
    const mw = 168;
    const mh = Math.round((168 * MAP_H) / MAP_W);
    // Bottom-left corner (bridge-dusk shot only): the top-right minimap
    // covered the SAYUR/BUAH signs and Wulan's label (Paddy audit 9.5/10
    // point 3). The bottom-left foreground is empty grass/dirt path.
    // Bottom-right corner (map shot, round 7): the top-right minimap
    // covered the IKAN sign and the right house roof (Paddy audit 9.5/10
    // round 6); the bottom-right foreground is empty dirt road, clear of
    // the stalls, the trio and the interaction pill (bottom-centre).
    const bl = view.minimapCorner === 'bl';
    const br = view.minimapCorner === 'br';
    const mx = bl ? 12 : canvas.width - mw - 12;
    const my = bl || br ? canvas.height - mh - 12 : 100;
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
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(mx + world.player.x * sx, my + world.player.y * sy);
    const warteg = DISTRICTS[0];
    ctx.lineTo(mx + (warteg.x + warteg.w / 2) * TILE * sx, my + (warteg.y + warteg.h / 2) * TILE * sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.arc(mx + world.player.x * sx, my + world.player.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px ' + FONT;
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
    ctx.font = 'bold 14px ' + FONT;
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
    ctx.font = '12px ' + FONT;
    ctx.fillText(`Percobaan ${fishing.tries + 1}/3`, canvas.width / 2, by + bh + 20);
  }

  function draw(view, screen, t) {
    // Perf probe hook (read by tools/fps-probe.mjs): rolling average of
    // the draw() wall time, so the FPS work can be measured directly
    // instead of via the noisy headless rAF rate.
    const t0 = performance.now();
    const { world, neighbours, customers, toasts, fishing } = view;
    const { map, state, player } = world;
    const W = canvas.width, H = canvas.height;
    const cam = makeCamera(player, W, H, view.camZoom || 1, view.camPitch || 50, view.camSide || 0);
    // charScale > 1 (staged shots only) enlarges every person relative to
    // the buildings, so kerudung/apron/peci/sash read at screenshot size
    // instead of the whole neighbour collapsing into one coloured block
    // (Paddy audit 8.5/10: "karakter masih terbaca balok berwarna").
    // Locked character scale (design: adult 1.7 units; house 6-8 wide, roof
    // peak up to 4.5 — so 1 unit = 20 game units via the Roblox house GLB
    // at scale 15, 6.02u -> 120u, round 8). buildPerson is ~56 units tall, so
    // 1.7u = 34 game units -> PERSON_SCALE 0.60. Gomen correction Dec 25
    // ~14:41 WIB ("itu karaktenya kegedean"): rounds 2-4 enlarged the
    // character (1.15x base, 1.25x charScale in shots = 1.44x, ~81 units,
    // as tall as a house) for readability. Readability now comes from
    // the 3/4 camera + staging, NOT from enlarging the character.
    // charScale (view) stays 1 in shots and live play.
    const PERSON_SCALE = 0.60;
    const cs = view.charScale || 1;
    const light = daylight(state.clock);
    const hour = hourOf(state.clock);
    const dusk = hour >= 17 && hour < 19.5;
    const night = light < 0.9;

    if (!staticScene || staticSeed !== world.seed) {
      staticScene = buildStatic(map);
      staticSeed = world.seed;
    }
    const { ground, objects, shadows, signs, glow } = staticScene;

    // Visible ground bbox (screen corners -> y=0), expanded for tall objects.
    // Round 8 fix: when ANY corner ray points at the sky (its groundAt is
    // null), the bbox from the remaining corners COLLAPSES to the near
    // foreground and culls the far north of the map — at pitch 26 the top
    // ray points 1.5 deg ABOVE horizontal, so the top two corners are null
    // and the warteg building (z 431..624) is culled while its counter
    // (z 656+) survives: the floating-sign regression of round 7. The
    // visible ground then extends to the horizon, so fall back to the
    // generous whole-map bbox whenever any corner is null (bounded perf
    // cost, only on shallow-pitch frames).
    const corners = [
      groundAt(cam, 0, 0), groundAt(cam, W, 0),
      groundAt(cam, 0, H), groundAt(cam, W, H),
    ].filter(Boolean);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const c of corners) {
      minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
      minZ = Math.min(minZ, c.y); maxZ = Math.max(maxZ, c.y);
    }
    if (corners.length < 4) { minX = -400; maxX = 2000; minZ = -400; maxZ = 1600; }
    const M = 160;
    minX -= M; maxX += M; minZ -= M; maxZ += M;
    const inView = (tri) => {
      // Static tris carry a precomputed XZ bbox at indices 20-23
      // (see finalizeTris); dynamic tris fall back to computing it.
      if (tri.length >= 24) {
        return tri[21] >= minX && tri[20] <= maxX && tri[23] >= minZ && tri[22] <= maxZ;
      }
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < 3; i++) {
        x0 = Math.min(x0, tri[i * 3]); x1 = Math.max(x1, tri[i * 3]);
        z0 = Math.min(z0, tri[i * 3 + 2]); z1 = Math.max(z1, tri[i * 3 + 2]);
      }
      return x1 >= minX && x0 <= maxX && z1 >= minZ && z0 <= maxZ;
    };

    // ---- assemble the dynamic triangles (characters, bike, water, festival)
    const dyn = [];
    const dynShadows = [];
    const personCache = {};
    function personFor(spec) {
      const key = [spec.shirt, spec.kerudung || '', spec.peci ? 'peci' : '', spec.cap || '', spec.apron ? 'apron:' + (spec.apronColor || '') + ':' + (spec.apronOutline || '') : '', spec.headband || '', spec.strawHat ? 'straw' : '', spec.sash || '', spec.basket ? 'basket' : '', spec.pants || '', spec.ponytail ? 'pony' : '', spec.sanggul ? 'sanggul' : '', spec.mustache ? 'must' : '', spec.sarong || '', spec.helmetInHand || '', spec.slingBag ? 'sling' : '', spec.daster ? 'daster' : '', spec.tie || '', spec.folder ? 'folder' : '', spec.fishingRod ? 'rod' : '', spec.rantang ? 'rantang' : '', spec.reversedCap || '', spec.full ? 'full' : ''].join('|');
      if (!personCache[key]) personCache[key] = buildPerson(spec);
      return personCache[key];
    }
    // Distinct silhouette per neighbour (Paddy audit 8.5/10: "karakter
    // balok seragam"). Accessories follow the authoritative design file
    // (desain-map-karakter-kampung-warteg.md) — green kebaya + sanggul +
    // apron for Bu Tini, white shirt + peci + checkered sarong + mustache
    // for Pak RT (NO gold sash), green ojek jacket + helmet in hand + sling
    // bag for Dimas, flower daster + basket for Mbak Wulan, red/blue
    // football shirts (one reversed cap) for the twins, caping + fishing
    // rod for Pakde Karso, neat shirt + loose tie + folder for Pak Bram —
    // plus a distinct scale and pants colour each, so no two neighbours
    // read as the same block.
    const NEIGHBOUR_STYLE = {
      tini: { sanggul: true, apron: true, apronColor: '#f5efe0', apronOutline: '#145a32', pants: '#5a3d26', scale: 1.15, full: true },
      sobri: { peci: true, mustache: true, sarong: '#f5f5f5', pants: '#2a2a3a', scale: 1.18 },
      dimas: { helmetInHand: '#27ae60', slingBag: true, pants: '#2c3e70', scale: 1.12 },
      wulan: { daster: true, basket: true, pants: '#4a3a2a', scale: 1.08 },
      raka: { headband: '#e74c3c', pants: '#2c3e70', scale: 0.98 },
      riki: { reversedCap: '#2980b9', pants: '#1a1a2a', scale: 0.98 },
      karso: { strawHat: true, fishingRod: true, pants: '#5a4a3a', scale: 1.1 },
      bram: { tie: '#c0392b', folder: true, pants: '#2a2a3a', scale: 1.12 },
      sari2: { kerudung: '#16a085', pants: '#3a3a4a', scale: 1.08 },
    };
    // Neighbours (face south, toward the camera).
    const nameSpots = [];
    for (const n of neighbours) {
      const st = NEIGHBOUR_STYLE[n.id] || {};
      const spec = {
        shirt: n.shirt,
        kerudung: st.kerudung || null,
        peci: !!st.peci,
        cap: st.cap || null,
        apron: !!st.apron,
        apronColor: st.apronColor || null,
        apronOutline: st.apronOutline || null,
        headband: st.headband || null,
        strawHat: !!st.strawHat,
        sash: st.sash || null,
        basket: !!st.basket,
        ponytail: !!st.ponytail,
        sanggul: !!st.sanggul,
        mustache: !!st.mustache,
        sarong: st.sarong || null,
        helmetInHand: st.helmetInHand || null,
        slingBag: !!st.slingBag,
        daster: !!st.daster,
        tie: st.tie || null,
        folder: !!st.folder,
        fishingRod: !!st.fishingRod,
        rantang: !!st.rantang,
        reversedCap: st.reversedCap || null,
        full: !!st.full,
        pants: st.pants || '#3a3a4a',
        phase: 0, moving: false,
      };
      const tris = personFor(spec);
      const px = n.tx * TILE + 16, pz = n.ty * TILE + 16;
      // st.scale is a RELATIVE variety factor (1.15 = normal adult, twins
      // 0.98 shorter); normalise it to the locked PERSON_SCALE above.
      const sc = ((st.scale || 1.15) / 1.15) * PERSON_SCALE * cs;
      placePerson(dyn, tris, px, pz, 0, sc);
      dynShadows.push({ x: px, z: pz, w: 16, d: 9 });
      nameSpots.push({ x: px, y: 56 * sc + 6, z: pz, name: n.name });
    }
    // Rush customers (face south, toward the counter/camera). Give each a
    // different accessory + pants colour (same "no uniform blocks" rule as
    // the neighbours) so the lunch crowd reads as distinct villagers.
    const bubbleSpots = [];
    const custAcc = [
      { kerudung: '#8e44ad' }, { cap: '#2c3e70' }, { headband: '#e74c3c' },
      { strawHat: true }, { kerudung: '#16a085' },
    ];
    const custPants = ['#3a3a4a', '#2a2a3a', '#5a4a3a', '#1a1a2a', '#4a3a2a'];
    if (customers) {
      for (let i = 0; i < customers.length; i++) {
        const c = customers[i];
        const a = custAcc[i % custAcc.length];
        const tris = personFor({
          shirt: c.shirt, pants: custPants[i % custPants.length],
          kerudung: a.kerudung || null, cap: a.cap || null,
          headband: a.headband || null, strawHat: !!a.strawHat,
          phase: 0, moving: false,
        });
        placePerson(dyn, tris, c.x, c.y, 0, PERSON_SCALE * cs);
        dynShadows.push({ x: c.x, z: c.y, w: 16, d: 9 });
        bubbleSpots.push({ x: c.x, y: 56 * PERSON_SCALE * cs + 8, z: c.y, short: c.short || '?', patience: c.patience });
      }
    }
    // Player Sari (design: yellow shirt, jeans, ponytail, blue apron at
    // the warteg, small rantang in hand — NO kerudung, NO motor; she walks
    // everywhere). Faces her walking direction.
    {
      const spec = { shirt: '#f1c40f', pants: '#2c3e70', ponytail: true, apron: true, apronColor: '#2980b9', apronOutline: '#1a5276', rantang: true, phase: view.walkPhase != null ? view.walkPhase : t * 10, moving: view.walkPhase != null ? true : player.moving };
      const tris = personFor(spec);
      // view.playerRotY (staged shots only) faces Sari toward the camera
      // (0 = south) so her face, yellow shirt, blue apron and rantang read
      // in every hero shot; live play keeps the east/west walk facing.
      const rotY = view.playerRotY != null ? view.playerRotY : (player.dir >= 0 ? Math.PI / 2 : -Math.PI / 2);
      // Ground height under the player: the bridge deck top is y=8, plain
      // ground is y=0. The old bike sat at y=0 and sank 8 units into the
      // deck, so on the bridge only its top half showed — the motor-dusk
      // shot read as "no motor" (Paddy audit 8/10).
      const ptx = Math.floor(player.x / TILE), pty = Math.floor(player.y / TILE);
      const groundY = tileAt(map, ptx, pty) === T_BRIDGE ? 8 : 0;
      if (state.onBike) {
        // Motorbike under Sari. 2.2x scale: at 1.5x the 34-unit bike was
        // still mostly hidden behind Sari's body and its wheels read as
        // ~6px dots (Paddy audit 8.5/10: "motor masih kecil dan tertutup
        // Sari, roda/jok/stang tidak kebaca"). At 2.2x the wheels stick
        // out ~26 units on each side of her. view.bikeRotY (staged shots
        // only) turns the bike to a 3/4 angle so the front wheel, tank and
        // handlebars all read instead of a flat side profile.
        const bikeRot = view.bikeRotY != null ? view.bikeRotY : (player.dir >= 0 ? 0 : Math.PI);
        placeBike(dyn, player.x, player.y, bikeRot, 2.2, groundY);
        placePerson(dyn, tris, player.x, player.y, bikeRot + Math.PI / 2, PERSON_SCALE * cs, groundY + 6);
      } else {
        placePerson(dyn, tris, player.x, player.y, rotY, PERSON_SCALE * cs, groundY);
      }
      dynShadows.push({ x: player.x, z: player.y, w: 16, d: 9 });
      nameSpots.push({ x: player.x, y: 56 * PERSON_SCALE * cs + 6 + (state.onBike ? 6 : 0), z: player.y, name: 'Sari' });
    }
    // Parked motorbike (Uchul correction: "Sari tanpa motor/sepeda") —
    // staged shots where Sari is on foot (rush, ronda-night) park her bike
    // beside her so she is always seen WITH a vehicle, never without one.
    // view.parkedBike = {x, z, rotY}; same 2.2x scale as the ridden bike.
    if (view.parkedBike && !state.onBike) {
      const pb = view.parkedBike;
      const ptx2 = Math.floor(pb.x / TILE), pty2 = Math.floor(pb.z / TILE);
      const gy2 = tileAt(map, ptx2, pty2) === T_BRIDGE ? 8 : 0;
      placeBike(dyn, pb.x, pb.z, pb.rotY || 0, 2.2, gy2);
      dynShadows.push({ x: pb.x, z: pb.z, w: 30, d: 18 });
    }
    // Water shimmer streaks on the river (animated).
    for (let i = 0; i < 10; i++) {
      const sx = 60 + i * 150 + Math.sin(t * 2 + i * 1.3) * 6;
      const sz = (RIVER.y0 + 1.5) * TILE + ((i % 3) - 1) * 30;
      pushQuad(dyn, [sx, 0.2, sz], [sx + 44, 0.2, sz], [sx + 44, 0.2, sz + 3], [sx, 0.2, sz + 3], hexRgb('#7fb5d4'));
    }
    // Festival decorations on day 3 evening at the lapangan.
    if (state.day === 3 && hour >= 17) {
      const lap = DISTRICTS.find((d) => d.id === 'lapangan');
      const cols = ['#e74c3c', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];
      for (let i = 0; i < 10; i++) {
        const lx = lap.x * TILE + 20 + i * 40;
        const lz = lap.y * TILE + 16;
        const ly = 100 + Math.sin(t * 2 + i) * 4;
        pushBlob(dyn, lx, ly, lz, 7, hexRgb(cols[i % 5]));
      }
    }

    // ---- project + shade + collect draw commands ----
    // A draw command: [sx0,sy0,sx1,sy1,sx2,sy2, fillStyle, depth, layer]
    const cmds = [];
    const lightF = 0.55 + 0.45 * light; // global daylight factor
    // Fill-string cache: the fill depends on (r,g,b, shade) and the per-frame
    // (lightF, dusk). Quantize shade + lightF so repeated tris share strings
    // instead of rebuilding `rgb(...)` for every tri every frame.
    const lq = Math.round(lightF * 40);
    const duskBit = dusk ? 1 : 0;
    const wr = dusk ? 1.15 : 1, wb = dusk ? 0.84 : 1;
    const fBase = lightF * (dusk ? 1.06 : 1);
    function fillFor(r, g, b, shade) {
      const sq = Math.round(shade * 40);
      const key = (((((r * 256 + g) * 256 + b) * 41 + sq) * 41 + lq) * 2) + duskBit;
      let s = fillCache.get(key);
      if (s === undefined) {
        const f = shade * fBase;
        s = `rgb(${Math.min(255, Math.round(r * f * wr))},${Math.min(255, Math.round(g * f))},${Math.min(255, Math.round(b * f * wb))})`;
        if (fillCache.size > 8192) fillCache.clear();
        fillCache.set(key, s);
      }
      return s;
    }
    function emit(tris, layer) {
      const eye = cam.eye;
      const ex = eye[0], ey = eye[1], ez = eye[2];
      const rx = cam.r[0], ry = cam.r[1], rz = cam.r[2];
      const ux = cam.u[0], uy = cam.u[1], uz = cam.u[2];
      const fx = cam.f[0], fy = cam.f[1], fz = cam.f[2];
      const tanH = cam.tanH, tanV = cam.tanV;
      const halfW = cam.W / 2, halfH = cam.H / 2;
      for (const tri of tris) {
        let shade;
        if (tri.length >= 20) {
          // Precomputed static tri: [.., solid, nx,ny,nz, shade, gx,gy,gz].
          // Backface-cull closed solids: a face whose raw geometric normal
          // points away from the eye is hidden inside its own solid.
          if (tri[12] === 1) {
            const vx = ex - tri[0], vy = ey - tri[1], vz = ez - tri[2];
            if (tri[17] * vx + tri[18] * vy + tri[19] * vz < 0) continue;
          }
          shade = tri[16];
        } else {
          // Dynamic tri: compute the face normal (world space) for flat shading.
          const ax = tri[3] - tri[0], ay = tri[4] - tri[1], az = tri[5] - tri[2];
          const bx = tri[6] - tri[0], by = tri[7] - tri[1], bz = tri[8] - tri[2];
          let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
          const nl = Math.hypot(nx, ny, nz);
          if (nl < 1e-9) continue;
          nx /= nl; ny /= nl; nz /= nl;
          if (tri[12] === 1) {
            const vx = ex - tri[0], vy = ey - tri[1], vz = ez - tri[2];
            if (nx * vx + ny * vy + nz * vz < 0) continue;
          }
          if (ny < -0.9) ny = -ny;
          shade = 0.5 + 0.5 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
        }
        const fill = fillFor(tri[9], tri[10], tri[11], shade);
        // Project the three vertices to camera space as scalars (no array
        // allocation per vertex — the old toCam/project path allocated ~12
        // arrays per triangle, ~70k per frame, and the GC dominated the
        // frame budget in headless software rendering).
        let dx = tri[0] - ex, dy = tri[1] - ey, dz = tri[2] - ez;
        const c0x = dx * rx + dy * ry + dz * rz;
        const c0y = dx * ux + dy * uy + dz * uz;
        const c0z = dx * fx + dy * fy + dz * fz;
        dx = tri[3] - ex; dy = tri[4] - ey; dz = tri[5] - ez;
        const c1x = dx * rx + dy * ry + dz * rz;
        const c1y = dx * ux + dy * uy + dz * uz;
        const c1z = dx * fx + dy * fy + dz * fz;
        dx = tri[6] - ex; dy = tri[7] - ey; dz = tri[8] - ez;
        const c2x = dx * rx + dy * ry + dz * rz;
        const c2y = dx * ux + dy * uy + dz * uz;
        const c2z = dx * fx + dy * fy + dz * fz;
        // Clip whenever any vertex is behind the near plane (a big ground
        // quad straddles it); otherwise project directly.
        if (c0z < NEAR || c1z < NEAR || c2z < NEAR) {
          const clipped = clipTri([c0x, c0y, c0z], [c1x, c1y, c1z], [c2x, c2y, c2z]);
          for (const ct of clipped) {
            const s0 = project(cam, ct[0]), s1 = project(cam, ct[1]), s2 = project(cam, ct[2]);
            if (!s0 || !s1 || !s2) continue;
            const area = Math.abs((s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1])) / 2;
            if (area < 2) continue;
            // Skip triangles entirely off-frame (round 9 FPS: the coarse
            // inView ground bbox passes the whole map on shallow-pitch
            // frames, so far-north tris are projected then filled even
            // though they never touch a pixel — this cull costs a few
            // comparisons and changes nothing visible, since a fully
            // off-frame tri contributes no pixel; the painter's order
            // is unchanged for visible tris).
            if (Math.max(s0[0], s1[0], s2[0]) < 0 || Math.min(s0[0], s1[0], s2[0]) > W || Math.max(s0[1], s1[1], s2[1]) < 0 || Math.min(s0[1], s1[1], s2[1]) > H) continue;
            cmds.push([s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], fill, (ct[0][2] + ct[1][2] + ct[2][2]) / 3, layer]);
          }
          continue;
        }
        const depth = (c0z + c1z + c2z) / 3;
        const s0x = halfW + (c0x / (c0z * tanH)) * halfW;
        const s0y = halfH - (c0y / (c0z * tanV)) * halfH;
        const s1x = halfW + (c1x / (c1z * tanH)) * halfW;
        const s1y = halfH - (c1y / (c1z * tanV)) * halfH;
        const s2x = halfW + (c2x / (c2z * tanH)) * halfW;
        const s2y = halfH - (c2y / (c2z * tanV)) * halfH;
        // Skip sub-pixel triangles (far trees/houses): they cost a fill
        // call but contribute nothing visible.
        const area = Math.abs((s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y)) / 2;
        if (area < 2) continue;
        // Skip triangles entirely off-frame (round 9 FPS — see the
        // clipped branch above for the reasoning).
        if (Math.max(s0x, s1x, s2x) < 0 || Math.min(s0x, s1x, s2x) > W || Math.max(s0y, s1y, s2y) < 0 || Math.min(s0y, s1y, s2y) > H) continue;
        cmds.push([s0x, s0y, s1x, s1y, s2x, s2y, fill, depth, layer]);
      }
    }
    // Ground (layer 0), culled.
    const groundVis = ground.filter(inView);
    emit(groundVis, 0);
    // Shadows (layer 1): dark footprint quads just above the ground.
    ctx.save();
    const shadowCmds = [];
    for (const s of [...shadows, ...dynShadows]) {
      if (s.x + s.w / 2 < minX || s.x - s.w / 2 > maxX || s.z + s.d / 2 < minZ || s.z - s.d / 2 > maxZ) continue;
      const y = 0.4;
      const a = [s.x - s.w / 2, y, s.z - s.d / 2], b = [s.x + s.w / 2, y, s.z - s.d / 2];
      const c = [s.x + s.w / 2, y, s.z + s.d / 2], d = [s.x - s.w / 2, y, s.z + s.d / 2];
      const p0 = toCam(cam, a), p1 = toCam(cam, b), p2 = toCam(cam, c), p3 = toCam(cam, d);
      const depth = (p0[2] + p1[2] + p2[2] + p3[2]) / 4;
      const s0 = project(cam, p0), s1 = project(cam, p1), s2 = project(cam, p2), s3 = project(cam, p3);
      if (!s0 || !s1 || !s2 || !s3) continue;
      shadowCmds.push([s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], depth]);
      shadowCmds.push([s0[0], s0[1], s2[0], s2[1], s3[0], s3[1], depth]);
    }
    // Objects (layer 2), culled.
    const objVis = objects.filter(inView);
    emit(objVis, 2);
    emit(dyn, 2);
    // Sort: ground first, then shadows, then objects; farthest first within a layer.
    cmds.sort((a, b) => (a[8] - b[8]) || (b[7] - a[7]));
    // Perf probe hook (read by tools/fps-probe.mjs).
    window.__wartegFps = window.__wartegFps || {};
    window.__wartegFps.cmds = cmds.length;
    window.__wartegFps.groundVis = groundVis.length;
    window.__wartegFps.objVis = objVis.length;

    // ---- paint ----
    ctx.clearRect(0, 0, W, H);
    // Sky: a soft warm gradient above the horizon (behind everything).
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    if (night) { sky.addColorStop(0, '#0d1530'); sky.addColorStop(1, '#1c2a4a'); }
    else if (dusk) { sky.addColorStop(0, '#f7b267'); sky.addColorStop(1, '#f4845f'); }
    else { sky.addColorStop(0, '#aee2ff'); sky.addColorStop(1, '#e8f7ff'); }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    for (const c of cmds) {
      ctx.fillStyle = c[6];
      ctx.beginPath();
      ctx.moveTo(c[0], c[1]);
      ctx.lineTo(c[2], c[3]);
      ctx.lineTo(c[4], c[5]);
      ctx.closePath();
      ctx.fill();
    }
    // Shadows (translucent dark): batch all shadow triangles into ONE path
    // and one fill instead of ~260 separate fills — the overlap of two
    // shadows is a touch less dark than before, imperceptible in practice.
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#1a2a12';
    ctx.beginPath();
    for (const s of shadowCmds) {
      ctx.moveTo(s[0], s[1]);
      ctx.lineTo(s[2], s[3]);
      ctx.lineTo(s[4], s[5]);
      ctx.closePath();
    }
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    // ---- screen-space: signs, names, bubbles, toasts ----
    // Signs: bilingual text on the physical sign boards. Skip boards that
    // would be cut by the top HUD bar or the side edges (same edge rule as
    // name tags) — a far stall's half-visible sign is not worth a clipped
    // label (Paddy audit 8/10: clipped signs in shots 3 and 4).
    for (const s of signs) {
      const p = project(cam, toCam(cam, [s.x, s.y, s.z]));
      if (!p) continue;
      const [sx, sy] = p;
      if (sx < 90 || sx > W - 90 || sy < 50 || sy > H + 40) continue;
      // Projected board width -> font size that fits.
      const pl = project(cam, toCam(cam, [s.x - s.halfW, s.y, s.z]));
      const pr = project(cam, toCam(cam, [s.x + s.halfW, s.y, s.z]));
      let fs = 15;
      if (pl && pr) {
        const pw = Math.abs(pr[0] - pl[0]);
        fs = Math.max(9, Math.min(s.fontMax || 22, (pw * 0.82) / (s.label.length * 0.62)));
      }
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `bold ${fs}px ${FONT}`;
      const wLabel = ctx.measureText(s.label).width;
      ctx.font = `${Math.max(8, fs * 0.62)}px ${FONT}`;
      const wEn = ctx.measureText(s.labelEn || '').width;
      const bw = Math.max(wLabel, wEn) + 14;
      const bh = fs + Math.max(8, fs * 0.62) + 12;
      ctx.fillStyle = '#fff8e7';
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(sx - bw / 2, sy - bh / 2, bw, bh);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.font = `bold ${fs}px ${FONT}`;
      ctx.fillText(s.label, sx, sy - bh / 2 + fs + 2);
      ctx.fillStyle = '#666';
      ctx.font = `${Math.max(8, fs * 0.62)}px ${FONT}`;
      ctx.fillText(s.labelEn || '', sx, sy + bh / 2 - 4);
      ctx.restore();
    }
    // Name labels.
    ctx.save();
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'center';
    // Skip tags that would be cut off at the frame edges (Paddy audit 8/10:
    // "Mbak Wulan" and "Bu Tini" tags clipped at the top of shots 3 and 4)
    // — a far neighbour's tag is not worth a half-cut label. A dark pill
    // behind each tag keeps white text readable over bright awnings and
    // trees (the old 1px shadow vanished on striped stalls).
    for (const n of nameSpots) {
      // Hide tags for neighbours far from the player (Paddy round-6
      // follow-up: Sobri's tag floated near the WARTEG sign in shot 1
      // though he stands at the mosque, 550+ units away — a far tag over
      // unrelated buildings reads as a defect, not a label). 520u
      // (~16 tiles) keeps every tag the shots need (Raka/Riki in shot 2
      // are ~490u) and drops only the far one. Cheap on purpose: no tag
      // system refactor, just a distance cull at draw time.
      const pdx = n.x - player.x, pdz = n.z - player.y;
      if (pdx * pdx + pdz * pdz > 520 * 520) continue;
      const p = project(cam, toCam(cam, [n.x, n.y, n.z]));
      if (!p) continue;
      if (p[0] < 30 || p[0] > W - 30 || p[1] < 48 || p[1] > H - 8) continue;
      const w = ctx.measureText(n.name).width + 12;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(p[0] - w / 2, p[1] - 12, w, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(n.name, p[0], p[1]);
    }
    ctx.restore();
    // Order bubbles + patience bars. The bubble is a pill sized to the
    // full order word — the old fixed r=13 circle clipped "Sayur" to
    // "Sayu" and "Tempe" to "Temp" (Paddy audit 8.5/10: bubble terbaca
    // terpotong). The short word is now the full first word of the recipe
    // (see main.js / shots.js), never sliced.
    for (const b of bubbleSpots) {
      const p = project(cam, toCam(cam, [b.x, b.y, b.z]));
      if (!p) continue;
      ctx.font = 'bold 10px ' + FONT;
      const tw = ctx.measureText(b.short).width;
      // Food glyph + word: the pill is icon + gap + text + padding.
      const [kind, col] = foodIconFor(b.short);
      const iw = 15, gap = 4, pad = 7;
      const bw = pad * 2 + iw + gap + tw, bh = 20;
      const bx = p[0] - bw / 2, by = p[1] - bh / 2;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = '#333';
      ctx.stroke();
      drawFoodIcon(ctx, bx + pad + iw / 2, p[1], kind, col, 6.5);
      ctx.fillStyle = '#333';
      ctx.textAlign = 'left';
      ctx.fillText(b.short, bx + pad + iw + gap, p[1] + 3);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(p[0] - 14, p[1] + bh / 2 + 4, 28, 4);
      ctx.fillStyle = b.patience > 10 ? '#2ecc71' : '#e74c3c';
      ctx.fillRect(p[0] - 14, p[1] + bh / 2 + 4, Math.max(0, 28 * (b.patience / 30)), 4);
    }
    // Toasts (floating world text above the player).
    ctx.save();
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    for (const toast of toasts || []) {
      const p = project(cam, toCam(cam, [player.x, 70 + toast.age * 6, player.y]));
      if (!p) continue;
      ctx.globalAlpha = Math.max(0, 1 - toast.age / 2.5);
      ctx.fillStyle = '#fff';
      ctx.fillText(toast.text, p[0], p[1]);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Night glow on lamps.
    if (night) {
      for (const g of glow) {
        const p = project(cam, toCam(cam, [g.x, g.y, g.z]));
        if (!p) continue;
        const r = 26 * light + 8;
        const grad = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
        grad.addColorStop(0, 'rgba(255, 215, 106, 0.85)');
        grad.addColorStop(1, 'rgba(255, 215, 106, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Day/night tint.
    if (light < 0.95) {
      ctx.fillStyle = `rgba(10, 16, 48, ${(0.95 - light) * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (dusk) {
      ctx.fillStyle = 'rgba(255, 140, 60, 0.24)';
      ctx.fillRect(0, 0, W, H);
    }
    drawMinimap(world, view);
    drawFishingBar(fishing);
    const dt = performance.now() - t0;
    window.__wartegFps = window.__wartegFps || {};
    window.__wartegFps.drawMs = window.__wartegFps.drawMs == null
      ? dt : window.__wartegFps.drawMs * 0.9 + dt * 0.1;
  }

  return { draw, resize, cameraFor, pickGround };
}

// Place the motorbike mesh at (x, z), facing rotY (0 = east, PI = west),
// scaled by s and lifted by yOff (bridge deck height).
function placeBike(tris, x, z, rotY, s = 1, yOff = 0) {
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  for (const t of BIKE_TRIS) {
    const p = [];
    for (let i = 0; i < 3; i++) {
      const lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      p.push([lx * c + lz * sn + x, ly + yOff, -lx * sn + lz * c + z]);
    }
    pushTri(tris, p[0], p[1], p[2], [t[9], t[10], t[11]], t[12] === 1);
  }
}
