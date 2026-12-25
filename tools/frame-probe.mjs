// Frame probe v2 — evaluates candidate camera/staging params for the
// Kampung Warteg hero shots using the exact camera math from render.js.
// Prints each key object's screen bbox so candidates can be compared
// without a Chrome run. Usage:
//   node tools/frame-probe.mjs shot1            (round-7 baseline)
//   node tools/frame-probe.mjs shot1-cands      (candidate sweep)
//   node tools/frame-probe.mjs shot2            (round-7 baseline)
//   node tools/frame-probe.mjs shot2-cands      (candidate sweep)
import { buildMap } from '../game/src/world.js';
import { DISTRICTS, TILE } from '../game/src/config.js';
import { ASSETS_ROBLOX } from '../game/src/assets-roblox.js';

const W = 1280, H = 720;
const tanV = Math.tan((55 * Math.PI) / 360);
const tanH = tanV * (W / H);
const NEAR = 2;

function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function vnorm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function makeCamera(player, zoom = 1, pitchDeg = 50, sideOffset = 0) {
  const p = Math.max(20, Math.min(50, pitchDeg));
  const E = 380 - (50 - p) * 6.67;
  const S = 250 + (50 - p) * 7.33;
  const T = 70 - (50 - p) * 2;
  const eye = [player.x + sideOffset * zoom, E * zoom, player.y + S * zoom];
  const target = [player.x, 0, player.y - T * zoom];
  const f = vnorm(vsub(target, eye));
  const r = vnorm(vcross(f, [0, 1, 0]));
  const u = vcross(r, f);
  return { eye, f, r, u, tanV, tanH, W, H };
}
function project(cam, p) {
  const d = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]];
  const c = [vdot(d, cam.r), vdot(d, cam.u), vdot(d, cam.f)];
  if (c[2] < NEAR) return null;
  return [W / 2 + (c[0] / (c[2] * tanH)) * (W / 2), H / 2 - (c[1] / (c[2] * tanV)) * (H / 2)];
}
function groundAt(cam, sx, sy) {
  const dx = ((sx - W / 2) / (W / 2)) * tanH;
  const dy = ((H / 2 - sy) / (H / 2)) * tanV;
  const dir = [cam.r[0] * dx + cam.u[0] * dy + cam.f[0], cam.r[1] * dx + cam.u[1] * dy + cam.f[1], cam.r[2] * dx + cam.u[2] * dy + cam.f[2]];
  if (dir[1] >= -0.001) return null;
  const t = -cam.eye[1] / dir[1];
  if (t < 0) return null;
  return { x: cam.eye[0] + dir[0] * t, y: cam.eye[2] + dir[2] * t };
}
function viewBBox(cam) {
  const all = [groundAt(cam, 0, 0), groundAt(cam, W, 0), groundAt(cam, 0, H), groundAt(cam, W, H)];
  const corners = all.filter(Boolean);
  // Round-8 render.js fix: ANY null corner -> whole-map bbox.
  if (corners.length < 4) return { minX: -400, maxX: 2000, minZ: -400, maxZ: 1600, nulls: 4 - corners.length };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of corners) { minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x); minZ = Math.min(minZ, c.y); maxZ = Math.max(maxZ, c.y); }
  const M = 160;
  return { minX: Math.round(minX - M), maxX: Math.round(maxX + M), minZ: Math.round(minZ - M), maxZ: Math.round(maxZ + M), nulls: 0 };
}
function bboxOf(name) {
  const m = ASSETS_ROBLOX[name];
  if (!m) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of m.tris) for (let i = 0; i < 3; i++) {
    x0 = Math.min(x0, t[i * 3]); x1 = Math.max(x1, t[i * 3]);
    y0 = Math.min(y0, t[i * 3 + 1]); y1 = Math.max(y1, t[i * 3 + 1]);
    z0 = Math.min(z0, t[i * 3 + 2]); z1 = Math.max(z1, t[i * 3 + 2]);
  }
  return { x0, x1, y0, y1, z0, z1 };
}
// Screen bbox of a world box [x0..x1, y0..y1, z0..z1] (8 corners).
function boxScreen(cam, b) {
  let sx0 = Infinity, sx1 = -Infinity, sy0 = Infinity, sy1 = -Infinity, n = 0;
  for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) {
    const s = project(cam, [x, y, z]);
    if (!s) continue;
    n++;
    sx0 = Math.min(sx0, s[0]); sx1 = Math.max(sx1, s[0]); sy0 = Math.min(sy0, s[1]); sy1 = Math.max(sy1, s[1]);
  }
  if (!n) return null;
  return { sx0: Math.round(sx0), sx1: Math.round(sx1), sy0: Math.round(sy0), sy1: Math.round(sy1), w: Math.round(sx1 - sx0), h: Math.round(sy1 - sy0) };
}

