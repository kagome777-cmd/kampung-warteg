// 3D low-poly renderer for Kampung Warteg — software 3D on the 2D canvas.
// Same interface as the old 2D renderer: createRenderer(canvas) returns
// { draw, resize, cameraFor }. Game logic is untouched; only the painting
// changes. All art is procedural (boxes/prisms/cylinders) plus Roblox GLB
// meshes (game/src/assets-roblox.js, ts23d output) for the hero buildings,
// landmarks (masjid, jembatan, warung kelontong, bengkel) and food, plus
// Sculta GLB meshes (game/src/assets3d.js) for the coffee shop, trees and
// decor — no image files, no WebGL, no network.
//
// Style lock (see STYLE-LOCK-3D.md): Roblox block style (user decision
// Dec 25) — big square heads, chunky block limbs, bright flat colours,
// large readable accessories. Perspective follow camera, south of the
// player looking north (building fronts + signs face south). Warm sun +
// cool fill, flat shading, one shared palette, silhouette-first low-poly.
import {
  TILE, MAP_W, MAP_H, DISTRICTS, RIVER,
} from './config.js';
import {
  T_GRASS, T_ROAD, T_WATER, T_BRIDGE, T_FLOOR, T_WALL, tileAt, districtAt,
} from './world.js';
import { clockText, daylight, hourOf } from './world.js';
import { ASSETS } from './assets3d.js';
import { ASSETS_ROBLOX } from './assets-roblox.js';

// ---------- palette (shared, from the 2D game) ----------
const PAL = {
  grass: '#8fae5e', grassLight: '#a5c478', grassDark: '#7a9c4e',
  road: '#c2a06b', roadDash: '#e8dcc0',
  water: '#4f8fb5', waterLight: '#7fb5d4',
  bridge: '#a97e50', bridgeDark: '#8a6a42',
  floor: '#cbb28a', wall: '#8a6d4b',
  cream: '#f5e6c8', creamDark: '#e8d9b8',
  roofRed: '#b03a2e', roofBlue: '#2c3e70', roofGrey: '#5d6d7e', roofBrown: '#7d5a3c',
  dome: '#2e8b57', gold: '#d4af37', mosqueWhite: '#f5efe0',
  wood: '#6b4a2f', woodDark: '#5a3d26', woodLight: '#8a6d4b',
  leaf: '#4e8a3e', leafDark: '#3f7a34', leafLight: '#6fbf4a',
  trunk: '#6b4a2f',
  skin: '#f2c89b', skinDark: '#e0b183',
  sariPink: '#e84393',
  signBoard: '#fff8e7', signBorder: '#6b4a2f', signText: '#333333',
  lampGlow: '#ffd76a',
};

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
function shadeColor(rgb, f) {
  return `rgb(${Math.min(255, Math.round(rgb[0] * f))},${Math.min(255, Math.round(rgb[1] * f))},${Math.min(255, Math.round(rgb[2] * f))})`;
}

// Sun: warm, from the south-east and high (so south + top faces read bright).
const SUN = vnorm([0.45, 0.85, 0.55]);

// ---------- mesh helpers ----------
// A tri is [x0,y0,z0, x1,y1,z1, x2,y2,z2, r,g,b, solid] (Y-up, +Z = south, sRGB).
// pushTri computes nothing; shading happens at draw time from the normal.
// solid = 1 for faces of a closed solid (box/cylinder/cone/blob/Sculta mesh):
// the renderer backface-culls those (a face pointing away from the camera is
// hidden inside its own solid). Single-sided quads (ground, lines, banners,
// water shimmer) are solid = 0 and are never culled.
function pushTri(tris, a, b, c, rgb, solid = false) {
  tris.push([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], rgb[0], rgb[1], rgb[2], solid ? 1 : 0]);
}
function pushQuad(tris, a, b, c, d, rgb, solid = false) {
  pushTri(tris, a, b, c, rgb, solid);
  pushTri(tris, a, c, d, rgb, solid);
}
// Axis-aligned box centred at (cx,cy,cz), size w (x), h (y), d (z).
// rotX: optional rotation (radians) around the X axis through pivot [px,py,pz].
function pushBox(tris, cx, cy, cz, w, h, d, rgb, rotX = 0, pivot = null) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  let v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  if (rotX) {
    const [px, py, pz] = pivot || [cx, cy, cz];
    const c = Math.cos(rotX), s = Math.sin(rotX);
    v = v.map(([x, y, z]) => {
      const dy = y - py, dz = z - pz;
      return [x, py + dy * c - dz * s, pz + dy * s + dz * c];
    });
  }
  const [a, b, c, d2, e, f, g, h2] = v;
  pushQuad(tris, a, b, c, d2, rgb, true); // bottom
  pushQuad(tris, e, h2, g, f, rgb, true); // top
  pushQuad(tris, a, e, f, b, rgb, true); // north (-z)
  pushQuad(tris, c, g, h2, d2, rgb, true); // south (+z)
  pushQuad(tris, a, d2, h2, e, rgb, true); // west (-x)
  pushQuad(tris, b, f, g, c, rgb, true); // east (+x)
}
// Triangular prism (pitched roof): base rect w x d at y0, ridge along x at y1.
// The ridge runs east-west; the two slopes face north/south.
function pushPrismRoof(tris, cx, y0, cz, w, h, d, rgb) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  const y1 = y0 + h;
  const rW = [x0, y1, cz], rE = [x1, y1, cz];
  // Gable ends (triangles at x0 / x1).
  pushTri(tris, [x0, y0, z0], [x0, y0, z1], rW, rgb, true);
  pushTri(tris, [x1, y0, z1], [x1, y0, z0], rE, rgb, true);
  // North slope (faces -Z) and south slope (faces +Z). Winding: outward
  // (round-6 fix — the slopes were wound inward, so the coop roof read as
  // a hollow shell; same inward-winding bug as pushCyl/pushCone/pushBlob).
  pushQuad(tris, [x0, y0, z0], rW, rE, [x1, y0, z0], rgb, true);
  pushQuad(tris, [x1, y0, z1], rE, rW, [x0, y0, z1], rgb, true);
}
// Low-segment cylinder (n sides) centred at (cx,cy,cz), radius r, height h.
function pushCyl(tris, cx, cy, cz, r, h, n, rgb) {
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const top = [], bot = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    top.push([cx + Math.cos(a) * r, y1, cz + Math.sin(a) * r]);
    bot.push([cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushQuad(tris, bot[j], bot[i], top[i], top[j], rgb, true);
  }
  // Top cap as a fan (flat). Winding: outward/up (round-6 fix — the side
  // walls faced inward and the cap faced down, so a cylinder rendered as
  // only its far inner wall: the pond read as thin blue arcs in the grass
  // and the counter bowls/glasses were invisible).
  for (let i = 1; i < n - 1; i++) pushTri(tris, top[0], top[i + 1], top[i], rgb, true);
}
// Cone (n sides) with apex at (cx, cy + h/2, cz), base radius r.
function pushCone(tris, cx, cy, cz, r, h, n, rgb) {
  const apex = [cx, cy + h / 2, cz];
  const base = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    base.push([cx + Math.cos(a) * r, cy - h / 2, cz + Math.sin(a) * r]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pushTri(tris, base[j], base[i], apex, rgb, true);
  }
}
// Icosahedron-ish foliage blob: a low-poly sphere made of an octahedron
// subdivided once is overkill; use a 6-sided "diamond" (two pyramids).
function pushBlob(tris, cx, cy, cz, r, rgb) {
  const top = [cx, cy + r, cz];
  const bot = [cx, cy - r, cz];
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ring.push([cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r]);
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    // Winding: outward (round-6 fix — both pyramids were wound inward, so
    // a blob rendered as its far inner surface with inverted shading:
    // trees/food read dark and flat instead of sun-lit and solid).
    pushTri(tris, ring[j], ring[i], top, rgb, true);
    pushTri(tris, ring[i], ring[j], bot, rgb, true);
  }
}

// ---------- Sculta asset instancing ----------
// Place a Sculta mesh (tris in local coords, base at y=0, centred on origin)
// at world (x, z), rotated by rotY (radians), scaled by s. Returns tris.
function instanceAsset(tris, name, x, z, rotY = 0, s = 1) {
  const mesh = ASSETS[name];
  if (!mesh) return;
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  for (const t of mesh.tris) {
    const p = [];
    for (let i = 0; i < 3; i++) {
      let lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      const wx = lx * c + lz * sn;
      const wz = -lx * sn + lz * c;
      p.push([wx + x, ly, wz + z]);
    }
    pushTri(tris, p[0], p[1], p[2], [t[9], t[10], t[11]], true);
  }
}

