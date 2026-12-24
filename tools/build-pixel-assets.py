#!/usr/bin/env python3
"""Build pixel assets for Kampung Warteg from the Kantor AI Aset packs.

Sources (downloaded from Reintt drive-e KantorAI/Aset/Pixel/):
  - Farm RPG FREE 16x16 (Maeve)          -> characters, houses, trees, crops, tiles
  - Legacy Collection / TinyRPG (Ansimuz, CC0) -> characters, town house
  - Pixel Art Top Down - Basic (Cainos)   -> grass/stone tiles, props (chest, barrel, pot, signpost, door, rocks)
Tiny Swords is EXCLUDED (medieval theme, 64px grid, no-redistribution license).

Outputs: assets/pixel/ (in this repo)
  - chars/<id>.png        NPC/player sprite sheets (32x32 frames)
  - tiles.png             ground tile atlas (16px tiles)
  - house_*.png           house sprites
  - tree_*.png            tree/bush sprites
  - props/<name>.png      prop sprites
  - crops.png             market-goods crop atlas
  - buildings/*.png       composited district buildings (warteg, mosque, stalls, ronda, bengkel, bridge)
  - motorbike.png         pixel motorbike
  - manifest.json         per-file source + license
Kampung-specific buildings (warteg/mosque/stalls/ronda/bengkel/bridge/motorbike/fish)
do not exist in any pack, so they are drawn NEW in the same 16px style + pack
palette (documented in ASSETS.md as new art in pack style, not pack sprites).
"""
import json, os, sys
from PIL import Image, ImageDraw
import numpy as np

SRC = os.path.expanduser('~/workspace/goals/entri-bounty-game-gratis-make-fun/openworld-kampung-warteg/work/asset-sources')
# NB: main.ts copies ONLY game/ (+ screenshots/) into the submission, so the
# assets must live under game/ to be included in the dossier.
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'assets', 'pixel')
os.makedirs(OUT, exist_ok=True)
for d in ('chars', 'props', 'buildings'):
    os.makedirs(os.path.join(OUT, d), exist_ok=True)

def hx(s):
    s = s.lstrip('#')
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
def H(rgb):
    return '#%02x%02x%02x' % tuple(int(v) for v in rgb[:3])

# ---- palette (Kampung-31, from PIXEL-REBUILD-PLAN §3) ----
K   = hx('#2b1d14')   # keyline (never pure black)
W1  = hx('#fff8e7'); W2 = hx('#f5e6c8')
S1  = hx('#f2c89b'); S2 = hx('#e0a878'); S3 = hx('#b57e52')
G1  = hx('#8fbf60'); G2 = hx('#6f9e4a'); G3 = hx('#4e7a34')
E2  = hx('#c2a06b'); E3 = hx('#9a7a4e')
F1  = hx('#cbb28a')
A2  = hx('#4f8fb5'); A3 = hx('#356b8c')
D2  = hx('#8a6d4b'); D3 = hx('#6b4a2f')
R2  = hx('#b03a2e'); R3 = hx('#7e2a20')
M1  = hx('#2e8b57'); M2 = hx('#d4af37')
B1  = hx('#2c3e70'); N1 = hx('#5d6d7e')
C1  = hx('#e84393'); C2 = hx('#c0392b'); C3 = hx('#2e6b34'); C5 = hx('#d35400')
C6  = hx('#f1c40f'); C7 = hx('#f39c12'); C8 = hx('#7d5a3c'); C9 = hx('#6c3483')
C10 = hx('#16a085')

def load(p):
    return Image.open(p).convert('RGBA')

def crop(im, box):
    return im.crop(box)

def save(im, rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p)
    print('wrote', rel, im.size)
    return rel