const map = buildMap(7);
const dc = (id) => DISTRICTS.find((d) => d.id === id);
const centre = (d) => [(d.x + d.w / 2) * TILE, (d.y + d.h / 2) * TILE];
const WB = bboxOf('warteg_roblox'); // x ±5.41 y 0..5.84 z ±3.70
const HB = bboxOf('rumah_a'); // x ±4.01 y 0..5.30 z ±3.85
const [WCX, WCZ] = centre(dc('warteg')); // 336, 528
const WARTEG_BOX = (s = 26) => ({ x0: WCX + WB.x0 * s, x1: WCX + WB.x1 * s, y0: 0, y1: WB.y1 * s, z0: WCZ + WB.z0 * s, z1: WCZ + WB.z1 * s });
const HOUSE_BOX = (hx, hz, s = 20) => ({ x0: hx + HB.x0 * s, x1: hx + HB.x1 * s, y0: 0, y1: HB.y1 * s, z0: hz + HB.z0 * s, z1: hz + HB.z1 * s });
const ROW_N = map.houses.filter((h) => h.y === 12 && h.x >= 20).map((h) => [(h.x + 1) * TILE, (h.y + 1) * TILE]);
// Trees: Sculta tree_big 73.3*1.15≈84 tall, tree_small 46.6; centre (x*32+16, y*32+16).
function treeBoxes() {
  return map.trees.map((t) => {
    const h = t.big ? 84 : 47, r = t.big ? 30 : 21;
    return { tile: `(${t.x},${t.y}${t.big ? 'B' : ''})`, box: { x0: t.x * TILE + 16 - r, x1: t.x * TILE + 16 + r, y0: 0, y1: h, z0: t.y * TILE + 16 - r, z1: t.y * TILE + 16 + r } };
  });
}
const TREES = treeBoxes();

function evalShot1(px, py, zoom, pitch, side, houseScale = 20) {
  const cam = makeCamera({ x: px * TILE, y: py * TILE }, zoom, pitch, side);
  const bb = viewBBox(cam);
  const warteg = boxScreen(cam, WARTEG_BOX());
  const sign = project(cam, [336, 97, 580]);
  const sariH = project(cam, [px * TILE, 34, py * TILE]);
  const sariF = project(cam, [px * TILE, 0, py * TILE]);
  const ronda = boxScreen(cam, { x0: 640 - 55, x1: 640 + 55, y0: 0, y1: 98, z0: 720 - 49, z1: 720 + 49 });
  const rondaSign = project(cam, [640, 55, 768]);
  const tiniH = project(cam, [320, 48, 624]);
  const qW = project(cam, [240, 34, 712]);
  const qE = project(cam, [416, 34, 712]);
  const d1 = boxScreen(cam, HOUSE_BOX(576, 256, houseScale));
  const d2 = boxScreen(cam, HOUSE_BOX(576, 416, houseScale));
  // foreground trees: screen box with sy1 > 480 and width > 120
  const fg = TREES.map((t) => ({ ...t, s: boxScreen(cam, t.box) })).filter((t) => t.s && t.s.sy1 > 480 && t.s.w > 120)
    .map((t) => `${t.tile} sx${t.s.sx0}..${t.s.sx1} sy${t.s.sy0}..${t.s.sy1}`).join(' | ') || 'none';
  const culled = bb.minZ > 624 ? 'WARTEG BUILDING CULLED (minZ>624)' : 'building in bbox';
  console.log(`SHOT1 px${px} py${py} zoom${zoom} pitch${pitch} side${side}: bboxZ ${bb.minZ}..${bb.maxZ} nulls${bb.nulls} | ${culled}`);
  console.log(`  warteg bldg ${warteg ? `sx${warteg.sx0}..${warteg.sx1} sy${warteg.sy0}..${warteg.sy1}` : 'OFF-FRAME'} | sign (${sign ? sign.map(Math.round) : 'null'}) | Sari ${sariH && sariF ? `${Math.round(sariF[1] - sariH[1])}px @(${Math.round(sariH[0])},${Math.round(sariH[1])})` : 'off'}`);
  console.log(`  ronda post ${ronda ? `sx${ronda.sx0}..${ronda.sx1} sy${ronda.sy0}..${ronda.sy1}` : 'OFF'} | ronda sign (${rondaSign ? rondaSign.map(Math.round) : 'null'}) | Tini (${tiniH ? tiniH.map(Math.round) : 'null'}) | queueW (${qW ? qW.map(Math.round) : 'null'}) queueE (${qE ? qE.map(Math.round) : 'null'})`);
  console.log(`  RowD h1 ${d1 ? `sx${d1.sx0}..${d1.sx1} sy${d1.sy0}..${d1.sy1}` : 'off'} | h2 ${d2 ? `sx${d2.sx0}..${d2.sx1} sy${d2.sy0}..${d2.sy1}` : 'off'} | FG trees: ${fg}`);
}