// ---------- Roblox asset instancing (ts23d GLB, user decision Dec 25) ----------
// Same contract as instanceAsset, plus yOff (hero food sits on the warteg
// counter, not on the ground). Roblox meshes come from assets-roblox.js
// (tools/roblox2js.mjs + tools/roblox-variants.mjs): Y-up, front +Z/south,
// base at y=0, centred on the origin in X/Z.
function instanceRoblox(tris, name, x, z, rotY = 0, s = 1, yOff = 0) {
  const mesh = ASSETS_ROBLOX[name];
  if (!mesh) return;
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  for (const t of mesh.tris) {
    const p = [];
    for (let i = 0; i < 3; i++) {
      let lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      const wx = lx * c + lz * sn;
      const wz = -lx * sn + lz * c;
      p.push([wx + x, ly + yOff, wz + z]);
    }
    pushTri(tris, p[0], p[1], p[2], [t[9], t[10], t[11]], true);
  }
}
// Local space: origin at ground centre, facing +Z (south, toward camera).
// Roblox block style (user decision Dec 25 ~13:14 WIB): big square head,
// chunky block limbs, bright flat colours, large readable accessories.
// Height ~56 units. Returns tris in local coords; caller translates/rotates.
// Spec fields: shirt/skin/hair/pants/phase/moving, plus accessories —
// apron (+apronColor), ponytail, sanggul, mustache, sarong, helmetInHand,
// slingBag, daster, tie, folder, fishingRod, rantang, reversedCap, full
// (fuller body), kerudung, peci, cap, headband, strawHat, sash, basket.
function buildPerson(spec) {
  const tris = [];
  const shirt = hexRgb(spec.shirt || '#c0392b');
  const skin = hexRgb(spec.skin || PAL.skin);
  const hair = hexRgb(spec.hair || '#3a2a1a');
  const pants = hexRgb(spec.pants || '#3a3a4a');
  const phase = spec.phase || 0; // walk phase
  const swing = spec.moving ? Math.sin(phase) * 0.5 : 0;
  const torsoW = spec.full ? 24 : 22;
  const torsoD = spec.full ? 14 : 13;
  // Legs (chunky blocks, pivot at hip y=18, swing forward/back) — or a
  // checkered sarong (Pak RT) instead of trousers.
  if (spec.sarong) {
    const sr = hexRgb(spec.sarong);
    pushBox(tris, 0, 11, 0, 20, 18, 13, sr); // sarong skirt, waist to ankle
    // Check pattern, BIGGER (round 6, Paddy 9/10 point 5: the sarong
    // pattern must read) — taller check band + 5 wider front stripes.
    pushBox(tris, 0, 5, 0, 21, 4, 14, hexRgb('#2c3e70')); // check band
    pushBox(tris, 0, 12, 6.8, 3, 14, 1, hexRgb('#2c3e70')); // front stripes
    pushBox(tris, -6, 11, 6.8, 3, 14, 1, hexRgb('#2c3e70'));
    pushBox(tris, 6, 11, 6.8, 3, 14, 1, hexRgb('#2c3e70'));
    pushBox(tris, -9, 11, 6.8, 2, 14, 1, hexRgb('#2c3e70'));
    pushBox(tris, 9, 11, 6.8, 2, 14, 1, hexRgb('#2c3e70'));
  } else {
    pushBox(tris, -4.5, 9, 0, 8, 18, 8, pants, swing, [-4.5, 18, 0]);
    pushBox(tris, 4.5, 9, 0, 8, 18, 8, pants, -swing, [4.5, 18, 0]);
  }
  // Torso (chunky block).
  pushBox(tris, 0, 28, 0, torsoW, 20, torsoD, shirt);
  // Daster flare (Mbak Wulan): the dress flares below the waist + flower
  // dots on the chest, so the daster reads as a dress, not a shirt.
  // BIG flower pattern (Paddy audit 9.5/10 point 4: the old r=4.5 dots
  // read as solid pink) — 5 large blooms across the chest + 3 on the
  // skirt flare, white/yellow/orange against the pink daster, each big
  // enough to read as a flower at screenshot size. Enlarged again in
  // round 8 (Paddy 9/10 point 3: chest r=9, skirt r=8.5) and round 9
  // (Paddy 9.5/10 point 2: chest r=11, skirt r=10, pushed 0.5u prouder
  // of the cloth so the caps read instead of sinking into the torso).
  // Round 12 (Paddy 9.5/10 point 2 AGAIN: blooms still not clear at FULL
  // size without crop): the old r=11 BLOBS overlapped — spacing 6u is far
  // less than the 22u diameter, so the 5 chest blooms merged into one
  // spiky multicolour mass that hid the pink daster entirely; it read as
  // a pile of cones, not flowers on a dress. Root cause is SHAPE, not
  // size: 3D blobs protruding in all directions merge at this scale. Now
  // FLAT flower plates ON the dress front, like the apron: thin boxes
  // (depth 1) flush on the cloth, spaced wider than they are wide so
  // they stay separate, high-contrast colours with a dark centre dot
  // proud of each face. The pink daster shows between them, so the dress
  // reads as pink WITH flowers. Body scale stays 1.7u.
  if (spec.daster) {
    pushBox(tris, 0, 24, 0, torsoW + 2, 12, torsoD + 1, shirt);
    const chestFlowers = [
      { x: -7, y: 33, c: '#ffffff' },
      { x: 0, y: 36, c: '#6c3483' },
      { x: 7, y: 33, c: '#f1c40f' },
    ];
    for (const f of chestFlowers) {
      pushBox(tris, f.x, f.y, torsoD / 2 + 0.5, 7, 7, 1, hexRgb(f.c)); // petal plate
      pushBox(tris, f.x, f.y, torsoD / 2 + 1.2, 2.5, 2.5, 1, hexRgb('#7b241c')); // centre dot
    }
    const skirtFlowers = [
      { x: -6, y: 21, c: '#f1c40f' },
      { x: 6, y: 21, c: '#ffffff' },
    ];
    for (const f of skirtFlowers) {
      pushBox(tris, f.x, f.y, (torsoD + 1) / 2 + 0.5, 6, 6, 1, hexRgb(f.c));
      pushBox(tris, f.x, f.y, (torsoD + 1) / 2 + 1.2, 2, 2, 1, hexRgb('#7b241c'));
    }
  }
  // Apron on the front of the torso (Sari: blue; Bu Tini: cream).
  // Round 11 (Paddy 9.5/10 point 4): Bu Tini's cream apron read as a
  // small pale patch on her green kebaya. Now bigger on a full body
  // (20x20, covers the torso front) with a dark outline backing so the
  // cream face pops; Sari's blue apron gets the same treatment
  // (dark-blue outline) — hers already read, the outline only sharpens
  // it. Body scale stays 1.7u — only the accessory grows.
  if (spec.apron) {
    const aw = spec.full ? 20 : 16, ah = spec.full ? 20 : 16;
    const az = torsoD / 2 + 0.5;
    if (spec.apronOutline) pushBox(tris, 0, 28, az - 0.25, aw + 2, ah + 2, 1, hexRgb(spec.apronOutline));
    pushBox(tris, 0, 28, az, aw, ah, 2, hexRgb(spec.apronColor || '#fff8e7'));
  }
  // Tie down the front (Pak Bram) — wider in round 6 (Paddy 9/10 point 5).
  if (spec.tie) pushBox(tris, 0, 29, torsoD / 2 + 1, 5, 16, 1.5, hexRgb(spec.tie));
  // Sling-bag strap (diagonal quad across the chest) + bag at the left hip.
  if (spec.slingBag) {
    pushQuad(tris, [10, 37, torsoD / 2 + 1.2], [-10, 21, torsoD / 2 + 1.2], [-10, 24, torsoD / 2 + 1.2], [10, 40, torsoD / 2 + 1.2], hexRgb('#5a3d26'));
    pushBox(tris, -13, 18, 0, 8, 10, 5, hexRgb('#6b4a2f'));
  }
  // Accessories (Paddy audit 8.5/10: "karakter balok seragam" — every
  // neighbour needs a distinct silhouette, per the design file: ponytail,
  // sanggul, peci + sarong + mustache, helmet in hand, basket, daster,
  // caping + fishing rod, tie + folder).
  if (spec.headband) {
    // Sports headband wrapping the forehead (twins at the field).
    pushBox(tris, 0, 49, 0, 17.5, 3, 15.5, hexRgb(spec.headband));
  }
  if (spec.strawHat) {
    // Wide-brim fishing hat / caping (Pakde Karso): flat brim + low crown.
    pushCyl(tris, 0, 55.5, 0, 13, 2, 8, hexRgb('#d9a441'));
    pushCone(tris, 0, 58, 0, 8, 6, 8, hexRgb('#c08a2e'));
  }
  if (spec.sash) {
    // Waist belt + shoulder strap (kept for compat; not used in the design).
    const s = hexRgb(spec.sash);
    pushBox(tris, 0, 20, 0, 23, 3, 14, s); // belt
    pushBox(tris, -6, 28, 7, 4, 18, 2, s); // strap over the right shoulder
  }
  // Arms (chunky, pivot at shoulder y=35, swing opposite to the legs).
  pushBox(tris, -14.5, 26, 0, 7, 18, 7, shirt, -swing, [-14.5, 35, 0]);
  pushBox(tris, 14.5, 26, 0, 7, 18, 7, shirt, swing, [14.5, 35, 0]);
  // Hands — or what the hands hold.
  if (spec.helmetInHand) {
    // Dimas holds his green ojek helmet in his left hand (not worn).
    pushBox(tris, -14.5, 12, 0, 10, 8, 10, hexRgb(spec.helmetInHand));
    pushBox(tris, -14.5, 12, 5.5, 10, 3, 1, hexRgb('#222222')); // visor
    pushBox(tris, 14.5, 15, 0, 7, 4, 7, skin);
  } else if (spec.rantang) {
    // Sari's lunch box: a BIG red BOX with a white lid + handle, held
    // forward of her side so it reads as a lunchbox (kotak makan) from
    // the 3/4 camera (Paddy audit 9.5/10 point 3: the old r=8 cylinders
    // read as a tiny red bucket, ~15px, not a lunchbox). 20 wide x 12
    // tall x 14 deep, bright red, white lid, dark handle on top — bigger
    // again in round 6 (Paddy 9/10 point 5: accessories may grow, body
    // stays 1.7u).
    pushBox(tris, -15, 11, 7, 20, 12, 14, hexRgb('#e74c3c'));
    pushBox(tris, -15, 18.5, 7, 20, 3.5, 14, hexRgb('#f5f5f5'));
    pushBox(tris, -15, 21.5, 7, 10, 2.5, 2.5, hexRgb('#5a3d26')); // handle
    pushBox(tris, 14.5, 15, 0, 7, 4, 7, skin);
  } else if (spec.basket) {
    // Mbak Wulan carries her shopping basket at her side (visible from
    // the front camera), not on her back where it hides. BIGGER (Paddy
    // audit 9.5/10 point 4: the old 16x12 basket + r=5 blobs barely
    // read) — 24 wide, produce heaped above the rim, held forward;
    // bigger again in round 6 (Paddy 9/10 point 5).
    pushBox(tris, -19, 12, 3, 24, 16, 16, hexRgb('#8a6d4b'));
    pushBlob(tris, -24, 21, 3, 7, hexRgb('#4e8a3e'));
    pushBlob(tris, -14, 21, 3, 7, hexRgb('#6fbf4a'));
    pushBlob(tris, -19, 24, 3, 6.5, hexRgb('#e67e22'));
    pushBox(tris, 14.5, 15, 0, 7, 4, 7, skin);
  } else {
    pushBox(tris, -14.5, 15, 0, 7, 4, 7, skin);
    pushBox(tris, 14.5, 15, 0, 7, 4, 7, skin);
  }
  if (spec.folder) {
    // Pak Bram's folder/map, held flat at his right side — the large face
    // now turns SOUTH toward the camera (round 8, Paddy 9/10 point 3: the
    // old 6-thick x 19-deep folder showed only its 6-wide edge from the
    // south camera, a ~13px sliver). Enlarged in round 9 (Paddy 9.5/10
    // point 2: folder still not clear at 54px char size) — 23 wide x 28
    // tall x 6 thick, cream with a red band on the south face, moved 2u
    // forward so the face sits flush with the torso front instead of
    // sinking behind it. Round 10 (Paddy 9.5/10 point 2 again: still not
    // clear at FULL size without crop): the real problem was CONTRAST,
    // not size — a cream folder on Bram's white shirt reads as one
    // white blob. Now KRAFT BROWN (#b07a3e) with a WIDER red band and a
    // cream label card, so it reads as a folder against the white shirt
    // even at 54px; enlarged slightly to 26 wide x 30 tall. Body scale
    // stays 1.7u — only the accessory grows.
    // Round 12 (Paddy 9.5/10 point 1 AGAIN: still not clear at FULL size
    // without crop): at his side (x=+18, his LEFT) the folder sat on the
    // FAR side from the SW shot-2 camera, half-hidden behind his arm and
    // torso, reading as a brown box at his hip. Root cause is PLACEMENT,
    // not size/contrast (rounds 9-11 already grew it to 30x34 and framed
    // it dark-on-kraft). Mirrored to x=-18 — his RIGHT, the NEAR side
    // from the SW camera — so the full dark-bordered kraft face, red band
    // and cream label show instead of peeking from behind his torso. The
    // tie stays clear (folder edge at x=-3, tie at -2.5..2.5). Body scale
    // stays 1.7u — only the accessory moves.
    pushBox(tris, -18, 15, 4, 30, 34, 6, hexRgb('#4a2c14')); // dark body = outline
    pushBox(tris, -18, 15, 7.5, 28, 32, 1, hexRgb('#b07a3e')); // kraft face
    pushBox(tris, -18, 24, 8.2, 29, 8, 1, hexRgb('#e74c3c')); // red band
    pushBox(tris, -18, 9, 8.2, 18, 11, 1, hexRgb('#fff8e7')); // cream label
  }
  if (spec.fishingRod) {
    // Pakde Karso's rod: a long thin pole in his right hand, leaning
    // forward toward the camera so it reads at screenshot size.
    pushBox(tris, 14.5, 32, 0, 2, 40, 2, hexRgb('#5a3d26'), 0.35, [14.5, 15, 0]);
  }
  // Head (big Roblox square head) + straight-line mouth.
  pushBox(tris, 0, 46, 0, 17, 17, 15, skin);
  // Face: dot eyes + straight-line mouth, proud of the front face.
  const dark = hexRgb('#222222');
  pushBox(tris, -4, 48, 7.8, 2.5, 3, 1, dark);
  pushBox(tris, 4, 48, 7.8, 2.5, 3, 1, dark);
  pushBox(tris, 0, 42.5, 7.8, 5, 1.5, 1, dark);
  // Mustache under the nose (Pak RT) — wider in round 6 (Paddy 9/10 point 5).
  if (spec.mustache) pushBox(tris, 0, 44.5, 7.8, 11, 2.5, 1.5, dark);
  // Hair / head coverings.
  if (spec.kerudung) {
    // Veil: cap on top + side drapes + back drape + shoulder drape, framing
    // the face (never covering it).
    const v = hexRgb(spec.kerudung);
    pushBox(tris, 0, 54, 0, 19, 5, 17, v); // cap
    pushBox(tris, -9, 46, 0, 2.5, 16, 15, v); // left drape
    pushBox(tris, 9, 46, 0, 2.5, 16, 15, v); // right drape
    pushBox(tris, 0, 46, -7.5, 19, 16, 2.5, v); // back drape
    pushBox(tris, 0, 38, 1, 24, 4, 16, v); // shoulder drape
  } else if (spec.peci) {
    // Black peci cap (Pak RT) — bigger in round 6 (Paddy 9/10 point 5).
    pushBox(tris, 0, 55, 0, 13, 5, 13, hexRgb('#1a1a1a'));
  } else if (spec.cap) {
    // Workshop cap with a brim.
    pushBox(tris, 0, 55, 0, 15, 4, 14, hexRgb(spec.cap));
    pushBox(tris, 0, 53, 9, 14, 2, 5, hexRgb(spec.cap));
  } else if (spec.reversedCap) {
    // Cap worn backwards (one of the twins): brim at the back.
    pushBox(tris, 0, 55, 0, 15, 4, 14, hexRgb(spec.reversedCap));
    pushBox(tris, 0, 53, -9, 14, 2, 5, hexRgb(spec.reversedCap));
  } else {
    // Hair: cap + back.
    pushBox(tris, 0, 54, 0, 18, 5, 16, hair);
    pushBox(tris, 0, 48, -7, 18, 9, 2.5, hair);
  }
  // Ponytail (Sari): hair tied back, hanging down behind the shoulders.
  // Offset to her left and longer/thicker (Paddy audit 9/10 point 1:
  // centred behind the head it was hidden from the south camera even at
  // a 3/4 angle — the tail must peek out past the head's west edge).
  if (spec.ponytail) {
    pushBox(tris, 0, 54, 0, 18, 5, 16, hair); // hair cap
    // Tail down the back — thicker/longer in round 6 (Paddy 9/10 point 5:
    // Sari's ponytail must read at the closer camera).
    pushBox(tris, -6, 40, -8.5, 8, 24, 4.5, hair); // tail down the back
    pushBlob(tris, -6, 27, -8.5, 4, hair); // tail tip
  }
  // Sanggul (Bu Tini): hair bun on top-back of the head.
  if (spec.sanggul) {
    pushBox(tris, 0, 54, 0, 18, 5, 16, hair); // hair cap
    pushBox(tris, 0, 57, -3, 9, 6, 8, hair); // bun (bigger, round 6)
  }
  return tris;
}