# =====================================================================
# 1. CHARACTERS — palette remap of Farm farmer + Legacy Guy/PirateGirl/Blond_kid
#    Semantic source colors per base; a pixel is remapped to the target of
#    its NEAREST semantic source (tolerance 30) so shading stays coherent.
# =====================================================================
def remap_sheet(img, roles):
    """roles: dict role -> (list_of_source_hex, target_hex)."""
    a = np.array(img).astype(np.int16)
    h, w, _ = a.shape
    rgb = a[:, :, :3]
    alpha = a[:, :, 3]
    # build source list
    srcs, tgts = [], []
    for role, (src_list, tgt) in roles.items():
        for s in src_list:
            srcs.append(np.array(hx(s), dtype=np.int16))
            tgts.append(np.array(hx(tgt), dtype=np.int16))
    srcs = np.array(srcs)          # (n,3)
    tgts = np.array(tgts)          # (n,3)
    out = rgb.copy()
    # only remap opaque pixels
    mask = alpha > 10
    if mask.any():
        px = rgb[mask].astype(np.int16)            # (m,3)
        # distance to each source
        d = ((px[:, None, :] - srcs[None, :, :]) ** 2).sum(axis=2)  # (m,n)
        idx = d.argmin(axis=1)
        mind = d[np.arange(len(px)), idx]
        ok = mind <= 30 * 30
        px2 = px.copy()
        px2[ok] = tgts[idx[ok]]
        out[mask] = px2
    res = np.dstack([out, alpha]).astype(np.uint8)
    return Image.fromarray(res, 'RGBA')

FARM_WALK = load(f'{SRC}/farm/Walk.png')    # 192x96, 6 cols x 3 rows, 32px frames
FARM_IDLE = load(f'{SRC}/farm/Idle.png')    # 128x96, 4 cols x 3 rows
LEG_GUY   = load(f'{SRC}/legacy/chars/Guy.png')
LEG_GIRL  = load(f'{SRC}/legacy/chars/PirateGirl.png')
LEG_KID   = load(f'{SRC}/legacy/chars/Blond_kid.png')

# semantic sources (measured palettes)
FARM_DARK  = ['#1c0a18', '#0e0e0e', '#1d1d1d', '#2f2f2f', '#4e4e4e', '#7b7b7b', '#000000', '#1f1f38']
FARM_SHIRT = ['#1a3473', '#2eafc7', '#8a9db8']
GUY_HAIR   = ['#7f0622', '#b55528', '#b55747']
GUY_SHIRT  = ['#fafdff', '#a6c2ff']
GUY_PANTS  = ['#064e2c', '#0a854a']
GIRL_PANTS = ['#d62411']
KID_HAIR   = ['#ff8426', '#ffd100', '#7f0622']
KID_JACKET = ['#d62411', '#b55747']
KID_PANTS  = ['#234975', '#3978c1']
SKIN_KEEP  = []   # skin is never remapped

def farm_roles(shirt, shirt_light):
    return {'shirt': (FARM_SHIRT[:2], shirt), 'shirt_lt': ([FARM_SHIRT[2]], shirt_light)}
def guy_roles(hair, hair_lt, shirt, shirt_lt, pants, pants_lt):
    return {'hair': (GUY_HAIR[:1], hair), 'hair_lt': (GUY_HAIR[1:], hair_lt),
            'shirt': ([GUY_SHIRT[0]], shirt), 'shirt_lt': ([GUY_SHIRT[1]], shirt_lt),
            'pants': ([GUY_PANTS[0]], pants), 'pants_lt': ([GUY_PANTS[1]], pants_lt)}
def girl_roles(hair, hair_lt, shirt, shirt_lt, pants):
    return {'hair': (GUY_HAIR[:1], hair), 'hair_lt': (GUY_HAIR[1:], hair_lt),
            'shirt': ([GUY_SHIRT[0]], shirt), 'shirt_lt': ([GUY_SHIRT[1]], shirt_lt),
            'pants': (GIRL_PANTS, pants)}
def kid_roles(hair, hair_lt, jacket, jacket_lt, pants, pants_lt):
    return {'hair': ([KID_HAIR[0]], hair), 'hair_lt': (KID_HAIR[1:], hair_lt),
            'jacket': ([KID_JACKET[0]], jacket), 'jacket_lt': ([KID_JACKET[1]], jacket_lt),
            'pants': ([KID_PANTS[0]], pants), 'pants_lt': ([KID_PANTS[1]], pants_lt)}

