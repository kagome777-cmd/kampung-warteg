// Staged screenshot scenes behind ?shot=title|market|fish|rush|festival|map|bridge-dusk|ronda-night.
// Each one sets the real game state (day, clock, stock, quests, rush customers) and
// places Sari where a real player would be, so the frame is what a genuine
// game looks like at that moment — the same seed always gives the same frame.
import { TILE, DISTRICTS } from './config.js';
import { startRush } from './cooking.js';
import { startFishing } from './fishing.js';
import { recipeById } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/**
 * Stage the named scene on the live game object G (see main.js) and return
 * the screen to draw. Unknown names stage the title.
 */
export function stageShot(name, G) {
  const { world, cooking } = G;
  const st = world.state;
  // Per-shot camera: camZoom < 1 moves the follow camera closer (same
  // angle) so staged shots read bigger; charScale is LOCKED at 1 — the
  // character scale lives in render.js PERSON_SCALE (1.7u) and must NOT
  // be enlarged in shots for readability (gomen Dec 25 ~14:41 WIB).
  // bikeRotY turns the motorbike to a 3/4 angle.
  // Defaults are live-play values; each shot below overrides what it needs.
  G.camZoom = 1;
  G.charScale = 1;
  G.bikeRotY = null;
  G.playerRotY = null; // staged shots set 0 (face south, toward camera)
  G.camPitch = 50; // hero shots set 35 (3/4); live play is 50
  G.camSide = 0; // hero shots set 70 (gentle 3/4); live play is 0
  G.walkPhase = null; // bridge-dusk sets 1.1 (mid-stride walk pose)
  G.parkedBike = null; // {x, z, rotY} — no longer staged anywhere: Sari
  // walks in every shot (design), so no shot parks a bike beside her.
  if (name === 'market') {
    st.day = 1;
    st.clock = 32; // 08:00, morning market
    st.coins = 1250;
    st.rep = 8;
    st.inventory = { beras: 3, telur: 4, sayur: 5, sambal: 2, gula: 2, ayam: 1, kopi: 2, teh: 2 };
    st.questsActive = ['q2', 'q3'];
    st.dishes = { 'nasi-goreng': 2 };
    world.player.x = 36.5 * TILE;
    world.player.y = 18.5 * TILE;
    world.player.dir = -1;
    G.nearNeighbour = 'wulan';
    G.panel = 'shop';
    G.rush = null;
    G.customers = [];
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fish') {
    st.day = 1;
    st.clock = 48; // 09:00, morning light on the river
    st.coins = 900;
    st.rep = 6;
    st.inventory = { beras: 2, telur: 2, sayur: 2, sambal: 1, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q2'];
    st.dishes = { 'nasi-goreng': 1 };
    world.player.x = 23.5 * TILE;
    world.player.y = 29.5 * TILE;
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    // A live fishing round, staged mid-swing so the bar reads at a glance.
    startFishing(G.fishing, 'lele', false);
    G.fishing.pos = 0.42;
    G.fishing.zoneAt = 0.55;
    G.nearNeighbour = 'karso';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'rush') {
    st.day = 2;
    st.clock = 96; // 12:00, lunch rush
    st.coins = 3420;
    st.rep = 24;
    st.inventory = { beras: 4, telur: 3, sayur: 3, sambal: 2, ayam: 2, mie: 2, gula: 2, kopi: 1 };
    st.dishes = { 'nasi-goreng': 3, 'ayam-goreng': 2, 'mie-goreng': 2, 'es-teh': 2 };
    st.questsActive = ['q7', 'q8'];
    st.upgrades = ['stove'];
    G.rush = startRush(7, st, 0);
    G.rush.left = 41;
    world.player.x = 14.0 * TILE;
    world.player.y = 21.5 * TILE; // east end of the serving counter, in
    // front of it (not behind) — her face, yellow shirt, blue apron and
    // rantang read at 3/4, clear of the queue and the raised etalase.
    // 14.0 (was 13.5, was 14.5): the SW camera (side -120, round 7) cut
    // the westernmost queue customer at 14.5 (sx -46) and the POS RONDA
    // canvas sign at 13.5 (its centre sat at sx ~1202, past the sign
    // edge rule's 1190 cutoff, so no canvas sign drew — only the GLB's
    // 3D letters "PO" showed). At 14.0 + zoom 0.65 the customer reads
    // whole (sx 83, body 56-110), the sign centre sits at 1172 (inside
    // the cutoff, canvas sign draws), the post reads whole (baseR 1197),
    // and the warteg's west end stays in frame (cone 132, counter 92).
    // Bu Tini IN FRONT OF THE COUNTER (round 9, Paddy 9.5/10 point 3):
    // behind the counter (round 6, at (10, 19.5)) only her head and
    // shoulders showed above the counter top — the kebaya + cream apron
    // were hidden. At (8, 21.0) she stands just south of the counter
    // front (z 688 vs the counter's 680) at its WEST end, in the screen
    // gap between the Nasi (tx 7.5) and Sayur (tx 9) queue customers —
    // the centre spot (10, 21.0) put her directly behind the tx-10.5
    // customer, who hid all but her head. Here the full kebaya + apron
    // read; her head top (y~63) stays below the etalase/ledge dishes
    // (y 72+), so she never covers the food.
    // Round 11 (Paddy 9.5/10 point 4): at tx 8.0 her 24u body (spans
    // 260-284) overlapped the Nasi customer's east edge (244-268) by 8u
    // in world x, so the Sayur customer's green torso + order bubble
    // crossed her face and apron. At tx 8.25 she sits EXACTLY in the
    // middle of the 7.5-9 gap (spans 268-292, touching neither
    // neighbour), so her kebaya + apron read clear of both customers.
    // CORRECTION (round 11, second take): 8.25 is the WORLD-x centre
    // of the gap, but the SW camera (side -120) is diagonal — in SCREEN
    // space the Sayur customer (9, 22.25) sits almost exactly on the
    // sightline to (8.25, 21.0): probe with the exact render.js camera
    // (player (448,688), zoom 0.68, pitch 24, side -120) puts her head
    // 22px from the Sayur customer's head and her apron behind his
    // torso — the 4x crop proves it: only her name tag + a sliver of
    // apron show, the face in front is the Sayur customer's. The
    // SCREEN-space centre of the gap is tx 7.5: head 73px from Nasi and
    // 74px from Sayur, torso likewise balanced, head top clear of both
    // order bubbles. (World-x 7.5 = her body spans 244-268, touching
    // the Nasi customer's west edge — but the diagonal camera separates
    // them on screen; what matters is the screen gap, not the world
    // gap.) At 7.5 she is still at the counter's west end, in front of
    // it, head top below the etalase dishes.
    // Round 12 (Paddy 9.5/10 point 3: part of her body still covered by
    // the customer in front): the queue spacing (45-54px gaps between
    // customer bodies) is narrower than her 87px body, so NO position
    // inside the queue row clears her — the probe's best in-row spot is
    // ty 20.5 (total bbox overlap 1978px2 vs 2814 at 21.0, -30%), 16u
    // further north so she sits higher on screen, further from the
    // customers. She stays at the counter's west end; her torso + apron
    // stay above the low counter (20u tall), only her shins go behind
    // its front face — she reads as standing AT the counter serving,
    // not hidden behind it (that was ty 19.5 in round 6). If the
    // screenshot shows the counter hiding her, revert to ty 21.0.
    G.neighbours = G.neighbours.map((n) => (n.id === 'tini' ? { ...n, tx: 7.5, ty: 20.5 } : n));
    // Sari is ON FOOT at the warteg (design: she walks, no motor/bicycle
    // in any shot — the old parked bike beside the stall is removed).
    cooking.jobs = [
      { recipeId: 'soto-ayam', left: 4 },
      { recipeId: 'nasi-goreng', left: 2 },
    ];
    // Customers queue IN FRONT of the serving counter (south side), facing
    // it — ONE STRAIGHT, EVENLY-SPACED ROW, not an arc or a random crowd
    // (gomen Dec 25 ~14:43 WIB: "bikin pelanggannya antre" + "yang rapi").
    // All five at the same y (22.25) and 1.5 tiles apart in x, so the
    // queue reads as a neat line with a clear sightline to the raised
    // etalase at the east end; nobody covers Bu Tini or the food.
    G.customers = G.rush.customers.slice(0, 5).map((c, i) => ({
      x: [7.5, 9, 10.5, 12, 13][i] * TILE,
      y: 22.25 * TILE,
      shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i],
      short: recipeById(c.recipeId).name.split(' ')[0],
      patience: c.patience,
    }));
    // Closer camera + bigger people for the cover (Paddy audit 8.5/10:
    // "kamera lebih dekat, badan atas Bu Tini/Sari dan pelanggan terlihat").
    // 0.58 (was 0.60, tried 0.50): round 6 point 1 — the camera comes
    // closer so faces/accessories read at the locked 1.7u scale (char
    // ~95px); the body is NOT enlarged, the framing is. 0.50 was TOO
    // close: the warteg roof was cut at the top and its walls hid behind
    // the counter, so the building vanished. Pitch 30 (was 35) lifts the
    // top ray so the roof peak + WARTEG sign fit.
    G.camZoom = 0.68; // 0.68 (was 0.65, round 9, Paddy 9.5/10 nit): the
    // warteg roof peak sat ~10px below the HUD bar — too tight, the
    // ridge read as touching the HUD. At 0.68 everything is ~4.6%
    // smaller, so the peak drops ~14px and the HUD gap opens to ~24px.
    // Sari 69px -> ~66px (still reads), the ronda sign centre moves
    // toward the middle (1172 -> ~1150, still inside the 1190 cutoff),
    // the queue-west customer moves in (83 -> ~100), and the warteg's
    // west end gains margin. 0.70 would drop Sari to 64px — too much.
    // (Was 0.60: at 0.60 the POS RONDA sign's right edge sat ~50px past
    // the frame; at 0.65 the sign reads whole (R at sx 1261).)
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = -0.9; // Sari at 3/4 toward the SOUTH-WEST camera
    // (round 7: the camera moved to side -120, so her facing mirrors the
    // old +0.9 — face + right side toward camera, rantang still reading).
    G.camPitch = 24; // shallower 3/4 (was 26, round 9, Paddy 9.5/10 nit):
    // the warteg roof peak sat ~10px below the HUD bar at 26 deg — too
    // tight, the ridge read as touching the HUD. At 24 deg the peak
    // drops ~10px (probe: ridge sy 27 -> 37) and the HUD gap opens to
    // ~20px. The Row D house peaks drop with it (sy 80 -> 95), further
    // from the HUD, and the ronda sign stays in frame (sx ~1135).
    // (Was 30: the 30 deg top ray cut the far Row D house peak behind
    // the HUD; at 26 deg both D-house peaks sit below the HUD with a
    // 55px horizontal gap between them, so the two houses read as a row
    // receding north instead of one jumbled double roof.)
    // Minimap to the BOTTOM-LEFT for this shot only (round 7, second
    // take): at top-right it covered the ronda post's red roof (the post
    // finally reads whole from the SW camera — its sign is below the
    // minimap, but the roof behind it is not). The bottom-left foreground
    // is a tree + grass, clear of the queue, Sari, Bu Tini and the RUSH
    // banner (bottom-centre).
    G.minimapCorner = 'bl';
    G.camSide = -120; // camera from the SOUTH-WEST (was +70 south-east):
    // the ronda post (east of the warteg, close to the player) sat huge
    // and cut off in the right foreground from the SE camera (Paddy
    // audit 9.5/10 round 6: "pos ronda kanan terpotong besar di
    // foreground") — from the SW it reads whole at the right with a 60u
    // margin, and the warteg + queue stay centred. The post itself does
    // NOT move (still at the intersection, per gomen); only the framing
    // changes.
    // No panel: the cover shows the living warteg — customers with their
    // order bubbles, Sari among them, the rush banner in the HUD.
    G.panel = null;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'map') {
    // Peta + rute: Sari ON FOOT in the morning market, far from the
    // warteg, so the minimap's dashed route line runs right across the map.
    // Moved here from the football field (Paddy audit 8/10: the field shot
    // was empty grass with stark white lines) — the pasar is dense with
    // stalls, sellers and goods, and the route to the warteg stays long.
    st.day = 2;
    st.clock = 56; // 09:30, morning light
    st.coins = 1800;
    st.rep = 12;
    st.inventory = { beras: 2, telur: 2, sayur: 2, sambal: 1, gula: 1 };
    st.questsActive = ['q4'];
    st.dishes = { 'tempe-orek': 1 };
    world.player.x = 33 * TILE;
    world.player.y = 22 * TILE; // on the market floor SOUTH of the stalls
    // (round 10 MAP-CHANGE: the stalls moved 48u south to cz=624 so the
    // Row N house walls clear their tops — the trio steps south with
    // them, from y=21 to y=22, to stay ~36u in front of the produce
    // baskets (z 668) on the market floor's south edge (z 704), instead
    // of standing against the stall fronts. The camera follows the
    // player south, so the sightline to the house wall bases clears the
    // stall tops with margin — see render3d.js. Round 8 staging note
    // still applies: (33,21) put the camera east of the row's centre;
    // at (33,22) with side -30 the eye still sits due south of the row's
    // centre, the row reads nearly frontal, and the frame-probe roof
    // gaps stay +18/+160/+17px with the warung whole at the left and
    // all 4 stall signs in frame. Zoom stays 0.80, so the trio still
    // reads ~54px — no smaller than round 7; the separation comes from
    // the house scale (15, round 8) + the frontal camera + the stall
    // move, not from widening the zoom.
    // Round 12, second take: zoom 0.72 + player px 32 was TRIED and
    // REVERTED — the frame probe's camera model is ~50px optimistic at
    // zoom 0.72, so the real screenshot CUT the BUMBU stall + sign at
    // the right edge and the leftmost house at the left edge, and the
    // trio spread out with the "E: Bicara dengan Mbak Wulan" pill lost
    // (Wulan 3.16 tiles away, past the 2.2 range). The zoom lever is
    // NOT worth the framing damage: the accessory fixes (flat flowers,
    // mirrored folder) carry the readability, and Wulan/Bram step just
    // 0.5 tile south of Sari (ty 22.5, ~4% bigger, still inside the 2.2
    // interaction range so the pill stays) instead of a full tile.
    world.player.dir = -1;
    // Wulan and Bram stand IN FRONT of the stalls with Sari on the market
    // floor (south side), facing south toward the camera — not behind the
    // awnings where only their name tags showed, and not behind the
    // warung (Paddy audit 9.5/10 round 6: Wulan only a label, Bram small
    // behind SAYUR, folder unreadable). Wulan in front of SAYUR/BUAH,
    // Bram in front of IKAN/BUMBU; both at 3/4 (neighbours always face
    // south), baskets/folders enlarged in round 6, so the accessories
    // read at this depth. Round 8: tightened to (35,21)/(38,21) so the
    // trio stays compact around Sari at (33,21) instead of spreading
    // east; Bram's folder now faces the camera (render3d.js) and Wulan's
    // daster blooms are bigger (Paddy 9/10 point 3).
    // Round 12, second take: Wulan + Bram step just 0.5 tile south of
    // Sari (ty 22.5) — a touch closer to the camera (~4% bigger) while
    // staying inside the 2.2-tile interaction range, so the "E: Bicara
    // dengan Mbak Wulan" pill stays. (A full tile south, ty 23, was tried
    // in the first take: it pushed Wulan past the range and the pill fell
    // back to the generic controls.) They stay in front of their stalls
    // (Wulan SAYUR/BUAH, Bram IKAN/BUMBU), clear of the garden plot at
    // (32,22) which sits west of them.
    G.neighbours = G.neighbours.map((n) => {
      if (n.id === 'wulan') return { ...n, tx: 35, ty: 22.5 };
      if (n.id === 'bram') return { ...n, tx: 38, ty: 22.5 };
      return n;
    });
    G.rush = null;
    G.customers = [];
    G.panel = null;
    // Minimap to the BOTTOM-RIGHT for this shot only (Paddy audit 9.5/10
    // round 6: at top-right it covered the IKAN sign and the right house
    // roof). The bottom-right foreground is empty dirt road, clear of the
    // stalls, the trio and the interaction pill (bottom-centre).
    G.minimapCorner = 'br';
    // Round 6 (Paddy 9/10 points 1 + 3): the trio stand centred on the
    // house row (32,18). Pitch 30° (was 35): the 35° top ray cut the
    // roof peaks at this depth. Side 40°: gentle 3/4 from the south-east.
    // 0.80 (was 0.62): WIDER, not closer — shot 2's job is the house row
    // + route, and at 0.62 the frame was exactly as wide as 3 houses (0
    // margin, one house always cut at an edge). At 0.80 all 4 Row N
    // houses fit whole with ~70u margins and the warung reads whole at
    // the left. Char ~73px — smaller, but the enlarged accessories
    // (round 6 point 5) keep the rantang/basket/folder readable, and
    // shots 1/3/4 carry the close faces (point 1).
    G.camZoom = 0.80; // BACK to 0.80 (round 12, second take): zoom 0.72 was
    // tried and reverted — it cut the BUMBU stall + sign and the leftmost
    // house in the real screenshot (the frame probe is ~50px optimistic
    // at 0.72). The round-11 framing (3 houses whole, all 4 signs, warung
    // whole) is proven at 0.80; the accessory readability now comes from
    // the rebuilds (flat flower plates, mirrored folder), not the zoom.
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = -0.9; // Sari at 3/4 toward the SOUTH-WEST camera
    // (round 8: the camera moved to side -30, so her facing mirrors the
    // old +0.9 — face + right side toward camera, rantang still reading).
    G.camPitch = 35; // STEEPER 3/4 (was 30, round 7 first take): at 30° the
    // market stalls (56u tall, south of the row) hid the house walls —
    // only roof peaks showed above the awnings, so the row still read as
    // "a red roof band", not 3 whole houses. At 35° the sightline over
    // the stall tops clears the house plane, so walls + doors + windows
    // read below the roofs. The trio loses ~2px (54 vs 56) — negligible.
    // The roofs still read (the south slope faces a 35° camera almost
    // directly), and the peaks stay below the HUD (y~90-108).
    // Round 9: pitch 38 was tried for houses #3/#4's walls (hidden
    // behind the stalls) — it did NOT reveal them (the awnings occlude
    // regardless of pitch in the 35-38 range) and made the trio smaller,
    // so it was reverted. The #3/#4 wall occlusion is map geometry
    // (stalls sit directly south of those houses), not a framing
    // problem — see the round-9 report.
    G.camSide = -30; // camera from the SOUTH-WEST (was +20 south-east):
    // the eye sits due south of the house row's centre (x 1024), so the
    // row reads nearly frontal instead of at ~36 deg oblique from the
    // east — that obliquity is what merged adjacent roofs into one long
    // band (Paddy 9/10 round 7 point 2). At -30 the warung reads whole
    // at the left (sx 125), the BUMBU stall stays in frame (sx 1233),
    // and the background Row D house (17,7) reads whole at the left edge
    // (sx 4 — at -40 it was cut 16px). (was +20, tried -40)
    return { screen: SCREEN_PLAY };
  }
  if (name === 'bridge-dusk') {
    // Sari WALKING across the bridge at dusk (design: she walks, no motor
    // or bicycle in any shot — the old motor-dusk shot had her riding; the
    // mandatory defect in Paddy's revised 8.5/10 audit). She is mid-bridge
    // at 18:30, golden hour, heading north toward Pakde Karso, who fishes
    // just past the north end — warm dusk tint, bright enough to read the
    // crossing clearly (19:00 read too dark under the night tint).
    st.day = 2;
    st.clock = 200; // 18:30, stronger golden-hour dusk (was 18:00)
    st.coins = 2600;
    st.rep = 20;
    st.inventory = { beras: 3, telur: 2, sayur: 2, sambal: 2, lele: 1, gula: 1 };
    st.questsActive = ['q5', 'q6'];
    st.dishes = { 'nasi-goreng': 1 };
    world.player.x = 24 * TILE;
    world.player.y = 31.5 * TILE; // mid-bridge (tiles x 21-26, y 30-33):
    // river and the rowboat to the west, market stalls to the east, Karso
    // ahead at the north end — the deck is a crossing, not an empty slab.
    // 24 (was 23.5): the centre of the new narrow Roblox bridge deck
    // (x 738..798), so she walks down its middle, not at its west edge.
    world.player.dir = -1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.camZoom = 0.48; // closer for 1.7u readability (round 6 point 1):
    // char ~115px so Sari's face + walk pose + rantang read at dusk (was
    // 0.60: at 0.60 she read from above/behind, face + walk pose
    // unreadable — Paddy audit 9.5/10 point 3). The bridge + Karso at the
    // north end + the riverbanks still read at 0.48.
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.5; // Sari at 3/4 facing the camera — her face (both
    // eyes), ponytail, blue apron and rantang read at dusk (Paddy audit
    // 9.5/10 point 3: at 0.9 she read from above/behind, face + walk
    // pose unreadable; 0.5 is the ronda-night angle, which reads well).
    G.walkPhase = 1.1; // mid-stride: legs split, walk pose reads
    G.camPitch = 35; // 3/4 camera (was 50° top-down)
    G.camSide = 70; // gentle 3/4 from the south-east
    // Minimap to the BOTTOM-LEFT for this shot only (Paddy audit 9.5/10
    // point 3: at top-right it covered the SAYUR/BUAH signs and Wulan's
    // label). The bottom-left foreground is empty grass/dirt path.
    G.minimapCorner = 'bl';
    return { screen: SCREEN_PLAY };
  }
  if (name === 'ronda-night') {
    // Dialog di pos ronda malam: Sari at the ronda post at 20:00 with Pak RT
    // Haji Sobri beside her; main.js opens the real dialogue panel for him.
    st.day = 2;
    st.clock = 224; // 20:00, night
    st.coins = 2100;
    st.rep = 16;
    st.inventory = { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 };
    st.questsActive = ['q3']; // Antar ke Pos Ronda, giver sobri
    st.dishes = { 'telur-balado': 2 };
    world.player.x = 20 * TILE;
    world.player.y = 24.5 * TILE; // just SOUTH of the ronda post at its NEW
    // home (round 6, gomen: "ngapain ini pos ronda di sisi sungai") — the
    // post moved from the riverbank (x 3, y 27) to the north-east corner
    // of the warteg intersection (x 16-23, y 20-24), centre (640, 720),
    // facing the main road. Sari stands on the road in front of it,
    // visible to the south camera, not under its roof where she was
    // hidden. 20 (was 18): east of the tree at (18, 25) that hid her —
    // at 18 the tree stood on the sightline from the camera; at 20 she
    // stands clear of it, directly south of the post front, and her face,
    // yellow shirt, blue apron and rantang read (Paddy audit 9/10 point 5).
    world.player.dir = 1;
    // Sari is ON FOOT at the ronda post (design: she walks, no motor or
    // bicycle in any shot — the old parked bike west of the post is gone).
    // Pak RT stands his night watch IN FRONT of the ronda post (22, 24.5),
    // not under its roof — the roof hid him from the south camera.
    // Right at the post, central in frame and clear of the dialogue panel
    // (which now sits at the bottom) — Paddy audit 8.5/10: "Sobri tidak
    // terlihat di shot 4 padahal dialognya dari dia". 22 (was 8): east of
    // the POS RONDA sign (640, 768) at the post's new home, not behind it
    // (the canvas sign covered his chest); clear of the tree at (18, 25).
    G.neighbours = G.neighbours.map((n) => (n.id === 'sobri' ? { ...n, tx: 22, ty: 24.5 } : n));
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.camZoom = 0.50; // closer for 1.7u readability (round 6 point 1):
    // char ~115px so Sobri's peci + sarong and Sari's face read (was 0.62)
    G.charScale = 1; // locked 1.7u (gomen Dec 25 ~14:41 WIB: no enlarging for readability)
    G.playerRotY = 0.5; // Sari at 3/4 — face and blue apron read.
    G.camPitch = 35; // 3/4 camera (was 50° top-down)
    G.camSide = 70; // gentle 3/4 from the south-east
    return { screen: SCREEN_PLAY };
  }
  if (name === 'festival') {
    st.day = 3;
    st.clock = 200; // 18:30, festival night
    st.coins = 8750;
    st.rep = 62;
    st.inventory = { beras: 2, telur: 2, lele: 2, sambal: 2 };
    st.dishes = { 'ikan-bakar': 2, 'gado-gado': 3 };
    st.questsDone = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11'];
    st.questsActive = ['q12'];
    st.upgrades = ['stove', 'pot', 'chairs', 'rod'];
    st.festivalDone = true;
    world.player.x = 36.5 * TILE;
    world.player.y = 8.5 * TILE;
    world.player.dir = 1;
    G.rush = null;
    G.customers = [];
    G.panel = null;
    G.festivalCrowd = true;
    return { screen: SCREEN_PLAY };
  }
  // title: dawn over the warteg, Sari on foot by the road.
  st.day = 1;
  st.clock = 8; // 06:30
  st.coins = 500;
  st.rep = 0;
  st.inventory = { beras: 2, telur: 2, sayur: 1, sambal: 1, gula: 1 };
  st.questsActive = ['q1', 'q2'];
  world.player.x = 5.5 * TILE;
  world.player.y = 16.5 * TILE; // left of the title panel, by the warteg
  world.player.dir = 1;
  G.rush = null;
  G.customers = [];
  G.panel = null;
  return { screen: SCREEN_TITLE };
}

export { DISTRICTS };