// Place a built person at world (x, z), facing rotY, scaled by s, lifted by yOff.
function placePerson(tris, personTris, x, z, rotY = 0, s = 1, yOff = 0) {
  const c = Math.cos(rotY), sn = Math.sin(rotY);
  for (const t of personTris) {
    const p = [];
    for (let i = 0; i < 3; i++) {
      const lx = t[i * 3] * s, ly = t[i * 3 + 1] * s, lz = t[i * 3 + 2] * s;
      p.push([lx * c + lz * sn + x, ly + yOff, -lx * sn + lz * c + z]);
    }
    pushTri(tris, p[0], p[1], p[2], [t[9], t[10], t[11]], t[12] === 1);
  }
}

// ---------- procedural motorbike ----------
function buildBike() {
  const tris = [];
  const red = hexRgb('#b03a2e');
  const dark = hexRgb('#222222');
  const steel = hexRgb('#8a8f96');
  // Wheels: low-segment cylinders rotated so the axis is along X.
  // (pushCyl is Y-axis; rotate the points: (x,y,z) -> (x,z,-y) gives X-axis.)
  function wheel(cx, cz) {
    const tmp = [];
    pushCyl(tmp, 0, 0, 0, 7, 4, 8, dark);
    for (const t of tmp) {
      const p = [];
      for (let i = 0; i < 3; i++) {
        const [x, y, z] = [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]];
        p.push([x + cx, z + 8, -y + cz]);
      }
      pushTri(tris, p[0], p[1], p[2], [t[9], t[10], t[11]], t[12] === 1);
    }
  }
  wheel(-16, 0);
  wheel(16, 0);
  // Body, seat, tank, handlebars.
  pushBox(tris, 0, 10, 0, 34, 6, 8, red);
  pushBox(tris, -6, 15, 0, 14, 4, 8, hexRgb('#3a2a1a'));
  pushBox(tris, 8, 15, 0, 10, 5, 8, red);
  pushBox(tris, 16, 18, 0, 3, 6, 3, steel);
  pushBox(tris, 16, 21, 0, 12, 2, 2, steel);
  return tris;
}
const BIKE_TRIS = buildBike();