VARIANTS = [
    # id, base image, roles
    ('sari',   FARM_WALK, farm_roles('#e84393', '#f47bb0')),                       # player: pink shirt
    ('tini',   LEG_GIRL,  girl_roles('#7e2a20', '#c0392b', '#c0392b', '#e05a4a', '#7e2a20')),  # kerudung maroon, red dress
    ('sobri',  LEG_GUY,   guy_roles('#1a1a1a', '#2b2b2b', '#2e6b34', '#4e8a3e', '#064e2c', '#0a854a')),  # peci black, green
    ('dimas',  LEG_GUY,   guy_roles('#2c3e70', '#3d4f85', '#2c3e70', '#4a5a8a', '#1a1a2e', '#23233d')),  # navy cap+shirt
    ('wulan',  LEG_GIRL,  girl_roles('#16a085', '#1abc9c', '#d35400', '#e67e22', '#7e2a20')),  # hijab teal, orange
    ('raka',   LEG_KID,   kid_roles('#ff8426', '#ffd100', '#f1c40f', '#f7dc6f', '#234975', '#3978c1')),  # yellow jacket
    ('riki',   LEG_KID,   kid_roles('#ff8426', '#ffd100', '#f39c12', '#f5b041', '#234975', '#3978c1')),  # amber jacket
    ('karso',  LEG_GUY,   guy_roles('#d4af37', '#e8c96a', '#7d5a3c', '#9c7a54', '#5d4030', '#6e4f3d')),  # straw hat, brown
    ('bram',   LEG_GUY,   guy_roles('#3a2a1a', '#5d4030', '#6c3483', '#8e44ad', '#2c1a3a', '#3d2350')),  # purple
    ('sari2',  LEG_GIRL,  girl_roles('#1a1a1a', '#2b2b2b', '#16a085', '#1abc9c', '#0f5a4a')),  # teal, black hair
    ('cust1',  LEG_GUY,   guy_roles('#1a1a1a', '#2b2b2b', '#e74c3c', '#ec7063', '#2c3e50', '#34495e')),
    ('cust2',  LEG_GIRL,  girl_roles('#5d4030', '#7d5a3c', '#2980b9', '#5dade2', '#1a5276')),
    ('cust3',  LEG_KID,   kid_roles('#7f0622', '#b55528', '#27ae60', '#58d68d', '#1a1a1a', '#2b2b2b')),
    ('cust4',  LEG_GUY,   guy_roles('#7f0622', '#b55528', '#f1c40f', '#f7dc6f', '#7d6608', '#9a7d0a')),
    ('cust5',  LEG_GIRL,  girl_roles('#1a1a1a', '#2b2b2b', '#9b59b6', '#af7ac5', '#4a235a')),
]
for cid, base, roles in VARIANTS:
    out = remap_sheet(base, roles)
    save(out, f'chars/{cid}.png')

print('--- characters done ---')

# =====================================================================
# 2. TILES — Cainos grass/paver + stone floor + drawn plank/dirt
# =====================================================================
CAINOS_GRASS = load(f'{SRC}/cainos/TX_Tileset_Grass.png')   # 256x256, 16px grid
CAINOS_STONE = load(f'{SRC}/cainos/TX_Tileset_Stone.png')   # 256x256
def tile(im, c, r, s=16):
    return im.crop((c*s, r*s, (c+1)*s, (r+1)*s))
grass      = tile(CAINOS_GRASS, 0, 0)     # plain olive grass
grass_spk  = tile(CAINOS_GRASS, 12, 0)    # speckled grass
grass_flw  = tile(CAINOS_GRASS, 13, 1)    # flower grass
paver      = tile(CAINOS_GRASS, 0, 8)     # gray stone paver (road)
floor      = tile(CAINOS_STONE, 0, 0)     # warm gray stone slab (district floor)
# drawn plank (bridge) + dirt (packed earth) in the same 16px style
plank = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
d = ImageDraw.Draw(plank)
d.rectangle([0, 0, 15, 15], fill=hx('#a97e50') + (255,))
for y in (4, 9, 13):
    d.line([(0, y), (15, y)], fill=hx('#7d5a3c') + (255,))
for x in (3, 11):
    d.line([(x, 0), (x, 15)], fill=hx('#8a6d4b') + (255,))
dirt = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
d = ImageDraw.Draw(dirt)
d.rectangle([0, 0, 15, 15], fill=hx('#c2a06b') + (255,))
import random as _r
_r.seed(7)
for _ in range(14):
    x, y = _r.randrange(16), _r.randrange(16)
    d.point((x, y), fill=hx('#9a7a4e') + (255,))
tiles = [grass, grass_spk, grass_flw, paver, floor, plank, dirt]
atlas = Image.new('RGBA', (16 * len(tiles), 16), (0, 0, 0, 0))
for i, t in enumerate(tiles):
    atlas.paste(t, (i * 16, 0))
save(atlas, 'tiles.png')
TILE_INDEX = {'grass': 0, 'grass_spk': 1, 'grass_flw': 2, 'paver': 3, 'floor': 4, 'plank': 5, 'dirt': 6}

