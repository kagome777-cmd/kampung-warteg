// Convert ts23d Roblox GLB files into an embedded JS mesh module for the game.
// Usage: node tools/roblox2js.mjs <asset-dir> <out-js>
// Each <name>.glb in <asset-dir> becomes ASSETS_ROBLOX[name] = { tris: [...] }.
// A tri is [x0,y0,z0, x1,y1,z1, x2,y2,z2, r,g,b] — flat positions + flat colour.
//
// ts23d GLBs differ from the Sculta ones (tools/glb2js.mjs) in three ways:
//  1. The models are authored Z-up; the root node carries a quaternion that
//     rotates Z-up to Y-up. Node transforms (root rotation + child
//     translations as pivots) must be composed, not ignored.
//  2. Colours live in COLOR_0 as NORMALIZED integers (VEC4 UINT16, 0-65535,
//     or VEC4 UBYTE, 0-255) and vary PER VERTEX inside one primitive, so the
//     colour must be baked per triangle (average of its 3 vertices), never
//     averaged per primitive.
//  3. One material is glass (alphaMode BLEND, alpha < 1) — the etalase pane.
//     The software renderer has no transparency for tris, so glass
//     primitives are skipped (the food inside stays visible).
// Output is in game space: Y-up, front faces +Z (south), base at y=0,
// centred on the origin in X/Z (same contract as instanceAsset in
// render3d.js). The facing rotation (+90 deg about Y) turns the model's
// -Y front into +Z after the root Z-up->Y-up rotation.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error('usage: node tools/roblox2js.mjs <asset-dir> <out-js>');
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
// Max value for normalized integer colour components.
const COMP_MAX = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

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

// --- 4x4 matrix helpers (row-major, column vectors) ---
function matIdentity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function matMul(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[r * 4 + k] * b[k * 4 + c];
      o[r * 4 + c] = s;
    }
  }
  return o;
}
function matFromTRS(t, q, s) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const [sx, sy, sz] = s;
  return [
    (1 - (yy + zz)) * sx, (xy - wz) * sy, (xz + wy) * sz, t[0],
    (xy + wz) * sx, (1 - (xx + zz)) * sy, (yz - wx) * sz, t[1],
    (xz - wy) * sx, (yz + wx) * sy, (1 - (xx + yy)) * sz, t[2],
    0, 0, 0, 1,
  ];
}
function matRotY(deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
}
function applyMat(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}