export { PAL, pushTri, pushQuad, pushBox, pushPrismRoof, pushCyl, pushCone, pushBlob, instanceAsset, instanceRoblox, buildPerson, placePerson, BIKE_TRIS };

// ---------- static scene ----------
// Build once per map seed: ground, roads, river, bridge, district floors,
// Sculta buildings/stalls, houses, trees, decor, banners.
// Returns { ground, objects, shadows, signs, glow } where ground/objects are
// tri lists, shadows are {x,z,w,d} footprint quads, signs are
// {x,y,z,halfW,label,labelEn} in world coords, glow are {x,y,z} night lights.
function mixHex(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return [Math.round(ca[0] * (1 - t) + cb[0] * t), Math.round(ca[1] * (1 - t) + cb[1] * t), Math.round(ca[2] * (1 - t) + cb[2] * t)];
}
function inDistrict(x, y) {
  for (const d of DISTRICTS) {
    if (x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h) return d;
  }
  return null;
}
const HOUSE_VARIANT = {
  '#c96f4a': 'rumah_a', '#7d9b6a': 'rumah_b', '#b5533c': 'rumah_c', '#8a6d4b': 'rumah_d',
};
const STALLS = [
  { name: 'stall_sayur', roblox: 'lapak_pasar_roblox', label: 'SAYUR', labelEn: 'VEGETABLES' },
  { name: 'stall_buah', roblox: 'lapak_buah', label: 'BUAH', labelEn: 'FRUIT' },
  { name: 'stall_ikan', roblox: 'lapak_ikan', label: 'IKAN', labelEn: 'FISH' },
  { name: 'stall_bumbu', roblox: 'lapak_bumbu', label: 'BUMBU', labelEn: 'SPICES' },
];

