// Generate colour variants of the converted Roblox meshes (post-process).
// Usage: node tools/roblox-variants.mjs game/src/assets-roblox.js
// Reads ASSETS_ROBLOX, appends variant entries, rewrites the file.
//
// - lapak_buah / lapak_ikan / lapak_bumbu: the market stalls share one
//   green awning in the GLB; the design wants four different tarp colours
//   (SAYUR green, BUAH orange, IKAN blue, BUMBU red). Recolour the awning
//   greens (4,142,29 and 2,55,12) whose triangle centre sits above y=2.5
//   (the awning); the same greens lower down are produce and stay green.
// - rumah_b / rumah_c / rumah_d: the Roblox house is one white-walled model;
//   the design wants wall colours that differ slightly per house. Tint the
//   white (255,255,255) wall tris to a subtle sage / terracotta / blue-grey.
//   rumah_a keeps the original (cream-white).
import { readFileSync, writeFileSync } from 'node:fs';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('usage: node tools/roblox-variants.mjs <assets-roblox.js>');
  process.exit(2);
}

const src = readFileSync(file, 'utf8');
const m = src.match(/export const ASSETS_ROBLOX = (\{.*\});\nexport const ASSET_ROBLOX_TRI_COUNT = (\d+);/s);
if (!m) throw new Error('could not parse ' + file);
const assets = JSON.parse(m[1]);

function cloneTris(tris) {
  return tris.map((t) => [...t]);
}
function centreY(t) {
  return (t[1] + t[4] + t[7]) / 3;
}
function recolour(tris, match, to, minY = -Infinity) {
  let n = 0;
  for (const t of tris) {
    if (t[9] === match[0] && t[10] === match[1] && t[11] === match[2] && centreY(t) > minY) {
      t[9] = to[0]; t[10] = to[1]; t[11] = to[2];
      n++;
    }
  }
  return n;
}

const lapak = assets['lapak_pasar_roblox'].tris;
const AWNING_GREENS = [[4, 142, 29], [2, 55, 12]];
const STALL_COLORS = {
  lapak_buah: [230, 126, 34], // orange
  lapak_ikan: [41, 128, 185], // blue
  lapak_bumbu: [192, 57, 43], // red
};
for (const [name, col] of Object.entries(STALL_COLORS)) {
  const v = cloneTris(lapak);
  let n = 0;
  for (const g of AWNING_GREENS) n += recolour(v, g, col, 2.5);
  assets[name] = { tris: v };
  console.log(`${name}: recoloured ${n} awning tris to rgb(${col.join(',')})`);
}

const rumah = assets['rumah_roblox'].tris;
const WALL_TINTS = {
  rumah_b: [217, 232, 200], // light sage green
  rumah_c: [240, 208, 192], // light terracotta
  rumah_d: [208, 220, 232], // light blue-grey
};
for (const [name, col] of Object.entries(WALL_TINTS)) {
  const v = cloneTris(rumah);
  const n = recolour(v, [255, 255, 255], col);
  assets[name] = { tris: v };
  console.log(`${name}: tinted ${n} white wall tris to rgb(${col.join(',')})`);
}
// rumah_a is the original under its design name.
assets['rumah_a'] = { tris: cloneTris(rumah) };
console.log('rumah_a: original (cream-white walls)');

let total = 0;
for (const a of Object.values(assets)) total += a.tris.length;
const js = src.replace(
  /export const ASSETS_ROBLOX = \{.*\};\nexport const ASSET_ROBLOX_TRI_COUNT = \d+;/s,
  `export const ASSETS_ROBLOX = ${JSON.stringify(assets)};\nexport const ASSET_ROBLOX_TRI_COUNT = ${total};`,
);
writeFileSync(file, js);
console.log(`wrote ${file} (${total} tris total, ${Object.keys(assets).length} assets)`);