const assets = {};
let totalTris = 0;
for (const file of readdirSync(dir).sort()) {
  if (extname(file) !== '.glb') continue;
  const name = basename(file, '.glb');
  const { json: gltf, bin } = parseGLB(readFileSync(join(dir, file)));
  if (!bin) throw new Error(`${file}: no BIN chunk`);

  // Compose world transforms for every node (scene graph walk).
  const nodeMat = new Array(gltf.nodes.length);
  function walk(ni, parentMat) {
    const node = gltf.nodes[ni];
    let local = matIdentity();
    if (node.matrix) {
      // glTF matrices are column-major; transpose into our row-major.
      const cm = node.matrix;
      local = [
        cm[0], cm[4], cm[8], cm[12],
        cm[1], cm[5], cm[9], cm[13],
        cm[2], cm[6], cm[10], cm[14],
        cm[3], cm[7], cm[11], cm[15],
      ];
    } else {
      local = matFromTRS(
        node.translation ?? [0, 0, 0],
        node.rotation ?? [0, 0, 0, 1],
        node.scale ?? [1, 1, 1],
      );
    }
    const world = matMul(parentMat, local);
    nodeMat[ni] = world;
    for (const child of node.children ?? []) walk(child, world);
  }
  for (const scene of gltf.scenes ?? []) {
    for (const root of scene.nodes ?? []) walk(root, matIdentity());
  }
  // Nodes not reachable from any scene (should not happen) get identity.
  for (let i = 0; i < nodeMat.length; i++) if (!nodeMat[i]) nodeMat[i] = matIdentity();

  // Facing rotation: model front (-Y in model space) becomes +Z (south)
  // after the root Z-up->Y-up rotation. Verified: root quaternion maps
  // (x,y,z)->(y,z,x), so the front lands on -X; +90 deg about Y maps -X to +Z.
  const faceRot = matRotY(90);

  const tris = [];
  let skippedGlass = 0;
  for (let ni = 0; ni < gltf.nodes.length; ni++) {
    const node = gltf.nodes[ni];
    if (node.mesh === undefined) continue;
    const mesh = gltf.meshes[node.mesh];
    const m = matMul(faceRot, nodeMat[ni]);
    for (const prim of mesh.primitives ?? []) {
      if (prim.mode !== undefined && prim.mode !== 4) continue;
      const mat = prim.material !== undefined ? (gltf.materials ?? [])[prim.material] : null;
      const bc = mat?.pbrMetallicRoughness?.baseColorFactor;
      // Skip glass: blended alpha or a translucent base colour.
      if (mat?.alphaMode === 'BLEND' || (bc && bc[3] !== undefined && bc[3] < 1)) {
        skippedGlass++;
        continue;
      }
      const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
      const idx = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
      // Per-vertex colour (COLOR_0), normalized by component type.
      let col = null;
      let colMax = 255;
      if (prim.attributes.COLOR_0 !== undefined) {
        const cAcc = gltf.accessors[prim.attributes.COLOR_0];
        colMax = COMP_MAX[cAcc.componentType] ?? 255;
        col = readAccessor(gltf, bin, prim.attributes.COLOR_0);
      }
      const nComp = col ? TYPE_N[gltf.accessors[prim.attributes.COLOR_0].type] : 0;
      let base = [255, 255, 255];
      if (bc) {
        const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
        base = [Math.round(toSrgb(bc[0]) * 255), Math.round(toSrgb(bc[1]) * 255), Math.round(toSrgb(bc[2]) * 255)];
      }
      const triCount = idx ? idx.length / 3 : pos.length / 9;
      for (let t = 0; t < triCount; t++) {
        const a = idx ? idx[t * 3] : t * 3;
        const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
        const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        const pa = applyMat(m, [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]]);
        const pb = applyMat(m, [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]]);
        const pc = applyMat(m, [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]]);
        let rgb = base;
        if (col) {
          let r = 0, g = 0, bl = 0;
          for (const vi of [a, b, c]) {
            r += col[vi * nComp] / colMax;
            g += col[vi * nComp + 1] / colMax;
            bl += col[vi * nComp + 2] / colMax;
          }
          rgb = [Math.round((r / 3) * 255), Math.round((g / 3) * 255), Math.round((bl / 3) * 255)];
        }
        tris.push([
          +pa[0].toFixed(3), +pa[1].toFixed(3), +pa[2].toFixed(3),
          +pb[0].toFixed(3), +pb[1].toFixed(3), +pb[2].toFixed(3),
          +pc[0].toFixed(3), +pc[1].toFixed(3), +pc[2].toFixed(3),
          rgb[0], rgb[1], rgb[2],
        ]);
      }
    }
  }
  // Centre X/Z on the origin, base Y at 0 (same contract as instanceAsset).
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const t of tris) {
    for (let i = 0; i < 3; i++) {
      minX = Math.min(minX, t[i * 3]); maxX = Math.max(maxX, t[i * 3]);
      minY = Math.min(minY, t[i * 3 + 1]); maxY = Math.max(maxY, t[i * 3 + 1]);
      minZ = Math.min(minZ, t[i * 3 + 2]); maxZ = Math.max(maxZ, t[i * 3 + 2]);
    }
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (const t of tris) {
    for (let i = 0; i < 3; i++) {
      t[i * 3] = +(t[i * 3] - cx).toFixed(3);
      t[i * 3 + 1] = +(t[i * 3 + 1] - minY).toFixed(3);
      t[i * 3 + 2] = +(t[i * 3 + 2] - cz).toFixed(3);
    }
  }
  assets[name] = { tris };
  totalTris += tris.length;
  console.log(`${name}: ${tris.length} tris, bbox x[${(minX - cx).toFixed(2)},${(maxX - cx).toFixed(2)}] y[0,${(maxY - minY).toFixed(2)}] z[${(minZ - cz).toFixed(2)},${(maxZ - cz).toFixed(2)}]${skippedGlass ? ` (skipped ${skippedGlass} glass prim)` : ''}`);
}

const js = `// 3D assets for Kampung Warteg — generated from ts23d Roblox GLB output.
// See tools/roblox2js.mjs for the converter (node transforms, per-triangle
// COLOR_0, glass skipped, front faces +Z/south). Do not hand-edit:
// regenerate with node tools/roblox2js.mjs <dir-with-glb> game/src/assets-roblox.js
// Each tri: [x0,y0,z0, x1,y1,z1, x2,y2,z2, r,g,b] — Y-up, +Z = south, sRGB,
// base at y=0, centred on the origin in X/Z.
export const ASSETS_ROBLOX = ${JSON.stringify(assets)};
export const ASSET_ROBLOX_TRI_COUNT = ${totalTris};
`;
writeFileSync(out, js);
console.log(`wrote ${out} (${totalTris} tris total, ${(Buffer.byteLength(js) / 1024).toFixed(1)} KiB)`);