function buildStatic(map) {
  const ground = [], objects = [], shadows = [], signs = [], glow = [];
  const W = MAP_W * TILE, H = MAP_H * TILE;
  const grass = hexRgb(PAL.grass);
  // Big grass base, extended far past the map so the camera never sees the void.
  pushQuad(ground, [-1000, 0, -1000], [W + 600, 0, -1000], [W + 600, 0, H + 600], [-1000, 0, H + 600], grass);
  // Road tiles, merged into horizontal runs.
  for (let y = 0; y < MAP_H; y++) {
    let x = 0;
    while (x < MAP_W) {
      if (tileAt(map, x, y) !== T_ROAD) { x++; continue; }
      let x1 = x;
      while (x1 + 1 < MAP_W && tileAt(map, x1 + 1, y) === T_ROAD) x1++;
      pushQuad(ground, [x * TILE, 0.05, y * TILE], [(x1 + 1) * TILE, 0.05, y * TILE], [(x1 + 1) * TILE, 0.05, (y + 1) * TILE], [x * TILE, 0.05, (y + 1) * TILE], hexRgb(PAL.road));
      x = x1 + 1;
    }
  }
  // River (one big quad) + bridge deck area left open for the bridge box.
  pushQuad(ground, [0, 0.1, RIVER.y0 * TILE], [W, 0.1, RIVER.y0 * TILE], [W, 0.1, (RIVER.y1 + 1) * TILE], [0, 0.1, (RIVER.y1 + 1) * TILE], hexRgb(PAL.water));
  // District floors (district ground colour mixed 35% over grass).
  for (const d of DISTRICTS) {
    if (d.id === 'jembatan') continue; // the river/bridge is the floor here
    const c = mixHex(PAL.grass, d.ground, 0.55);
    pushQuad(ground, [d.x * TILE, 0.15, d.y * TILE], [(d.x + d.w) * TILE, 0.15, d.y * TILE], [(d.x + d.w) * TILE, 0.15, (d.y + d.h) * TILE], [d.x * TILE, 0.15, (d.y + d.h) * TILE], c);
  }
  // Helper: place a Sculta building, record its shadow + sign.
  function building(name, cx, cz, s, signLocal, label, labelEn) {
    instanceAsset(objects, name, cx, cz, 0, s);
    const m = ASSETS[name];
    if (m) {
      // Shadow footprint from the mesh's local bbox (approx: use the asset's
      // known footprint via a fixed per-name size).
      const fp = FOOTPRINT[name] || [100, 80];
      shadows.push({ x: cx, z: cz, w: fp[0] * s + 12, d: fp[1] * s + 12 });
    }
    if (signLocal) {
      // Sculta local (lx,ly,lz) -> game (lx, lz, -ly), scaled.
      signs.push({
        x: cx + signLocal[0] * s, y: signLocal[2] * s, z: cz - signLocal[1] * s,
        halfW: (signLocal[3] || 75) * s, label, labelEn,
      });
    }
  }
  const dc = (id) => DISTRICTS.find((d) => d.id === id);
  const centre = (d) => [(d.x + d.w / 2) * TILE, (d.y + d.h / 2) * TILE];
  // Warteg (Roblox hero object, scale 26: 10.82u wide -> 281u, 5.84u tall
  // -> 152u — the red gable roof + etalase + tables replace the Sculta
  // warteg whose big empty grey roof Paddy flagged in shot 1). NO canvas
  // sign: the GLB already carries big 3D "WARTEG" letters on the fascia,
  // and the old overlay board sat in the middle of the frame covering
  // Sari and Bu Tini.
  let [cx, cz] = centre(dc('warteg'));
  instanceRoblox(objects, 'warteg_roblox', cx, cz, 0, 26);
  shadows.push({ x: cx, z: cz, w: 293, d: 204 });
  // WARTEG fascia: the GLB's 3D block letters distort from the hero
  // 3/4 camera (Paddy audit 9/10 point 2) — cover them with a flat
  // orange panel (measured letters x 283..389, y 89..105, z 575..577)
  // and a flat canvas sign in a clean font, which always reads.
  pushBox(objects, 336, 97, 578.5, 110, 18, 2, hexRgb('#f23c02'));
  signs.push({ x: 336, y: 97, z: 580, halfW: 55, label: 'WARTEG', labelEn: 'WARTEG STALL', fontMax: 30 });
  // Hanging lamps under the front eaves (warm at night — shot 4's "lampu
  // warteg menyala" and the rush cover's evening glow).
  for (const lx of [-60, 60]) {
    pushBlob(objects, cx + lx, 62, cz + 100, 5, hexRgb('#ffd76a'));
    glow.push({ x: cx + lx, y: 62, z: cz + 100 });
  }
  // Serving counter in front of the stall (Paddy audit 8.5/10: "makanan
  // di counter tidak terlihat") — a low wooden counter south of the stall
  // front with colourful food trays on top, so the rush cover shows the
  // food being served, not just a bare sign board.
  {
    const ccx = cx, ccz = cz + 140; // z 668, just south of the stall front
    pushBox(objects, ccx, 10, ccz, 220, 20, 24, hexRgb('#6b4a2f'));
    pushBox(objects, ccx, 21, ccz, 224, 2, 28, hexRgb('#8a6d4b')); // counter top
    // Raised etalase shelf (Paddy audit 9/10 point 2: the counter trays
    // were hidden behind customers' heads — at the 35° hero camera,
    // anything below y~45 at the counter is occluded). A wooden shelf at
    // the back of the counter lifts the hero dishes to y 53-76, above the
    // sight line over the queue's heads.
    // Raised etalase shelf, HIGHER (Paddy audit 9.5/10 point 2: at y 53
    // the food barely cleared the queue's heads) — shelf top now y=73,
    // so every dish clears the customers' 80-unit heads, with two small
    // support brackets so the shelf does not float.
    pushBox(objects, ccx, 68, ccz - 16, 220, 10, 20, hexRgb('#8a6d4b'));
    pushBox(objects, ccx - 90, 42, ccz - 16, 6, 42, 6, hexRgb('#6b4a2f'));
    pushBox(objects, ccx + 90, 42, ccz - 16, 6, 42, 6, hexRgb('#6b4a2f'));
    // Food trays, BIG and unmistakably food-shaped (Uchul correction:
    // "Nasi/Sayur bentuk makanan, bukan orang") — a wide rice bowl with a
    // white rice dome, a leafy vegetable basket, four smaller dishes, and
    // a rice pot overflowing at the end. The old r=9 bowls + r=6 mounds
    // read as tiny dots / little people at screenshot size.
    // Roblox hero food on the raised shelf (from the Roblox package): a
    // real nasi plate (rice dome + chicken + egg) and a sayur basket
    // (leafy greens), so the food reads as food, not dots — scale 26
    // (was 22), base on the shelf top (y=73). Ayam + es teh have no Roblox GLB in
    // the package, so they are built procedural in the same chunky
    // Roblox style: a tray of brown drumsticks and an orange iced-tea
    // glass with a straw.
    instanceRoblox(objects, 'nasi_roblox', ccx - 88, ccz - 16, 0, 26, 73);
    instanceRoblox(objects, 'sayur_roblox', ccx - 52, ccz - 16, 0, 26, 73);
    // Ayam goreng: a BIGGER tray with three brown drumsticks + white bones.
    pushBox(objects, ccx - 14, 75, ccz - 16, 46, 4, 26, hexRgb('#f5efe0'));
    pushBlob(objects, ccx - 28, 81, ccz - 16, 9, hexRgb('#8a5a3c'));
    pushBlob(objects, ccx - 14, 81, ccz - 16, 9, hexRgb('#7d4a2c'));
    pushBlob(objects, ccx, 81, ccz - 16, 9, hexRgb('#8a5a3c'));
    pushCyl(objects, ccx - 28, 81, ccz - 6, 2.5, 9, 6, hexRgb('#f5efe0')); // bone
    pushCyl(objects, ccx, 81, ccz - 6, 2.5, 9, 6, hexRgb('#f5efe0')); // bone
    // Es teh: a BIGGER orange-brown iced-tea glass with ice + a red straw.
    pushCyl(objects, ccx + 28, 87, ccz - 16, 12, 28, 10, hexRgb('#e67e22'));
    pushCyl(objects, ccx + 28, 99, ccz - 16, 10, 3, 10, hexRgb('#f5efe0')); // ice
    pushCyl(objects, ccx + 33, 103, ccz - 16, 2, 16, 6, hexRgb('#e74c3c')); // straw
    // Rice pot at the right end, ON the shelf (was on the counter top
    // where the queue hid it): brown pot with a white rice dome
    // overflowing the top, so "nasi" reads even from a distance.
    pushCyl(objects, ccx + 98, 79, ccz - 16, 12, 12, 8, hexRgb('#5a3d26'));
    pushBlob(objects, ccx + 98, 87, ccz - 16, 9, hexRgb('#fff8e7'));
    // Front ledge + four smaller dishes: orange sayur lodeh, yellow
    // tempe, red sambal, brown ayam — each a bowl + a coloured food
    // mound. They used to sit on the counter top (y=26) where the
    // customers hid them; now they ride a front ledge at y=72, above
    // the queue's heads, in front of the big dishes.
    pushBox(objects, ccx, 68, ccz + 2, 220, 8, 16, hexRgb('#8a6d4b'));
    const foods = ['#e67e22', '#f1c40f', '#e74c3c', '#8a5a3c'];
    for (let i = 0; i < 4; i++) {
      const fx = ccx - 70 + i * 46;
      pushCyl(objects, fx, 76, ccz + 2, 14, 8, 8, hexRgb('#f5efe0')); // bowl
      pushBlob(objects, fx, 83, ccz + 2, 10, hexRgb(foods[i])); // food mound
    }
    shadows.push({ x: ccx, z: ccz, w: 230, d: 34 });
  }
  // Mosque (Roblox hero landmark, scale 26: 12.09u wide -> 314u, 7.43u
  // tall -> 193u — the green dome + minaret + MASJID board replace the
  // Sculta mosque; the GLB carries its own 3D MASJID letters, so NO
  // canvas sign (the old overlay doubled it). Landmark supplement
  // Dec 25: masjid_roblox from Paddy.
  [cx, cz] = centre(dc('masjid'));
  instanceRoblox(objects, 'masjid_roblox', cx, cz, 0, 26);
  shadows.push({ x: cx, z: cz, w: 326, d: 272 });
  // Ronda post (Roblox hero object, scale 24: 4.6u wide -> 110u, 4.09u tall
  // -> 98u — the red-roof open post with bench replaces the Sculta post).
  // NO canvas sign: the GLB already carries 3D "POS RONDA" letters on its
  // front board, and the old overlay board doubled it. Scale 24 (was 30):
  // at 30 the roof towered over the characters and hid them from the
  // south camera; at 24 the post reads as a small shelter, not a hall.
  [cx, cz] = centre(dc('ronda'));
  instanceRoblox(objects, 'pos_ronda_roblox', cx, cz, 0, 24);
  shadows.push({ x: cx, z: cz, w: 122, d: 110 });
  // POS RONDA fascia: the GLB's 3D block letters are cut by the red roof
  // from the hero camera (Paddy audit 9/10 point 5) — cover them with a
  // flat dark-green panel (measured letters x 610..670, y 55..62,
  // z 763..765; board colour (2,55,12)) and a flat canvas sign in a
  // clean font, which always reads. Panel/sign follow centre(dc('ronda'))
  // (640, 720) — the post moved to the intersection in round 6 (gomen:
  // "ngapain ini pos ronda di sisi sungai"), so the old (224, 1005.5)
  // coords are gone.
  pushBox(objects, 640, 58.5, 765.5, 64, 10, 2, hexRgb('#02370c'));
  signs.push({ x: 640, y: 55, z: 768, halfW: 30, label: 'POS RONDA', labelEn: 'NIGHT POST', fontMax: 20 });
  // Lantern beside the post (Paddy audit 8.5/10: show Sobri and the ronda
  // activity) — a lamp that glows at night so the post reads as a lived-in
  // night watch, not an empty sign.
  instanceAsset(objects, 'lamp', cx + 70, cz + 30, 0, 1.0);
  shadows.push({ x: cx + 70, z: cz + 30, w: 18, d: 18 });
  glow.push({ x: cx + 70, y: 60, z: cz + 30 });
  // Bengkel: Roblox motor workshop (west) + coffee shop (east, Sculta).
  // The Roblox bengkel (scale 20: 8.11u wide -> 162u, 4.66u tall -> 93u)
  // replaces the Sculta workshop; its GLB carries the BENGKEL board +
  // yellow gear + stacked tyres + oil rack, so NO canvas sign for it.
  // Landmark supplement Dec 25: bengkel_roblox from Paddy.
  [cx, cz] = centre(dc('bengkel'));
  instanceRoblox(objects, 'bengkel_roblox', cx - 85, cz, 0, 20);
  shadows.push({ x: cx - 85, z: cz, w: 174, d: 145 });
  building('coffee', cx + 95, cz, 0.7, [0, -69, 70, 50], 'KOPI', 'COFFEE SHOP');
  // Pasar: four stalls in a row — Roblox lapaks (scale 16: 5.4u wide ->
  // 86u, 3.5u tall -> 56u) with a different tarp colour each (SAYUR green,
  // BUAH orange, IKAN blue, BUMBU red; see tools/roblox-variants.mjs), so
  // the produce on the counters reads as real food, not an empty tent.
  // MAP-CHANGE round 10 (gomen approved, Paddy 9.5/10 point 1): the whole
  // stall row moved SOUTH 48u (scz = cz + 48, still inside the pasar
  // district y 14-22 -> z 448..704; baskets reach z 686, still on the
  // market floor). Round 9 proved the wall occlusion is map geometry:
  // at the old cz=576 the sightline from the shot-2 camera (eye
  // (1032,224,960)) to a Row N house wall base passed exactly y=56 at
  // the stall plane — the stall top — so houses #3/#4 showed only roof
  // + a wall sliver. At scz=624 the same ray passes y~65-77 (player
  // also steps south to y=22 in shots.js), clearing the 56u stall tops
  // with margin, so all four house walls read whole. The trio moves
  // south with the stalls (shots.js) to stay in front of them.
  [cx, cz] = centre(dc('pasar'));
  const scz = cz + 48;
  STALLS.forEach((s, i) => {
    const sx = cx + (i - 1.5) * 96;
    instanceRoblox(objects, s.roblox, sx, scz, 0, 16);
    shadows.push({ x: sx, z: scz, w: 90, d: 70 });
    signs.push({ x: sx, y: 74, z: scz - 28, halfW: 40, label: s.label, labelEn: s.labelEn });
    // Produce basket at the stall's front-left corner, BIG (Paddy audit
    // 9/10 point 3: the old r=12 basket + r=4-5 blobs read as tiny dots),
    // plus a produce crate at the stall's front-centre inside the
    // opening, so each stall's goods read as real food from the camera,
    // not just a striped awning (Uchul: "sayur sebagai sayuran").
    const bx = sx - 36, bz = scz + 44;
    pushCyl(objects, bx, 9, bz, 18, 12, 10, hexRgb('#8a6d4b')); // basket
    if (s.name === 'stall_sayur') {
      pushBlob(objects, bx - 6, 18, bz, 8, hexRgb('#27ae60'));
      pushBlob(objects, bx + 6, 18, bz, 8, hexRgb('#2ecc71'));
      pushBlob(objects, bx, 23, bz, 7, hexRgb('#1e8449'));
    } else if (s.name === 'stall_buah') {
      pushBlob(objects, bx - 6, 18, bz, 8, hexRgb('#e67e22'));
      pushBlob(objects, bx + 6, 18, bz, 8, hexRgb('#e74c3c'));
      pushBlob(objects, bx, 23, bz, 7, hexRgb('#f1c40f'));
    } else if (s.name === 'stall_ikan') {
      pushBox(objects, bx, 17, bz, 24, 6, 9, hexRgb('#7fb5d4'));
      pushBox(objects, bx, 21, bz, 21, 4, 8, hexRgb('#5a8ab0'));
    } else { // stall_bumbu — spice jars
      pushCyl(objects, bx - 7, 18, bz, 5, 12, 8, hexRgb('#b03a2e'));
      pushCyl(objects, bx + 1, 18, bz, 5, 12, 8, hexRgb('#d9a441'));
      pushCyl(objects, bx + 8, 18, bz, 5, 12, 8, hexRgb('#8a5a3c'));
    }
    shadows.push({ x: bx, z: bz, w: 40, d: 40 });
    // Produce crate inside the stall opening (front-centre), so the
    // interior is not an empty dark void under the awning.
    const crateX = sx, crateZ = scz + 30;
    pushBox(objects, crateX, 6, crateZ, 30, 12, 20, hexRgb('#a67c52'));
    if (s.name === 'stall_sayur') {
      pushBlob(objects, crateX - 8, 14, crateZ, 7, hexRgb('#27ae60'));
      pushBlob(objects, crateX + 8, 14, crateZ, 7, hexRgb('#2ecc71'));
      pushBlob(objects, crateX, 18, crateZ, 6, hexRgb('#1e8449'));
    } else if (s.name === 'stall_buah') {
      pushBlob(objects, crateX - 8, 14, crateZ, 7, hexRgb('#e67e22'));
      pushBlob(objects, crateX + 8, 14, crateZ, 7, hexRgb('#e74c3c'));
      pushBlob(objects, crateX, 18, crateZ, 6, hexRgb('#f1c40f'));
    } else if (s.name === 'stall_ikan') {
      pushBox(objects, crateX, 14, crateZ, 24, 5, 14, hexRgb('#7fb5d4'));
      pushBox(objects, crateX, 18, crateZ, 20, 4, 12, hexRgb('#5a8ab0'));
    } else { // stall_bumbu — spice jars on the crate
      pushCyl(objects, crateX - 8, 16, crateZ, 4.5, 10, 8, hexRgb('#b03a2e'));
      pushCyl(objects, crateX, 16, crateZ, 4.5, 10, 8, hexRgb('#d9a441'));
      pushCyl(objects, crateX + 8, 16, crateZ, 4.5, 10, 8, hexRgb('#8a5a3c'));
    }
    shadows.push({ x: crateX, z: crateZ, w: 36, d: 26 });
  });
  // Lapangan: football field — mowed stripes, white lines, goals.
  {
    const d = dc('lapangan');
    const x0 = d.x * TILE, z0 = d.y * TILE, w = d.w * TILE, h = d.h * TILE;
    const stripe = hexRgb('#a3d165'), base = hexRgb('#6f9e4a');
    for (let i = 0; i < 5; i++) {
      pushQuad(ground, [x0 + 8 + i * ((w - 16) / 5), 0.2, z0 + 8], [x0 + 8 + (i + 0.5) * ((w - 16) / 5), 0.2, z0 + 8], [x0 + 8 + (i + 0.5) * ((w - 16) / 5), 0.2, z0 + h - 8], [x0 + 8 + i * ((w - 16) / 5), 0.2, z0 + h - 8], i % 2 ? stripe : base);
    }
    // Field lines: border + halfway line (thin quads). Pale warm white,
    // not pure white — the old #ffffff lines read as stark white artefacts
    // on empty grass (Paddy audit 8/10: "shot 2 garis putih").
    const white = hexRgb('#eef0dd');
    const line = (x1, z1, x2, z2) => pushQuad(ground, [x1, 0.25, z1], [x2, 0.25, z1], [x2, 0.25, z2], [x1, 0.25, z2], white);
    line(x0 + 20, z0 + 20, x0 + w - 20, z0 + 22);
    line(x0 + 20, z0 + h - 22, x0 + w - 20, z0 + h - 20);
    line(x0 + 20, z0 + 20, x0 + 22, z0 + h - 20);
    line(x0 + w - 22, z0 + 20, x0 + w - 20, z0 + h - 20);
    line(x0 + w / 2 - 1, z0 + 20, x0 + w / 2 + 1, z0 + h - 20);
    // Football at the centre spot (the twins' kickabout): a white ball with
    // dark patches, so the field reads as played-on, not empty.
    pushBlob(objects, x0 + w / 2, 6, z0 + h / 2, 6, hexRgb('#f5f5f5'));
    pushBlob(objects, x0 + w / 2 - 3, 8, z0 + h / 2 + 2, 2.5, hexRgb('#222222'));
    pushBlob(objects, x0 + w / 2 + 3, 7, z0 + h / 2 - 2, 2.5, hexRgb('#222222'));
    shadows.push({ x: x0 + w / 2, z: z0 + h / 2, w: 16, d: 12 });
    // Goals (white frames) at the west and east ends.
    const goal = (gx) => {
      pushBox(objects, gx, 14, z0 + h / 2, 4, 28, 56, white);
      pushBox(objects, gx, 27, z0 + h / 2, 4, 2, 56, white);
    };
    goal(x0 + 16);
    goal(x0 + w - 16);
  }
  // Jembatan: Roblox arched bridge (scale 14: 5.61u wide -> 79u, 11.22u
  // long -> 157u — stepped plank deck, orange girders, white-red rails,
  // 4 dusk lamps) replaces the procedural deck box. yOff -22 sinks the
  // deck peak (2.16u -> 30u) to y~8, the old deck-top height, so Sari's
  // groundY=8 on bridge tiles still matches; the merged river slab sits
  // below the game's river quad (no z-fighting) and the stone pillars
  // stay under water. Landmark supplement Dec 25: jembatan_roblox.
  // Deck props (Paddy audit 9/10 point 4: deck still empty) — a fishing
  // rod on the east rail, a bucket + creel on the west edge, a coiled
  // rope, all clear of Sari's walk line down the centre (x 768).
  {
    const bcx = 768, bcz = 1024;
    instanceRoblox(objects, 'jembatan_roblox', bcx, bcz, 0, 14, -22);
    shadows.push({ x: bcx, z: bcz, w: 87, d: 165 });
    // Lamp glow at dusk (4 lamp heads; local coords from the recipe,
    // scaled 14, yOff -22).
    for (const [lx, ly, lz] of [[-2.28, 4.67, 3.4], [2.28, 5.03, 0.2], [-2.28, 4.75, -3.0], [2.28, 4.25, -5.0]]) {
      glow.push({ x: bcx + lx * 14, y: ly * 14 - 22, z: bcz + lz * 14 });
    }
    // Fishing rod leaning on the east rail near the south end.
    pushCyl(objects, 792, 32, 1062, 2, 60, 6, hexRgb('#5a3d26'));
    pushBlob(objects, 792, 62, 1062, 3, hexRgb('#c0392b')); // bobber
    // Bucket + creel on the west edge near the north end.
    pushCyl(objects, 742, 12, 978, 12, 16, 10, hexRgb('#8a6d4b'));
    pushBlob(objects, 742, 21, 978, 7, hexRgb('#4e8a3e'));
    pushBox(objects, 744, 13, 992, 20, 12, 14, hexRgb('#a67c52'));
    // Coiled rope on the deck, east side near the centre.
    pushCyl(objects, 786, 10, 1010, 12, 4, 10, hexRgb('#d9c08a'));
    pushCyl(objects, 786, 13, 1010, 8, 3, 10, hexRgb('#b89a68'));
  }
  // Rowboat moored west of the bridge (fills the wide river band in the
  // bridge-dusk shot — the old frame was mostly empty blue water).
  {
    const bx = 480, bz = 1010;
    pushBox(objects, bx, 5, bz, 70, 10, 24, hexRgb('#7d5a3c')); // hull
    pushBox(objects, bx, 11, bz, 66, 3, 20, hexRgb('#8a6d4b')); // rim
    pushBox(objects, bx - 18, 10, bz, 8, 4, 18, hexRgb('#6b4a2f')); // seat
    pushBox(objects, bx + 18, 10, bz, 8, 4, 18, hexRgb('#6b4a2f')); // seat
    pushCyl(objects, bx + 8, 22, bz, 2, 24, 6, hexRgb('#5a3d26')); // mast
    pushTri(objects, [bx + 8, 34, bz], [bx + 26, 28, bz], [bx + 8, 24, bz], hexRgb('#e74c3c')); // pennant
    shadows.push({ x: bx, z: bz, w: 76, d: 30 });
  }
  // Houses (skip any inside a district rect — the district building owns it).
  for (const h of map.houses) {
    if (inDistrict(h.x, h.y) || inDistrict(h.x + 1, h.y + 1)) continue;
    const name = HOUSE_VARIANT[h.color] || 'rumah_a';
    const hx = (h.x + h.w / 2) * TILE, hz = (h.y + h.h / 2) * TILE;
    // Roblox house, scale 15 (6.02u wide -> 120u, 5.3u tall -> 80u; the
    // locked scale: character 1.7u, house 6-8u wide, roof up to 4.5u).
    // Four wall tints (rumah_a/b/c/d) so the rows are not clones. The rows
    // are spaced 5 tiles apart in world.js. Scale 15 (was 20, round 8):
    // at 20 the 160-wide houses touch at 5-tile spacing and the SE camera
    // sees their side faces, so adjacent red roofs merge into one long
    // band (Paddy 9/10 round 7 point 2). At 15 the world gap is 40u and
    // the frame-probe roof gaps are +21/+160/+15px, so the row reads as
    // SEPARATE houses. The shadow shrinks with the house (129/125, was
    // 172/166) so the ground shadows do not merge into one dark band.
    instanceRoblox(objects, name, hx, hz, h.rot || 0, 15);
    shadows.push({ x: hx, z: hz, w: 129, d: 125 });
  }
  // Warung kelontong (Roblox landmark, scale 16: 8.03u wide -> 129u,
  // 4.62u tall -> 74u — the sachet wall + WARUNG board + gallons replace
  // the plain house that stood here). South end of the east house row,
  // just north of the y=24 road, facing south toward the road/camera so
  // the sachet display and WARUNG board read. Landmark supplement
  // Dec 25: warung_kelontong_roblox from Paddy.
  // MAP-CHANGE round 10 (gomen approved, Paddy 9.5/10 point 1): moved
  // west (928,692) -> (832,692) and shrunk scale 20 -> 16. At scale 20
  // it was a ~430px-wide dark-blue mass dominating shot 2's left half
  // and cramping the house row; at 16 + 96u west it reads ~290px at the
  // lower-left, clear of the houses (the sightline to the Row N wall
  // bases passes y~90 at its plane, above its 74u top, so it hides no
  // house wall). Still fronts the y=24 road; the kelontong-front noTree
  // zone (x 25-31, y 22-25) still covers its front.
  instanceRoblox(objects, 'warung_kelontong_roblox', 848, 692, 0, 16);
  shadows.push({ x: 848, z: 692, w: 138, d: 115 });
  // WARUNG fascia: the GLB's 3D block letters render MIRRORED from the
  // hero camera (Paddy audit 9.5/10 point 3 — the sign reads as a
  // reversed "WARUNG" in shot 3) — cover them with a flat dark-blue
  // panel (measured letters local x -2.11..2.10, y 3.54..4.26,
  // z 1.82..1.89 -> at scale 16, centre (848,692): game x 814..882,
  // y 57..68, z 721..722) and a flat canvas sign in a clean font, which
  // always reads (same fix as the WARTEG and POS RONDA fascias in
  // round 4). Panel/sign moved with the warung in round 10 (nudged
  // +16u east to (848,692) so its west edge clears shot 2's frame).
  pushBox(objects, 848, 62, 722, 76, 14, 2, hexRgb('#00245b'));
  signs.push({ x: 848, y: 62, z: 724, halfW: 34, label: 'WARUNG', labelEn: 'GROCERY SHOP', fontMax: 18 });
  // Trees (skip inside districts).
  map.trees.forEach((tr, i) => {
    if (inDistrict(tr.x, tr.y)) return;
    const tx = tr.x * TILE + 16, tz = tr.y * TILE + 16;
    const rot = ((i * 137.5) % 360) * (Math.PI / 180);
    instanceAsset(objects, tr.big ? 'tree_big' : 'tree_small', tx, tz, rot, tr.big ? 1.15 : 1.0);
    shadows.push({ x: tx, z: tz, w: tr.big ? 70 : 50, d: tr.big ? 70 : 50 });
  });
  // Decor.
  for (const d of map.decor || []) {
    if (inDistrict(d.x, d.y)) continue;
    const dx = d.x * TILE, dz = d.y * TILE;
    const cx2 = dx + 32, cz2 = dz + 32;
    if (d.kind === 'bench') {
      instanceAsset(objects, 'bench', cx2, cz2, 0, 1.0);
      shadows.push({ x: cx2, z: cz2, w: 60, d: 26 });
    } else if (d.kind === 'lamp') {
      instanceAsset(objects, 'lamp', cx2, cz2, 0, 1.0);
      shadows.push({ x: cx2, z: cz2, w: 18, d: 18 });
      glow.push({ x: cx2, y: 60, z: cz2 });
    } else if (d.kind === 'flowers') {
      pushBox(objects, cx2, 4, cz2, 56, 8, 44, hexRgb('#7a5230'));
      const cols = ['#e84393', '#f1c40f', '#ffffff', '#e67e22', '#9b59b6'];
      for (let i = 0; i < 10; i++) {
        const fx = dx + 12 + (i % 5) * 10, fz = dz + 14 + Math.floor(i / 5) * 18;
        pushBlob(objects, fx, 12, fz, 4, hexRgb(cols[(i + d.x + d.y) % 5]));
      }
    } else if (d.kind === 'garden') {
      pushBox(objects, cx2, 4, cz2, 88, 8, 44, hexRgb('#6b4a2f'));
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 7; c++) {
          pushBlob(objects, dx + 14 + c * 11, 12, dz + 18 + r * 13, 4.5, hexRgb(r % 2 ? '#4e8a3e' : '#6fbf4a'));
        }
      }
    } else if (d.kind === 'pond') {
      pushCyl(objects, cx2, 2, cz2, 28, 4, 12, hexRgb(PAL.water));
      pushCyl(objects, cx2, 3, cz2, 20, 2, 12, hexRgb(PAL.waterLight));
    } else if (d.kind === 'hay') {
      pushCone(objects, cx2, 24, cz2, 24, 40, 8, hexRgb('#d9a441'));
    } else if (d.kind === 'coop') {
      pushBox(objects, cx2, 15, cz2, 48, 30, 40, hexRgb('#8a6d4b'));
      pushPrismRoof(objects, cx2, 30, cz2, 56, 18, 48, hexRgb('#b03a2e'));
      pushBlob(objects, dx + 16, 6, dz + 54, 5, hexRgb('#ffffff'));
      pushBlob(objects, dx + 48, 6, dz + 56, 5, hexRgb('#ffffff'));
      shadows.push({ x: cx2, z: cz2, w: 60, d: 52 });
    }
  }
  // Pennant banners across the warteg and the pasar (small triangles on a line).
  const bannerCols = ['#e74c3c', '#f1c40f', '#2ecc71', '#2980b9', '#e84393'];
  for (const d of [dc('warteg'), dc('pasar')]) {
    const y = 92; // strung high, above the roof line
    for (let i = 0; i < d.w * 2; i++) {
      const x = d.x * TILE + 8 + i * 16;
      const z = d.y * TILE + 6;
      const c = hexRgb(bannerCols[i % bannerCols.length]);
      pushTri(objects, [x, y, z], [x + 12, y, z], [x + 6, y - 10, z], c);
    }
  }
  // South-bank foreground dressing (the empty-grass fix for the lower half
  // of the bridge-dusk and ronda-night shots): the camera sits south of the
  // player, so the strip south of the river (z 1095-1520) is the foreground.
  // Fill it with a riverside dirt path, grass patches, flowers and a few low
  // bushes/stones. Everything is low (<= 12 units) so it never occludes the
  // player, and the scatter is deterministic (no map change, no logic change).
  // The band runs to z 1520 (past the map edge at 1152) because the bottom
  // corners of the frame show ground that far south; the lower half of the
  // band (z 1250-1520) is the densest, since that is the very bottom of the
  // bridge-dusk frame.
  function fgHash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  // Riverside dirt path along the south bank (z 1100-1130), full map width.
  pushQuad(ground, [0, 0.06, 1100], [W, 0.06, 1100], [W, 0.06, 1130], [0, 0.06, 1130], hexRgb('#b89a68'));
  for (let i = 0; i < 24; i++) {
    const dx = 40 + i * 62;
    pushQuad(ground, [dx, 0.08, 1113], [dx + 26, 0.08, 1113], [dx + 26, 0.08, 1117], [dx, 0.08, 1117], hexRgb(PAL.roadDash));
  }
  // A second, fainter dirt track in the lower band (z 1330-1352) so the
  // bottom of the frame has a horizontal read, not just scattered dots.
  pushQuad(ground, [0, 0.06, 1330], [W, 0.06, 1330], [W, 0.06, 1352], [0, 0.06, 1352], hexRgb('#a8896a'));
  for (let i = 0; i < 20; i++) {
    const dx = 60 + i * 74;
    pushQuad(ground, [dx, 0.08, 1339], [dx + 24, 0.08, 1339], [dx + 24, 0.08, 1343], [dx, 0.08, 1343], hexRgb('#c9b489'));
  }
  // Grass patches + flower dots scattered across the foreground band.
  // 120 patches: 72 in the upper band (z 1098-1340) as before, plus 48 in
  // the lower band (z 1340-1520) where the frame bottom was sparsest.
  const patchCols = [hexRgb(PAL.grassDark), hexRgb(PAL.grassLight), hexRgb('#6f9e4a')];
  const flowerCols = ['#e84393', '#f1c40f', '#ffffff', '#e67e22', '#9b59b6'].map(hexRgb);
  for (let i = 0; i < 120; i++) {
    const lower = i >= 72;
    const px = 30 + fgHash(i * 3 + 1) * (W - 60);
    const pz = lower ? 1340 + fgHash(i * 3 + 2) * 180 : 1098 + fgHash(i * 3 + 2) * 240;
    const s = 12 + fgHash(i * 3 + 3) * 20;
    const c = patchCols[i % 3];
    pushQuad(ground, [px - s, 0.07, pz - s * 0.6], [px + s, 0.07, pz - s * 0.6], [px + s, 0.07, pz + s * 0.6], [px - s, 0.07, pz + s * 0.6], c);
    if (i % 2 === 0) {
      const fc = flowerCols[(i * 7) % 5];
      pushQuad(ground, [px - 3, 0.09, pz - 3], [px + 3, 0.09, pz - 3], [px + 3, 0.09, pz + 3], [px - 3, 0.09, pz + 3], fc);
    }
  }
  // Low bushes + stones at the far left/right edges (never centre-frame),
  // plus a few more in the lower band so the bottom corners are not bare.
  for (let i = 0; i < 8; i++) {
    const left = i % 2 === 0;
    const bx = left ? 60 + fgHash(i * 5 + 11) * 160 : W - 60 - fgHash(i * 5 + 11) * 160;
    const bz = 1120 + fgHash(i * 5 + 13) * 180;
    pushBlob(objects, bx, 8, bz, 9, hexRgb(i % 2 ? PAL.leafDark : PAL.leaf));
    shadows.push({ x: bx, z: bz, w: 22, d: 16 });
  }
  for (let i = 0; i < 6; i++) {
    const sx = 120 + fgHash(i * 7 + 21) * (W - 240);
    const sz = 1140 + fgHash(i * 7 + 23) * 160;
    pushBox(objects, sx, 3, sz, 12, 6, 9, hexRgb('#8a8f96'));
  }
  // Lower-band dressing: bushes and stones scattered across z 1360-1500,
  // kept to the sides and bottom so the centre stays clear for the player.
  for (let i = 0; i < 10; i++) {
    const bx = 80 + fgHash(i * 11 + 31) * (W - 160);
    const bz = 1360 + fgHash(i * 11 + 33) * 140;
    if (i % 2 === 0) {
      pushBlob(objects, bx, 8, bz, 9, hexRgb(i % 4 === 0 ? PAL.leafDark : PAL.leaf));
      shadows.push({ x: bx, z: bz, w: 22, d: 16 });
    } else {
      pushBox(objects, bx, 3, bz, 12, 6, 9, hexRgb('#8a8f96'));
    }
  }
  finalizeTris(ground);
  finalizeTris(objects);
  return { ground, objects, shadows, signs, glow };
}
// Asset footprints (width x depth, local units) for contact shadows —
// only for the Sculta buildings still placed via building() (coffee)
// and the Sculta decor. The Roblox hero objects (warteg, lapaks, pos
// ronda, houses, masjid, jembatan, warung, bengkel) and the counter use
// manual shadows next to their instanceRoblox call.
const FOOTPRINT = {
  coffee: [190, 150],
  tree_big: [60, 60], tree_small: [44, 44], lamp: [14, 14], bench: [56, 20],
};