function evalShot2(px, py, zoom, pitch, side, houseScale = 20) {
  const cam = makeCamera({ x: px * TILE, y: py * TILE }, zoom, pitch, side);
  const bb = viewBBox(cam);
  const houses = ROW_N.map(([hx, hz]) => boxScreen(cam, HOUSE_BOX(hx, hz, houseScale)));
  const gaps = [];
  for (let i = 0; i < houses.length - 1; i++) {
    if (houses[i] && houses[i + 1]) gaps.push(houses[i + 1].sx0 - houses[i].sx1);
  }
  const warung = boxScreen(cam, { x0: 848 - 64, x1: 848 + 64, y0: 0, y1: 74, z0: 692 - 53, z1: 692 + 53 });
  const signs = [[1104, 'SAYUR'], [1200, 'BUAH'], [1296, 'IKAN'], [1392, 'BUMBU']].map(([sx, l]) => `${l}(${project(cam, [sx, 74, 548])?.map(Math.round)})`).join(' ');
  const trio = [[px * TILE, 'Sari'], [37 * TILE, 'Wulan'], [40 * TILE, 'Bram']].map(([x, l]) => {
    const h = project(cam, [x, 34, py * TILE]), f = project(cam, [x, 0, py * TILE]);
    return `${l} ${h && f ? `${Math.round(f[1] - h[1])}px @(${Math.round(h[0])},${Math.round(h[1])})` : 'off'}`;
  }).join(' | ');
  const fg = TREES.map((t) => ({ ...t, s: boxScreen(cam, t.box) })).filter((t) => t.s && t.s.sy1 > 480 && t.s.w > 120)
    .map((t) => `${t.tile} sx${t.s.sx0}..${t.s.sx1} sy${t.s.sy0}..${t.s.sy1}`).join(' | ') || 'none';
  console.log(`SHOT2 px${px} py${py} zoom${zoom} pitch${pitch} side${side} houseScale${houseScale}: bbox nulls${bb.nulls}`);
  console.log(`  houses: ${houses.map((h, i) => h ? `#${i + 1} sx${h.sx0}..${h.sx1} sy${h.sy0}..${h.sy1}` : `#${i + 1} off`).join(' | ')}`);
  console.log(`  gaps between houses (px): ${gaps.join(', ')} | warung ${warung ? `sx${warung.sx0}..${warung.sx1} sy${warung.sy0}..${warung.sy1}` : 'off'}`);
  console.log(`  signs: ${signs} | ${trio}`);
  console.log(`  FG trees: ${fg}`);
}

// True silhouette of an instanced Roblox mesh: project every vertex of the
// GLB (exact instanceRoblox transform) and take the screen bbox. `roofOnly`
// restricts to triangles whose max local y > 3.5 (the roof band).
function meshSilhouette(cam, name, x, z, rotY = 0, s = 1, yOff = 0, roofOnly = false) {
  const m = ASSETS_ROBLOX[name];
  if (!m) return null;
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  let sx0 = Infinity, sx1 = -Infinity, sy0 = Infinity, sy1 = -Infinity, n = 0;
  for (const t of m.tris) {
    if (roofOnly && Math.max(t[1], t[4], t[7]) <= 3.5) continue;
    for (let i = 0; i < 3; i++) {
      const lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      const wx = lx * c + lz * sn + x, wy = ly + yOff, wz = -lx * sn + lz * c + z;
      const p = project(cam, [wx, wy, wz]);
      if (!p) continue;
      n++;
      sx0 = Math.min(sx0, p[0]); sx1 = Math.max(sx1, p[0]); sy0 = Math.min(sy0, p[1]); sy1 = Math.max(sy1, p[1]);
    }
  }
  if (!n) return null;
  return { sx0: Math.round(sx0), sx1: Math.round(sx1), sy0: Math.round(sy0), sy1: Math.round(sy1) };
}
const HOUSE_VARIANT = { '#c96f4a': 'rumah_a', '#7d9b6a': 'rumah_b', '#b5533c': 'rumah_c', '#8a6d4b': 'rumah_d' };
const ROW_N2 = map.houses.filter((h) => h.y === 12 && h.x >= 20);

// Red-roof-only silhouette: the roof slopes are red (242,44,2 / 136,18,8 /
// 90,11,5); the gable ends may be wall-coloured, so the RED gap between
// adjacent roofs can be wider than the full-roof bbox gap. This is what the
// eye actually groups as "one long red band".
const ROOF_REDS = new Set(['242,44,2', '136,18,8', '90,11,5']);
function roofRedSilhouette(cam, name, x, z, rotY = 0, s = 1) {
  const m = ASSETS_ROBLOX[name];
  if (!m) return null;
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  let sx0 = Infinity, sx1 = -Infinity, sy0 = Infinity, sy1 = -Infinity, n = 0;
  for (const t of m.tris) {
    if (!ROOF_REDS.has(t[9] + ',' + t[10] + ',' + t[11])) continue;
    if (Math.max(t[1], t[4], t[7]) <= 3.0) continue;
    for (let i = 0; i < 3; i++) {
      const lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      const wx = lx * c + lz * sn + x, wy = ly, wz = -lx * sn + lz * c + z;
      const p = project(cam, [wx, wy, wz]);
      if (!p) continue;
      n++;
      sx0 = Math.min(sx0, p[0]); sx1 = Math.max(sx1, p[0]); sy0 = Math.min(sy0, p[1]); sy1 = Math.max(sy1, p[1]);
    }
  }
  if (!n) return null;
  return { sx0: Math.round(sx0), sx1: Math.round(sx1), sy0: Math.round(sy0), sy1: Math.round(sy1) };
}

function evalShot2v(px, py, zoom, pitch, side, houseScale = 17, warungScale = 20, wulanX = 37, bramX = 40) {
  const cam = makeCamera({ x: px * TILE, y: py * TILE }, zoom, pitch, side);
  const houses = ROW_N2.map((h) => {
    const hx = (h.x + 1) * TILE, hz = (h.y + 1) * TILE;
    const name = HOUSE_VARIANT[h.color] || 'rumah_a';
    return {
      sil: meshSilhouette(cam, name, hx, hz, h.rot || 0, houseScale),
      roof: meshSilhouette(cam, name, hx, hz, h.rot || 0, houseScale, 0, true),
      red: roofRedSilhouette(cam, name, hx, hz, h.rot || 0, houseScale),
    };
  });
  const roofGaps = [];
  for (let i = 0; i < houses.length - 1; i++) {
    if (houses[i].roof && houses[i + 1].roof) roofGaps.push(houses[i + 1].roof.sx0 - houses[i].roof.sx1);
  }
  const redGaps = [];
  for (let i = 0; i < houses.length - 1; i++) {
    if (houses[i].red && houses[i + 1].red) redGaps.push(houses[i + 1].red.sx0 - houses[i].red.sx1);
  }
  const silGaps = [];
  for (let i = 0; i < houses.length - 1; i++) {
    if (houses[i].sil && houses[i + 1].sil) silGaps.push(houses[i + 1].sil.sx0 - houses[i].sil.sx1);
  }
  const warung = meshSilhouette(cam, 'warung_kelontong_roblox', 848, 692, 0, warungScale);
  const warungRoof = meshSilhouette(cam, 'warung_kelontong_roblox', 848, 692, 0, warungScale, 0, true);
  const signs = [[1104, 'SAYUR'], [1200, 'BUAH'], [1296, 'IKAN'], [1392, 'BUMBU']].map(([sx, l]) => `${l}(${project(cam, [sx, 74, 548])?.map(Math.round)})`).join(' ');
  const trio = [[px * TILE, 'Sari'], [wulanX * TILE, 'Wulan'], [bramX * TILE, 'Bram']].map(([x, l]) => {
    const h = project(cam, [x, 34, py * TILE]), f = project(cam, [x, 0, py * TILE]);
    return `${l} ${h && f ? `${Math.round(f[1] - h[1])}px @(${Math.round(h[0])},${Math.round(h[1])})` : 'off'}`;
  }).join(' | ');
  console.log(`SHOT2v px${px} py${py} zoom${zoom} pitch${pitch} side${side} hs${houseScale} ws${warungScale} W${wulanX} B${bramX}`);
  console.log(`  roofs: ${houses.map((h, i) => h.roof ? `#${i + 1} sx${h.roof.sx0}..${h.roof.sx1} sy${h.roof.sy0}..${h.roof.sy1}` : `#${i + 1} off`).join(' | ')}`);
  console.log(`  roof gaps(px): ${roofGaps.join(', ')} | RED-roof gaps(px): ${redGaps.join(', ')} | sil gaps(px): ${silGaps.join(', ')}`);
  console.log(`  red roofs: ${houses.map((h, i) => h.red ? `#${i + 1} sx${h.red.sx0}..${h.red.sx1} sy${h.red.sy0}..${h.red.sy1}` : `#${i + 1} off`).join(' | ')}`);
  console.log(`  warung sil ${warung ? `sx${warung.sx0}..${warung.sx1} sy${warung.sy0}..${warung.sy1}` : 'off'} roof ${warungRoof ? `sx${warungRoof.sx0}..${warungRoof.sx1} sy${warungRoof.sy0}..${warungRoof.sy1}` : 'off'}`);
  console.log(`  signs: ${signs} | ${trio}`);
}

// Round-9 shot-2 sweep: the round-8 blocker is the background Row D house
// (17,7) peeking from behind Row N #1 at the top-left, stacking with the
// warung — so this mode prints Row D silhouettes + Row N sil gaps + warung
// + signs + trio + edge trees, for side/pitch sweeps.
const ROW_D = map.houses.filter((h) => h.x === 17);
function evalShot2r9(px, py, zoom, pitch, side, houseScale = 15, warungScale = 16, wulanX = 35, bramX = 38) {
  const cam = makeCamera({ x: px * TILE, y: py * TILE }, zoom, pitch, side);
  const houses = ROW_N2.map((h) => {
    const hx = (h.x + 1) * TILE, hz = (h.y + 1) * TILE;
    const name = HOUSE_VARIANT[h.color] || 'rumah_a';
    return { sil: meshSilhouette(cam, name, hx, hz, h.rot || 0, houseScale), red: roofRedSilhouette(cam, name, hx, hz, h.rot || 0, houseScale) };
  });
  const silGaps = [];
  for (let i = 0; i < houses.length - 1; i++) {
    if (houses[i].sil && houses[i + 1].sil) silGaps.push(houses[i + 1].sil.sx0 - houses[i].sil.sx1);
  }
  const rowD = ROW_D.map((h) => {
    const hx = (h.x + 1) * TILE, hz = (h.y + 1) * TILE;
    const name = HOUSE_VARIANT[h.color] || 'rumah_a';
    const s = meshSilhouette(cam, name, hx, hz, h.rot || 0, houseScale);
    return `(${h.x},${h.y}) ${s ? `sx${s.sx0}..${s.sx1} sy${s.sy0}..${s.sy1}` : 'off'}`;
  }).join(' | ');
  const warung = meshSilhouette(cam, 'warung_kelontong_roblox', 848, 692, 0, warungScale);
  const signs = [[1104, 'SAYUR'], [1200, 'BUAH'], [1296, 'IKAN'], [1392, 'BUMBU']].map(([sx, l]) => `${l}(${project(cam, [sx, 74, 548])?.map(Math.round)})`).join(' ');
  const trio = [[px * TILE, 'Sari'], [wulanX * TILE, 'Wulan'], [bramX * TILE, 'Bram']].map(([x, l]) => {
    const h = project(cam, [x, 34, py * TILE]), f = project(cam, [x, 0, py * TILE]);
    return `${l} ${h && f ? `${Math.round(f[1] - h[1])}px @(${Math.round(h[0])},${Math.round(h[1])})` : 'off'}`;
  }).join(' | ');
  const edge = TREES.map((t) => ({ ...t, s: boxScreen(cam, t.box) }))
    .filter((t) => t.s && t.s.sy1 > 40 && t.s.sy0 < 700 && (t.s.sx0 < 30 || t.s.sx1 > 1250))
    .map((t) => `${t.tile} sx${t.s.sx0}..${t.s.sx1} sy${t.s.sy0}..${t.s.sy1}`).join(' | ') || 'none';
  console.log(`SHOT2r9 px${px} py${py} zoom${zoom} pitch${pitch} side${side} hs${houseScale}`);
  console.log(`  RowN sil: ${houses.map((h, i) => h.sil ? `#${i + 1} sx${h.sil.sx0}..${h.sil.sx1} sy${h.sil.sy0}..${h.sil.sy1}` : `#${i + 1} off`).join(' | ')} | sil gaps: ${silGaps.join(', ')}`);
  console.log(`  RowD: ${rowD} | warung ${warung ? `sx${warung.sx0}..${warung.sx1} sy${warung.sy0}..${warung.sy1}` : 'off'}`);
  console.log(`  signs: ${signs} | ${trio}`);
  console.log(`  edge trees: ${edge}`);
}

const mode = process.argv[2] || 'shot1';
if (mode === 'shot1') evalShot1(14, 21.5, 0.65, 26, -120);
else if (mode === 'shot1-cands') {
  // Sweep pitch/side/zoom for shot 1: keep the warteg building (roof peak
  // below HUD sy>45) AND the ronda post whole + sign readable.
  for (const pitch of [28, 30, 32, 35]) for (const side of [-120, -100, -70]) evalShot1(14, 21.5, 0.65, pitch, side);
  console.log('--- zoom 0.60 variants ---');
  for (const pitch of [30, 32]) evalShot1(14, 21.5, 0.60, pitch, -120);
  for (const pitch of [30, 32]) evalShot1(14, 21.5, 0.60, pitch, -70);
} else if (mode === 'shot2') evalShot2(35, 21, 0.80, 35, 20);
else if (mode === 'shot2v-new') {
  // Round-8 final shot-2 staging: player 33, side -30 (not -40: -40 cut the
  // background Row D house (17,7) by 16px at the left edge; -30 brings it
  // fully in frame sx4..206 while keeping roof gaps +18/+160/+17).
  evalShot2v(33, 21, 0.80, 35, -30, 15, 20, 35, 38);
} else if (mode === 'shot2v') {
  evalShot2v(35, 21, 0.80, 35, 20, 17, 20, 37, 40);
} else if (mode === 'shot2v-cands') {
  console.log('--- baseline: player 35, side 20, hs17, ws20 ---');
  evalShot2v(35, 21, 0.80, 35, 20, 17, 20, 37, 40);
  console.log('--- player 34, side 20 ---');
  evalShot2v(34, 21, 0.80, 35, 20, 17, 20, 37, 40);
  console.log('--- player 33, side 20, trio tightened W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, 20, 17, 20, 35, 38);
  console.log('--- player 34, side 60 ---');
  evalShot2v(34, 21, 0.80, 35, 60, 17, 20, 37, 40);
  console.log('--- player 34, side 100 ---');
  evalShot2v(34, 21, 0.80, 35, 100, 17, 20, 37, 40);
  console.log('--- player 34, side 20, house scale 16 ---');
  evalShot2v(34, 21, 0.80, 35, 20, 16, 20, 37, 40);
  console.log('--- player 34, side 20, house scale 15 ---');
  evalShot2v(34, 21, 0.80, 35, 20, 15, 20, 37, 40);
  console.log('--- player 34, side 20, warung scale 17 ---');
  evalShot2v(34, 21, 0.80, 35, 20, 17, 17, 37, 40);
  console.log('--- FRONTAL: player 33, side -40 (eye due south of row centre), trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, -40, 17, 20, 35, 38);
  console.log('--- FRONTAL: player 33, side -20, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, -20, 17, 20, 35, 38);
  console.log('--- FRONTAL: player 32, side 0, trio W34 B37 ---');
  evalShot2v(32, 21, 0.80, 35, 0, 17, 20, 34, 37);
  console.log('--- FRONTAL: player 33, side -60, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, -60, 17, 20, 35, 38);
  console.log('--- FRONTAL hs16: player 33, side -40, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, -40, 16, 20, 35, 38);
  console.log('--- FRONTAL hs15: player 33, side -40, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 35, -40, 15, 20, 35, 38);
  console.log('--- FRONTAL hs16 pitch38: player 33, side -40, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 38, -40, 16, 20, 35, 38);
  console.log('--- FRONTAL hs17 pitch38: player 33, side -40, trio W35 B38 ---');
  evalShot2v(33, 21, 0.80, 38, -40, 17, 20, 35, 38);
  console.log('--- hs14: player 34, side 20, trio W37 B40 ---');
  evalShot2v(34, 21, 0.80, 35, 20, 14, 20, 37, 40);
} else if (mode === 'shot2-cands') {
  console.log('--- house scale 20 (round 7) ---');
  evalShot2(35, 21, 0.80, 35, 20, 20);
  console.log('--- house scale 17 (7u wide, 4.5u roof, gaps) ---');
  evalShot2(35, 21, 0.80, 35, 20, 17);
  console.log('--- house scale 17, pitch 32 ---');
  evalShot2(35, 21, 0.80, 32, 20, 17);
  console.log('--- house scale 17, pitch 35, side 0 ---');
  evalShot2(35, 21, 0.80, 35, 0, 17);
  console.log('--- house scale 17, player (34,21) ---');
  evalShot2(34, 21, 0.80, 35, 20, 17);
  console.log('--- house scale 17, player (36,21) ---');
  evalShot2(36, 21, 0.80, 35, 20, 17);
} else if (mode === 'shot2r12') {
  // Round-12: trio closer to camera (py south) and/or zoom in, so Bram's
  // folder + Wulan's daster blooms read at FULL size. Must keep: 3 Row N
  // houses whole (roofs below HUD, sy0>45), all 4 signs in frame, warung
  // whole at left, trio feet in frame, no edge trees.
  console.log('--- R12 baseline: player 33,22, zoom 0.80 ---');
  evalShot2r9(33, 22, 0.80, 35, -30);
  console.log('--- B: trio 1 tile south (py 23), zoom 0.80 ---');
  evalShot2r9(33, 23, 0.80, 35, -30);
  console.log('--- C: zoom 0.72, py 22 ---');
  evalShot2r9(33, 22, 0.72, 35, -30);
  console.log('--- D: py 23 + zoom 0.72 ---');
  evalShot2r9(33, 23, 0.72, 35, -30);
  console.log('--- E: py 23.5 + zoom 0.75 ---');
  evalShot2r9(33, 23.5, 0.75, 35, -30);
  console.log('--- F: py 23 + zoom 0.75 ---');
  evalShot2r9(33, 23, 0.75, 35, -30);
  console.log('--- G: py 24 + zoom 0.80 (2 tiles south) ---');
  evalShot2r9(33, 24, 0.80, 35, -30);
  console.log('--- H: zoom 0.72, py 22, side -15 (fix left edge without moving trio south) ---');
  evalShot2r9(33, 22, 0.72, 35, -15);
  console.log('--- I: zoom 0.72, py 22, side -20 ---');
  evalShot2r9(33, 22, 0.72, 35, -20);
  console.log('--- J: zoom 0.75, py 22, side -20 ---');
  evalShot2r9(33, 22, 0.75, 35, -20);
  console.log('--- K: px 32 (west), py 22, zoom 0.72 ---');
  evalShot2r9(32, 22, 0.72, 35, -30);
  console.log('--- L: px 32, py 23, zoom 0.72 ---');
  evalShot2r9(32, 23, 0.72, 35, -30);
} else if (mode === 'shot2r12v') {
  // Roof-gap check for the round-12 zoom candidates (hs15, ws16, trio W35 B38).
  console.log('--- baseline zoom 0.80, px33 py22 ---');
  evalShot2v(33, 22, 0.80, 35, -30, 15, 16, 35, 38);
  console.log('--- D: px33 py23 zoom 0.72 ---');
  evalShot2v(33, 23, 0.72, 35, -30, 15, 16, 35, 38);
  console.log('--- K: px32 py22 zoom 0.72 ---');
  evalShot2v(32, 22, 0.72, 35, -30, 15, 16, 35, 38);
  console.log('--- L: px32 py23 zoom 0.72 ---');
  evalShot2v(32, 23, 0.72, 35, -30, 15, 16, 35, 38);
} else if (mode === 'shot2r10') {
  // Round-10 MAP-CHANGE staging: stalls moved 48u south (cz 624), trio +
  // player step south to y=22 to stay in front of them; warung moved west
  // to (832,692) scale 16. Probe the new framing.
  console.log('--- R10 baseline: player 33,22, side -30, pitch 35 ---');
  evalShot2r9(33, 22, 0.80, 35, -30);
  console.log('--- side -15 ---');
  evalShot2r9(33, 22, 0.80, 35, -15);
  console.log('--- side 0 ---');
  evalShot2r9(33, 22, 0.80, 35, 0);
  console.log('--- pitch 38, side -30 ---');
  evalShot2r9(33, 22, 0.80, 38, -30);
} else if (mode === 'shot2v-r9') {
  console.log('--- R9 baseline: player 33, side -30, pitch 35 ---');
  evalShot2r9(33, 21, 0.80, 35, -30);
  console.log('--- side -15 (more frontal) ---');
  evalShot2r9(33, 21, 0.80, 35, -15);
  console.log('--- side 0 (due south) ---');
  evalShot2r9(33, 21, 0.80, 35, 0);
  console.log('--- side +20 (south-east) ---');
  evalShot2r9(33, 21, 0.80, 35, 20);
  console.log('--- side +40 (south-east, stronger) ---');
  evalShot2r9(33, 21, 0.80, 35, 40);
  console.log('--- side +20, pitch 38 (steeper, walls over stalls) ---');
  evalShot2r9(33, 21, 0.80, 38, 20);
  console.log('--- side -15, pitch 38 ---');
  evalShot2r9(33, 21, 0.80, 38, -15);
  console.log('--- player 34, side +20 ---');
  evalShot2r9(34, 21, 0.80, 35, 20);
  console.log('--- player 33, side -60 (push RowD 17,12 off-frame left) ---');
  evalShot2r9(33, 21, 0.80, 35, -60);
  console.log('--- player 33, side -80 ---');
  evalShot2r9(33, 21, 0.80, 35, -80);
  console.log('--- player 33, side +60 (RowD 17,12 fully in?) ---');
  evalShot2r9(33, 21, 0.80, 35, 60);
  console.log('--- player (33,19) north, side -30 (parallax separate RowD/RowN) ---');
  evalShot2r9(33, 19, 0.80, 35, -30);
  console.log('--- player (33,18) north, side -30 ---');
  evalShot2r9(33, 18, 0.80, 35, -30);
}
