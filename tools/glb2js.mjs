// Convert Sculta GLB files into an embedded JS mesh module for the game.
// Usage: node tools/glb2js.mjs <asset-dir> <out-js>
// Each <name>.glb in <asset-dir> becomes ASSETS[name] = { tris: [...] }.
// A tri is [x0,y0,z0, x1,y1,z1, x2,y2,z2, r,g,b] — flat positions + flat colour.
// glTF is Y-up; our world is Y-up with +Z = south, so coordinates pass through.
// Colour comes from the primitive's material baseColorFactor (sRGB), else
// COLOR_0 average, else white. No textures, no skinning — low-poly only.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error('usage: node tools/glb2js.mjs <asset-dir> <out-js>');
  process.exit(2);
}

function parseGLB(buf) {
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  if (magic !== 0x46546c67 || version !== 2) throw new Error('not a glTF 2.0 GLB');
  let off = 12;
  let json = null;
  let bin = null;
  while (off < totalLen) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  if (!json) throw new Error('no JSON chunk');
  return { json, bin };
}

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gltf, bin, idx) {
  const acc = gltf.accessors[idx];
  const bv = gltf.bufferViews[acc.bufferView];
  const start = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const n = TYPE_N[acc.type];
  const compSize = COMP[acc.componentType];
  const stride = bv.byteStride ?? compSize * n;
  const out = [];
  for (let i = 0; i < acc.count; i++) {
    const o = start + i * stride;
    for (let k = 0; k < n; k++) {
      if (acc.componentType === 5126) out.push(bin.readFloatLE(o + k * 4));
      else if (acc.componentType === 5123) out.push(bin.readUInt16LE(o + k * 2));
      else if (acc.componentType === 5125) out.push(bin.readUInt32LE(o + k * 4));
      else if (acc.componentType === 5121) out.push(bin.readUInt8(o + k));
      else if (acc.componentType === 5122) out.push(bin.readInt16LE(o + k * 2));
      else if (acc.componentType === 5120) out.push(bin.readInt8(o + k));
      else throw new Error('unsupported component type ' + acc.componentType);
    }
  }
  return out;
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const assets = {};
let totalTris = 0;
for (const file of readdirSync(dir).sort()) {
  if (extname(file) !== '.glb') continue;
  const name = basename(file, '.glb');
  const { json: gltf, bin } = parseGLB(readFileSync(join(dir, file)));
  if (!bin) throw new Error(`${file}: no BIN chunk`);
  const tris = [];
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      if (prim.mode !== undefined && prim.mode !== 4) continue; // triangles only
      const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
      const idx = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
      let color = [255, 255, 255];
      const mat = prim.material !== undefined ? (gltf.materials ?? [])[prim.material] : null;
      const bc = mat?.pbrMetallicRoughness?.baseColorFactor;
      if (bc) {
        // baseColorFactor is linear; convert back to sRGB for the canvas.
        const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
        color = [Math.round(toSrgb(bc[0]) * 255), Math.round(toSrgb(bc[1]) * 255), Math.round(toSrgb(bc[2]) * 255)];
      } else if (prim.attributes.COLOR_0 !== undefined) {
        const c0 = readAccessor(gltf, bin, prim.attributes.COLOR_0);
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < c0.length; i += 4) { r += c0[i]; g += c0[i + 1]; b += c0[i + 2]; n++; }
        color = [Math.round((r / n) * 255), Math.round((g / n) * 255), Math.round((b / n) * 255)];
      }
      const triCount = idx ? idx.length / 3 : pos.length / 9;
      for (let t = 0; t < triCount; t++) {
        const a = idx ? idx[t * 3] : t * 3;
        const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        tris.push([
          +pos[a * 3].toFixed(3), +pos[a * 3 + 1].toFixed(3), +pos[a * 3 + 2].toFixed(3),
          +pos[b * 3].toFixed(3), +pos[b * 3 + 1].toFixed(3), +pos[b * 3 + 2].toFixed(3),
          +pos[c * 3].toFixed(3), +pos[c * 3 + 1].toFixed(3), +pos[c * 3 + 2].toFixed(3),
          color[0], color[1], color[2],
        ]);
      }
    }
  }
  assets[name] = { tris };
  totalTris += tris.length;
  console.log(`${name}: ${tris.length} tris`);
}

const js = `// 3D assets for Kampung Warteg — generated from Sculta (GPL-3.0) GLB output.
// See assets/sculta/ for the Sculta-Pipe scripts that authored these models
// and NOTICE.md for the licence note. Do not hand-edit: regenerate with
// node tools/glb2js.mjs assets/glb game/src/assets3d.js
// Each tri: [x0,y0,z0, x1,y1,z1, x2,y2,z2, r,g,b] — Y-up, +Z = south, sRGB.
export const ASSETS = ${JSON.stringify(assets)};
export const ASSET_TRI_COUNT = ${totalTris};
`;
writeFileSync(out, js);
console.log(`wrote ${out} (${totalTris} tris total, ${(Buffer.byteLength(js) / 1024).toFixed(1)} KiB)`);