export { buildStatic, mixHex, STALLS };

// ---------- static-triangle precomputation (performance) ----------
// Append the flat-shading normal (nx,ny,nz) and sun shade (0..1) to each
// tri so the per-frame emit() does not recompute cross products, plus the
// XZ bounding box for the per-frame inView() cull. A tri becomes 24 numbers:
// [x0,y0,z0,x1,y1,z1,x2,y2,z2,r,g,b,solid,nx,ny,nz,shade,gx,gy,gz,minX,maxX,minZ,maxZ]
// where (nx,ny,nz) is the shading normal (ground-like faces flipped to point
// up) and (gx,gy,gz) is the raw geometric normal used for backface culling.
// Flat ground-like faces are flipped to point up (see render.js).
function finalizeTris(tris) {
  for (const t of tris) {
    const ax = t[3] - t[0], ay = t[4] - t[1], az = t[5] - t[2];
    const bx = t[6] - t[0], by = t[7] - t[1], bz = t[8] - t[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const gx = nx, gy = ny, gz = nz;
    if (ny < -0.9) ny = -ny;
    const shade = 0.5 + 0.5 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
    t.push(nx, ny, nz, shade, gx, gy, gz);
    // Precompute the XZ bounding box so the per-frame inView() cull is a
    // cheap 4-number compare instead of a 3-vertex min/max loop over every
    // static triangle. Indices 20-23: [minX, maxX, minZ, maxZ].
    t.push(Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8]));
  }
  return tris;
}
export { finalizeTris };