# =====================================================================
# 3. HOUSES — Farm full houses (districts) + PIL small houses (scattered)
# =====================================================================
FARM_HOUSE = load(f'{SRC}/farm/House.png')   # 224x112
save(crop(FARM_HOUSE, (4, 3, 76, 89)), 'house_farm1.png')    # 72x86
save(crop(FARM_HOUSE, (148, 3, 220, 98)), 'house_farm2.png') # 72x95
# Legacy town house: largest component in the top half of the town tileset
LEG_TOWN = load(f'{SRC}/legacy/town-tileset.png')
from scipy import ndimage
_a = np.array(LEG_TOWN)
_mask = _a[:, :, 3] > 10
_lab, _n = ndimage.label(_mask)
_best = None
for _i in range(1, _n + 1):
    _ys, _xs = np.where(_lab == _i)
    if len(_xs) < 200:
        continue
    _box = (_xs.min(), _ys.min(), _xs.max() + 1, _ys.max() + 1)
    _w, _h = _box[2] - _box[0], _box[3] - _box[1]
    if 40 < _w < 160 and 40 < _h < 160 and _ys.min() < 120:
        if _best is None or (_w * _h) > (_best[0] * _best[1]):
            _best = (_w, _h, _box)
print('legacy town house candidate:', _best)
if _best:
    save(crop(LEG_TOWN, _best[2]), 'house_town.png')
# Small scattered houses (32x32), PIL-drawn in Farm style, 4 roof colours
def small_house(roof, roof_lt):
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # pitched roof
    d.polygon([(1, 14), (16, 1), (31, 14)], fill=roof + (255,), outline=K + (255,))
    d.line([(8, 8), (24, 8)], fill=roof_lt + (255,))
    # walls
    d.rectangle([4, 14, 27, 29], fill=W2 + (255,), outline=K + (255,))
    # door + windows
    d.rectangle([14, 20, 19, 29], fill=D3 + (255,), outline=K + (255,))
    d.rectangle([7, 18, 11, 22], fill=A3 + (255,), outline=K + (255,))
    d.rectangle([21, 18, 25, 22], fill=A3 + (255,), outline=K + (255,))
    return im
for i, (roof, lt) in enumerate([
        (hx('#c96f4a'), hx('#e08a68')), (hx('#7d9b6a'), hx('#9dbb8a')),
        (hx('#b5533c'), hx('#d06a4e')), (hx('#8a6d4b'), hx('#a8896a'))]):
    save(small_house(roof, lt), f'house_small{i}.png')

# =====================================================================
# 4. TREES / BUSHES — Farm maple + Cainos bush
# =====================================================================
FARM_TREE = load(f'{SRC}/farm/Maple_Tree.png')  # 160x48
save(crop(FARM_TREE, (96, 1, 128, 47)), 'tree_big.png')     # 32x46
save(crop(FARM_TREE, (71, 14, 91, 47)), 'tree_med.png')     # 20x33
save(crop(FARM_TREE, (137, 35, 151, 47)), 'tree_bush.png')  # 14x12
save(crop(FARM_TREE, (43, 34, 52, 46)), 'tree_sprout.png')  # 9x12
CAINOS_PLANT = load(f'{SRC}/cainos/TX_Plant.png')
save(crop(CAINOS_PLANT, (98, 195, 125, 220)), 'tree_cainos_bush.png')  # 27x25
save(crop(CAINOS_PLANT, (38, 198, 60, 217)), 'tree_cainos_small.png')  # 22x19

# =====================================================================
# 5. PROPS — Cainos (chest, barrel, pots, signposts, doors, rocks)
# =====================================================================
CAINOS_PROPS = load(f'{SRC}/cainos/TX_Props.png')  # 512x512
PROPS = {
    'chest':       (96, 30, 128, 61),
    'chest_open':  (163, 86, 189, 125),
    'barrel':      (162, 153, 190, 189),
    'pot':         (289, 251, 319, 280),
    'vase':        (227, 303, 253, 343),
    'sign_east':   (99, 160, 126, 192),
    'sign_west':   (96, 224, 123, 256),
    'door_arch':   (96, 76, 128, 125),
    'door_x':      (160, 18, 192, 64),
    'rock_big':    (3, 430, 60, 472),
    'rock1':       (10, 492, 21, 502),
    'rock2':       (40, 490, 56, 504),
    'rock3':       (68, 487, 92, 506),
    'rock4':       (100, 487, 124, 506),
    'rock5':       (231, 489, 249, 505),
    'rock6':       (263, 488, 282, 504),
}
for name, box in PROPS.items():
    save(crop(CAINOS_PROPS, box), f'props/{name}.png')

# =====================================================================
# 6. CROPS — Farm Spring Crops, 16px grid (14 cols x 8 rows); contact sheet
# =====================================================================
CROPS = load(f'{SRC}/farm/Spring_Crops.png')  # 224x128
os.makedirs(os.path.join(OUT, 'crops'), exist_ok=True)
cells = []
for r in range(8):
    for c in range(14):
        cell = tile(CROPS, c, r)
        a = np.array(cell)
        if (a[:, :, 3] > 10).sum() < 8:
            continue
        cells.append((c, r, cell))
        cell.save(os.path.join(OUT, 'crops', f'c{c}_r{r}.png'))
# labeled contact sheet (4x) for picking
sheet = Image.new('RGBA', (14 * 16 * 2, 8 * 16 * 2), (255, 255, 255, 255))
for c, r, cell in cells:
    sheet.paste(cell.resize((32, 32), Image.NEAREST), (c * 32, r * 32))
sheet.save('/tmp/crops-contact.png')
print('crops cells:', len(cells), 'contact sheet -> /tmp/crops-contact.png')
print('--- tiles/houses/trees/props/crops done ---')

# =====================================================================
# 7. BUILDINGS — composited from pack sprites + new same-style pixel art
#    (warteg/mosque/stalls/ronda/bengkel/bridge/motorbike/fish do not exist
#    in any pack; they are drawn NEW in the 16px style + pack palette)
# =====================================================================
def new(w, h):
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))
def R(d, box, fill, out=K):
    d.rectangle(box, fill=fill + (255,), outline=out + (255,))
def awning(d, x, y, w, h, c1, c2):
    """Striped awning: alternating colour/white vertical stripes."""
    stripe = 8
    for i in range(0, w, stripe):
        c = c1 if (i // stripe) % 2 == 0 else W1
        d.rectangle([x + i, y, x + min(i + stripe - 1, w - 1), y + h - 1], fill=c + (255,))
    d.rectangle([x, y, x + w - 1, y + h - 1], outline=K + (255,))
    # scalloped bottom edge
    for i in range(0, w, stripe):
        d.ellipse([x + i, y + h - 2, x + i + stripe - 1, y + h + 2], fill=(c1 if (i // stripe) % 2 == 0 else W1) + (255,))
def arch(d, x, y, w, h, fill, out=K):
    """Arched window/door: rect + half-ellipse top."""
    d.rectangle([x, y + w // 2, x + w - 1, y + h - 1], fill=fill + (255,), outline=out + (255,))
    d.ellipse([x, y, x + w - 1, y + w - 1], fill=fill + (255,))
    d.arc([x, y, x + w - 1, y + w - 1], 180, 360, fill=out + (255,))
    d.line([(x, y + w // 2), (x, y + h - 1)], fill=out + (255,))
    d.line([(x + w - 1, y + w // 2), (x + w - 1, y + h - 1)], fill=out + (255,))
def bowl(d, x, y, food):
    """Small food bowl: white bowl + coloured food top."""
    d.ellipse([x, y, x + 11, y + 7], fill=W1 + (255,), outline=K + (255,))
    d.ellipse([x + 1, y, x + 10, y + 4], fill=food + (255,))
def cup(d, x, y):
    """Small coffee cup."""
    d.rectangle([x, y, x + 7, y + 7], fill=W1 + (255,), outline=K + (255,))
    d.rectangle([x + 8, y + 2, x + 10, y + 5], outline=K + (255,))
    d.rectangle([x + 1, y + 1, x + 6, y + 2], fill=hx('#6b4a2f') + (255,))
def fish(d, x, y, c=hx('#7fa8c9')):
    """Simple pixel fish, side view."""
    d.ellipse([x, y + 2, x + 11, y + 8], fill=c + (255,), outline=K + (255,))
    d.polygon([(x + 11, y + 5), (x + 16, y + 1), (x + 16, y + 9)], fill=c + (255,), outline=K + (255,))
    d.point((x + 3, y + 4), fill=K + (255,))

CHEST = load(f'{OUT}/props/chest.png')
BARREL = load(f'{OUT}/props/barrel.png')
POT = load(f'{OUT}/props/pot.png')
CROP = lambda c, r: load(f'{OUT}/crops/c{c}_r{r}.png')
HOUSE1 = load(f'{OUT}/house_farm1.png')
HOUSE2 = load(f'{OUT}/house_farm2.png')

# ---- WARTEG (120x104): Farm house + striped awning + food counter ----
im = new(120, 104); d = ImageDraw.Draw(im)
im.paste(HOUSE1, (24, 0), HOUSE1)
awning(d, 12, 62, 96, 10, hx('#b03a2e'), W1)          # red/white awning
d.rectangle([16, 86, 103, 100], fill=hx('#8a6d4b') + (255,), outline=K + (255,))  # counter
d.line([(16, 90), (103, 90)], fill=hx('#6b4a2f') + (255,))
bowl(d, 24, 78, hx('#f1c40f'))   # rice
bowl(d, 40, 78, hx('#7d5a3c'))   # rendang
bowl(d, 56, 78, hx('#2e8b57'))   # vegetables
bowl(d, 72, 78, hx('#e67e22'))   # curry
im.paste(POT, (88, 66), POT)
save(im, 'buildings/warteg.png')

# ---- MOSQUE (160x110): white hall + green dome + minaret ----
im = new(160, 110); d = ImageDraw.Draw(im)
# minaret (right)
d.rectangle([132, 14, 145, 104], fill=W1 + (255,), outline=K + (255,))
d.rectangle([130, 48, 147, 56], fill=hx('#2e8b57') + (255,), outline=K + (255,))  # balcony
d.polygon([(132, 14), (138, 2), (145, 14)], fill=M1 + (255,), outline=K + (255,))  # cone top
d.ellipse([136, 0, 140, 4], fill=M2 + (255,), outline=K + (255,))                  # finial
d.rectangle([136, 30, 141, 36], fill=A3 + (255,), outline=K + (255,))              # minaret window
# hall
d.rectangle([14, 52, 124, 104], fill=W1 + (255,), outline=K + (255,))
d.rectangle([14, 52, 124, 58], fill=hx('#2e8b57') + (255,), outline=K + (255,))     # green trim
arch(d, 26, 66, 14, 30, hx('#2e8b57'))   # window
arch(d, 62, 62, 16, 42, hx('#6b4a2f'))   # door
arch(d, 98, 66, 14, 30, hx('#2e8b57'))   # window
# dome (proper half-dome, green) on top of hall
cx = 69
d.pieslice([cx - 28, 8, cx + 28, 52], 180, 360, fill=M1 + (255,), outline=K + (255,))
d.pieslice([cx - 19, 16, cx + 19, 52], 180, 360, fill=hx('#37a169') + (255,))
d.pieslice([cx - 10, 24, cx + 10, 52], 180, 360, fill=M1 + (255,))
d.rectangle([cx - 2, 2, cx + 2, 12], fill=M2 + (255,), outline=K + (255,))  # finial spike
d.ellipse([cx - 4, -2, cx + 4, 6], fill=M2 + (255,), outline=K + (255,))      # finial ball
# base of dome
d.rectangle([cx - 30, 48, cx + 30, 54], fill=W2 + (255,), outline=K + (255,))
save(im, 'buildings/mosque.png')

# ---- MARKET STALLS (44x40 each): posts + striped awning + table + goods ----
# The pasar district is 12 tiles = 192 buffer px wide; 4 stalls of 44 = 176,
# centred with 8px margins. Goods are 16px crops / drawn fish / bowls.
def stall(awning_c, goods):
    im = new(44, 40); d = ImageDraw.Draw(im)
    # posts
    d.rectangle([2, 10, 5, 36], fill=D2 + (255,), outline=K + (255,))
    d.rectangle([38, 10, 41, 36], fill=D2 + (255,), outline=K + (255,))
    # awning
    awning(d, 0, 2, 44, 8, awning_c, W1)
    # table
    d.rectangle([1, 26, 42, 36], fill=hx('#8a6d4b') + (255,), outline=K + (255,))
    d.line([(1, 29), (42, 29)], fill=hx('#6b4a2f') + (255,))
    # goods on table
    for i, g in enumerate(goods):
        x = 3 + i * 14
        im.paste(g, (x, 12), g)
    return im
# SAYUR: leafy greens + radish
save(stall(hx('#2e8b57'), [CROP(2, 1), CROP(3, 1), CROP(9, 3)]), 'buildings/stall_sayur.png')
# BUAH: strawberries
save(stall(hx('#b03a2e'), [CROP(9, 1), CROP(10, 1), CROP(11, 1)]), 'buildings/stall_buah.png')
# IKAN: fish (drawn) — build a small fish sprite first
_f = new(16, 12); _fd = ImageDraw.Draw(_f); fish(_fd, 0, 2)
_f2 = new(16, 12); _fd2 = ImageDraw.Draw(_f2); fish(_fd2, 0, 2, hx('#5d8aa8'))
save(_f, 'fish.png')
im = new(44, 40); d = ImageDraw.Draw(im)
d.rectangle([2, 10, 5, 36], fill=D2 + (255,), outline=K + (255,))
d.rectangle([38, 10, 41, 36], fill=D2 + (255,), outline=K + (255,))
awning(d, 0, 2, 44, 8, hx('#356b8c'), W1)
d.rectangle([1, 26, 42, 36], fill=hx('#8a6d4b') + (255,), outline=K + (255,))
d.line([(1, 29), (42, 29)], fill=hx('#6b4a2f') + (255,))
for i, fx in enumerate([_f, _f2, _f]):
    im.paste(fx, (2 + i * 14, 12), fx)
save(im, 'buildings/stall_ikan.png')
# BUMBU: onions + spice bowls + pot
im = new(44, 40); d = ImageDraw.Draw(im)
d.rectangle([2, 10, 5, 36], fill=D2 + (255,), outline=K + (255,))
d.rectangle([38, 10, 41, 36], fill=D2 + (255,), outline=K + (255,))
awning(d, 0, 2, 44, 8, hx('#d4af37'), W1)
d.rectangle([1, 26, 42, 36], fill=hx('#8a6d4b') + (255,), outline=K + (255,))
d.line([(1, 29), (42, 29)], fill=hx('#6b4a2f') + (255,))
im.paste(CROP(9, 7), (3, 12), CROP(9, 7))
im.paste(CROP(10, 7), (17, 12), CROP(10, 7))
bowl(d, 30, 16, hx('#b03a2e'))   # chilli powder
save(im, 'buildings/stall_bumbu.png')

# ---- RONDA POST (80x72): roof + posts + bench + lamp ----
im = new(80, 72); d = ImageDraw.Draw(im)
d.polygon([(6, 22), (40, 4), (74, 22)], fill=hx('#b5533c') + (255,), outline=K + (255,))  # roof
d.rectangle([10, 22, 13, 62], fill=D2 + (255,), outline=K + (255,))
d.rectangle([66, 22, 69, 62], fill=D2 + (255,), outline=K + (255,))
d.rectangle([16, 44, 62, 50], fill=hx('#8a6d4b') + (255,), outline=K + (255,))   # bench seat
d.rectangle([18, 50, 21, 62], fill=D3 + (255,))
d.rectangle([58, 50, 61, 62], fill=D3 + (255,))
# lamp post
d.rectangle([72, 30, 75, 62], fill=K + (255,))
d.rectangle([69, 24, 78, 30], fill=M2 + (255,), outline=K + (255,))
d.ellipse([70, 25, 77, 29], fill=hx('#fff176') + (255,))
# small table with coffee
d.rectangle([24, 56, 52, 62], fill=hx('#8a6d4b') + (255,), outline=K + (255,))
cup(d, 28, 48); cup(d, 40, 48)
save(im, 'buildings/ronda.png')

# ---- BENGKEL (120x95): Farm house2 + barrel + tool chest + coffee cups ----
im = new(120, 95); d = ImageDraw.Draw(im)
im.paste(HOUSE2, (0, 0), HOUSE2)
im.paste(BARREL, (78, 56), BARREL)
im.paste(CHEST, (80, 20), CHEST)
d.rectangle([76, 78, 116, 90], fill=hx('#8a6d4b') + (255,), outline=K + (255,))  # work table
cup(d, 82, 70); cup(d, 96, 70)
save(im, 'buildings/bengkel.png')

# ---- BRIDGE (120x64): wooden planks + rails over the river ----
im = new(120, 64); d = ImageDraw.Draw(im)
d.rectangle([0, 20, 119, 48], fill=hx('#a97e50') + (255,), outline=K + (255,))   # deck
for x in range(0, 120, 12):
    d.line([(x, 20), (x, 48)], fill=hx('#7d5a3c') + (255,))
for y in (26, 34, 42):
    d.line([(0, y), (119, y)], fill=hx('#8a6d4b') + (255,))
# rails
d.rectangle([0, 12, 119, 18], fill=D2 + (255,), outline=K + (255,))
d.rectangle([0, 48, 119, 54], fill=D2 + (255,), outline=K + (255,))
for x in (6, 30, 60, 90, 112):
    d.rectangle([x, 12, x + 4, 54], fill=D2 + (255,), outline=K + (255,))
save(im, 'buildings/bridge.png')

# ---- MOTORBIKE (32x16): side view, red ----
im = new(32, 16); d = ImageDraw.Draw(im)
d.ellipse([2, 8, 9, 15], fill=K + (255,))          # rear wheel
d.ellipse([4, 10, 7, 13], fill=hx('#5d6d7e') + (255,))
d.ellipse([22, 8, 29, 15], fill=K + (255,))        # front wheel
d.ellipse([24, 10, 27, 13], fill=hx('#5d6d7e') + (255,))
d.polygon([(8, 10), (14, 6), (20, 6), (24, 10)], fill=hx('#b03a2e') + (255,), outline=K + (255,))  # body
d.rectangle([13, 3, 20, 6], fill=K + (255,))       # seat
d.line([(20, 6), (24, 2)], fill=K + (255,))        # handlebar
d.rectangle([23, 1, 26, 3], fill=K + (255,))
d.ellipse([27, 4, 29, 6], fill=hx('#fff176') + (255,))  # headlight
save(im, 'motorbike.png')

print('--- buildings done ---')

# =====================================================================
# 8. MANIFEST + ASSETS.md (attribution / license)
# =====================================================================
MANIFEST = {
    'style_lock': '16px grid top-down pixel art; 1 art px = 1 buffer px = 2 screen px; TILE=32 world px = 16 buffer px',
    'packs': {
        'farm-rpg': {'name': 'Farm RPG FREE 16x16 - Tiny Asset Pack', 'author': 'Maeve (maevedevs.itch.io/farm-rpg)',
                     'license': 'Free for commercial and non-commercial use; modify OK; no resale/redistribution as a standalone pack; no crypto/NFT; no AI training.',
                     'files': ['chars/sari.png (base Walk/Idle)', 'house_farm1.png', 'house_farm2.png', 'tree_big.png', 'tree_med.png', 'tree_bush.png', 'tree_sprout.png', 'crops/*', 'tiles.png (grass tiles)']},
        'legacy': {'name': 'Legacy Collection / TinyRPG (Ansimuz / Luis Zuno)', 'author': 'Luis Zuno (Ansimuz)',
                  'license': 'CC0 (public-license.pdf) — no restrictions, no attribution required.',
                  'files': ['chars/tini,sobri,dimas,wulan,raka,riki,karso,bram,sari2,cust1-5.png (base Guy/PirateGirl/Blond_kid)', 'house_town.png']},
        'cainos': {'name': 'Pixel Art Top Down - Basic v1.2.3 (Cainos)', 'author': 'Cainos (Unity Asset Store)',
                  'license': 'Unity Asset Store EULA — use in games (incl. commercial) OK; do not redistribute raw asset files as a standalone pack.',
                  'files': ['tiles.png (grass/paver/floor)', 'props/chest,barrel,pot,vase,sign_east,sign_west,door_arch,door_x,rock*.png', 'tree_cainos_bush.png', 'tree_cainos_small.png']},
        'tiny-swords': {'name': 'Tiny Swords (Free Pack) / Update 010 (Pixel Frog)', 'author': 'Pixel Frog',
                       'license': 'EXCLUDED — medieval theme, 64px grid, no-redistribution. Not used in this game.'},
    },
    'new_art_in_pack_style': ['buildings/warteg.png (Farm house + awning + counter)', 'buildings/mosque.png (hall + dome + minaret)',
        'buildings/stall_sayur.png', 'buildings/stall_buah.png', 'buildings/stall_ikan.png', 'buildings/stall_bumbu.png',
        'buildings/ronda.png', 'buildings/bengkel.png (Farm house2 + barrel + chest)', 'buildings/bridge.png',
        'motorbike.png', 'fish.png', 'house_small0-3.png', 'tiles.png (plank + dirt tiles)'],
    'note': 'Kampung-specific buildings (warteg, mosque, market stalls, ronda post, bengkel, bridge, motorbike, fish) do not exist in any pack. They were drawn new in the same 16px grid + pack palette so the style stays cohesive. Headgear (hijab/peci/cap/straw hat) is achieved by recoloring the base characters hair region, not by new overlay art. All pack assets are used as part of this game only, not redistributed as a standalone asset pack.',
    'tiles': TILE_INDEX,
}
with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
    json.dump(MANIFEST, f, indent=2)
print('wrote manifest.json')
print('--- all done ---')
