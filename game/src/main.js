// Boot and the one loop: input every frame, the world advances in fixed
// 1/60 s steps, the renderer paints what is there. Screens: title, play,
// paused, day summary, ending. Panels (shop, cook, dialogue, quests) are DOM
// overlays; the clock keeps running while they are open.
//
// ?seed=N fixes the village layout. ?shot=title|market|rush|festival (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import {
  TILE, MAP_W, MAP_H, DAY_SECONDS, RUSH_START_HOUR, WALK_SPEED, BIKE_SPEED,
  DISTRICTS, RIVER, INGREDIENTS, RECIPES, QUESTS, UPGRADES, ENDINGS, FESTIVAL_REP_GOOD,
  NEIGHBOURS,
} from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, tileAt, isSolid, districtAt, hourOf, clockText, newState,
  recipeById, unlockedRecipes, canCook, saveGame, loadGame, clearSave,
  neighbourPositions, T_WATER, T_BRIDGE,
} from './world.js';
import { createQuestProgress, trackEvent, activateDayQuests, questById, availableQuests, questProgressText } from './quests.js';
import {
  createCooking, startCooking, stepCooking, startRush, stepRush, serveDish, serveFree,
} from './cooking.js';
import { createFishing, startFishing, stepFishing, tryCatch, FISH } from './fishing.js';
import {
  ACTION_CONFIRM, ACTION_CANCEL, ACTION_INTERACT, ACTION_BIKE, ACTION_FISH,
  ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;
const RUSH_HOUR_CLOCK = ((RUSH_START_HOUR - 6) / 15) * DAY_SECONDS; // 12:00 in clock seconds

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const G = {
  world,
  cooking: createCooking(),
  fishing: createFishing(),
  rush: null,
  rushStartedToday: false,
  customers: [],
  toasts: [],
  neighbours: neighbourPositions(seed, 0),
  panel: null,
  nearNeighbour: null,
  festivalCrowd: false,
  progress: createQuestProgress(),
  dayEarned: 0,
  dayServed: 0,
  screen: SCREEN_TITLE,
  time: 0,
};

function toast(text) {
  G.toasts.push({ text, age: 0 });
  if (G.toasts.length > 4) G.toasts.shift();
}

function announce(message) {
  status.textContent = message;
}

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const hud = {
  coins: $('hudCoins'), rep: $('hudRep'), day: $('hudDay'), clock: $('hudClock'),
  quests: $('hudQuests'), hint: $('hudHint'), rush: $('hudRush'), stats: $('hudStats'),
};
const panels = {
  title: $('panelTitle'), dialogue: $('panelDialogue'), shop: $('panelShop'),
  cook: $('panelCook'), quests: $('panelQuests'), summary: $('panelSummary'),
  ending: $('panelEnding'), pause: $('panelPause'),
};

function showPanel(name) {
  G.panel = name;
  for (const [key, el] of Object.entries(panels)) {
    if (!el) continue;
    if (key === 'title' || key === 'summary' || key === 'ending' || key === 'pause') continue;
    el.classList.toggle('open', key === name);
  }
  if (name === 'shop') renderShop();
  if (name === 'cook') renderCook();
  if (name === 'quests') renderQuests();
}

function closePanels() {
  showPanel(null);
}

// ---------- HUD ----------
function updateHUD() {
  const st = world.state;
  hud.coins.textContent = `Rp${st.coins.toLocaleString('id-ID')}`;
  hud.rep.textContent = `★ ${st.rep}`;
  hud.day.textContent = `Hari ${st.day}/3`;
  hud.clock.textContent = clockText(st.clock);
  // Depth counts, computed from the real data so the HUD always tells the
  // truth: how many districts, recipes, quests and endings this world holds.
  // Short English form (no slashes) so the bar fits at 1280px without
  // truncating the quest text (Paddy audit 8/10: "HUD ramai teks terpotong").
  hud.stats.textContent = `${DISTRICTS.length} Districts • ${RECIPES.length} Recipes • ${QUESTS.length} Quests • ${Object.keys(ENDINGS).length} Endings`;
  // One active quest only — two never fit next to the stats chip and the
  // buttons, and the second one was always cut to "...".
  const active = st.questsActive.slice(0, 1).map((id) => {
    const q = questById(id);
    return q ? `${q.title} ${questProgressText(q, G.progress, st)}` : '';
  }).filter(Boolean);
  hud.quests.textContent = active.length ? `Misi: ${active.join(' • ')}` : 'Misi: —';
  hud.hint.textContent = contextHint();
  // When a panel is open the panel's own "Tutup (Esc)" button is the close
  // affordance — the bottom hint saying "Esc: tutup panel" doubles it
  // (Paddy audit 8.5/10: "instruksi Esc dobel"). Hide the hint entirely.
  hud.hint.style.display = hud.hint.textContent ? 'block' : 'none';
  if (G.rush) {
    hud.rush.textContent = `RUSH ${Math.ceil(G.rush.left)} dtk • tersaji ${G.rush.served} • Rp${G.rush.earned.toLocaleString('id-ID')}`;
    hud.rush.style.display = 'block';
  } else {
    hud.rush.style.display = 'none';
  }
}

// ---------- Context action (what E does right here) ----------
function playerTile() {
  return { tx: Math.floor(world.player.x / TILE), ty: Math.floor(world.player.y / TILE) };
}

function nearestNeighbour() {
  const p = playerTile();
  let best = null;
  let bestD = 2.2;
  for (const n of G.neighbours) {
    const d = Math.hypot(n.tx - p.tx, n.ty - p.ty);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearWater() {
  // The bridge crosses the river and the jembatan banks are district floor,
  // so "near water" means a water tile OR the bridge within one tile.
  const p = playerTile();
  for (let y = p.ty - 1; y <= p.ty + 1; y++) {
    for (let x = p.tx - 1; x <= p.tx + 1; x++) {
      const t = tileAt(world.map, x, y);
      if (t === T_WATER || t === T_BRIDGE) return true;
    }
  }
  return false;
}

function currentDistrict() {
  const p = playerTile();
  return districtAt(p.tx, p.ty);
}

function deliverableQuest() {
  const d = currentDistrict();
  if (!d) return null;
  for (const id of world.state.questsActive) {
    const q = questById(id);
    if (q && q.need.deliver && q.need.to === d.id && (world.state.dishes[q.need.deliver] ?? 0) > 0) return q;
  }
  return null;
}

function contextHint() {
  if (G.panel) return '';
  if (G.fishing.active) return 'SPASI / klik: tangkap ikan!';
  const n = nearestNeighbour();
  if (n) return `E: Bicara dengan ${n.name}`;
  const d = currentDistrict();
  if (d && d.id === 'pasar') return 'E: Belanja di Pasar Pagi';
  if (d && d.id === 'warteg') return 'E: Masak di warteg';
  if (deliverableQuest()) return 'E: Antar pesanan';
  if (nearWater()) return 'F: Memancing di sungai';
  if (G.rush) return 'Klik pelanggan / buka Masak (E di warteg) untuk menyajikan';
  if (world.state.hasBike) return 'M: naik/turun motor • WASD: jalan';
  return 'WASD: jalan • E: interaksi • F: memancing • Q: misi';
}

// ---------- Dialogue / shop / cook panels ----------
function openDialogue(n) {
  G.nearNeighbour = n;
  $('dlgName').textContent = `${n.name} — ${n.role}${n.roleEn ? ` / ${n.roleEn}` : ''}`;
  $('dlgText').textContent = n.line;
  $('dlgSub').textContent = n.lineEn || '';
  const q = availableQuests(world.state).find((qq) => qq.giver === n.id);
  const qBtn = $('dlgQuest');
  if (q) {
    qBtn.style.display = 'inline-block';
    qBtn.textContent = `Terima misi: ${q.title}`;
    qBtn.onclick = () => {
      world.state.questsActive.push(q.id);
      audio.click();
      toast(`Misi diterima: ${q.title}`);
      announce(`Misi diterima: ${q.title}`);
      openDialogue(n);
    };
  } else {
    qBtn.style.display = 'none';
  }
  const buyBtn = $('dlgBuy');
  if (n.id === 'wulan' || n.id === 'bram') {
    buyBtn.style.display = 'inline-block';
    buyBtn.textContent = 'Belanja';
    buyBtn.onclick = () => { audio.click(); showPanel('shop'); };
  } else if (n.id === 'dimas') {
    buyBtn.style.display = 'inline-block';
    buyBtn.textContent = 'Lihat upgrade bengkel';
    buyBtn.onclick = () => { audio.click(); showPanel('shop'); };
  } else if (n.id === 'karso') {
    buyBtn.style.display = 'inline-block';
    buyBtn.textContent = 'Mulai memancing';
    buyBtn.onclick = () => { audio.click(); closePanels(); startFishingRound(); };
  } else {
    buyBtn.style.display = 'none';
  }
  showPanel('dialogue');
  announce(`${n.name}: ${n.line}`);
}

function renderShop() {
  const st = world.state;
  const list = $('shopList');
  list.innerHTML = '';
  const mkRow = (name, desc, price, disabled, onBuy) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span><b>${name}</b><br><small>${desc}</small></span><span>Rp${price.toLocaleString('id-ID')}</span>`;
    const btn = document.createElement('button');
    btn.textContent = 'Beli';
    btn.disabled = disabled;
    btn.onclick = () => { onBuy(); renderShop(); updateHUD(); };
    row.appendChild(btn);
    list.appendChild(row);
  };
  const head = document.createElement('h3');
  head.textContent = 'Bahan Masakan — Pasar Pagi';
  list.appendChild(head);
  for (const [id, ing] of Object.entries(INGREDIENTS)) {
    const have = st.inventory[id] ?? 0;
    mkRow(`${ing.name} (punya ${have})`, 'Bahan masakan', ing.price, st.coins < ing.price, () => {
      st.coins -= ing.price;
      st.inventory[id] = have + 1;
      audio.coin();
      trackEvent(world.state, G.progress, 'buy', id);
      toast(`Beli ${ing.name}`);
    });
  }
  const head2 = document.createElement('h3');
  head2.textContent = 'Upgrade — Bengkel & Warteg';
  list.appendChild(head2);
  for (const u of UPGRADES) {
    const owned = st.upgrades.includes(u.id);
    mkRow(`${u.name}${owned ? ' ✓' : ''}`, u.desc, u.price, owned || st.coins < u.price, () => {
      st.coins -= u.price;
      st.upgrades.push(u.id);
      if (u.id === 'motor') st.hasBike = true;
      audio.coin();
      toast(`Upgrade dibeli: ${u.name}`);
      announce(`Upgrade dibeli: ${u.name}`);
    });
  }
}

function renderCook() {
  const st = world.state;
  const list = $('cookList');
  list.innerHTML = '';
  const slots = st.upgrades.includes('stove') ? 2 : 1;
  const jobsEl = document.createElement('div');
  jobsEl.className = 'jobs';
  jobsEl.textContent = G.cooking.jobs.length
    ? `Di kompor (${G.cooking.jobs.length}/${slots}): ` + G.cooking.jobs.map((j) => `${recipeById(j.recipeId).name} ${Math.ceil(j.left)} dtk`).join(' • ')
    : `Kompor kosong (${slots} tungku).`;
  list.appendChild(jobsEl);
  // Recipe-book count, from the real data: how many recipes exist and how
  // many reputation has unlocked so far.
  const countEl = document.createElement('div');
  countEl.className = 'jobs';
  const unlocked = RECIPES.filter((r) => st.rep >= r.unlockRep).length;
  countEl.textContent = `Buku resep: ${RECIPES.length} resep • ${unlocked} terbuka (★${st.rep}) — masak untuk membuka sisanya.`;
  list.appendChild(countEl);
  // Waiting rush customers.
  if (G.rush) {
    const rc = document.createElement('div');
    rc.className = 'rushbox';
    rc.innerHTML = `<b>Pelanggan menunggu (${G.rush.customers.filter((c) => !c.served).length}):</b> ` +
      G.rush.customers.filter((c) => !c.served).map((c) => `${c.name} mau ${recipeById(c.recipeId).name}`).join(' • ');
    list.appendChild(rc);
  }
  for (const r of RECIPES) {
    const locked = st.rep < r.unlockRep;
    const have = st.dishes[r.id] ?? 0;
    const row = document.createElement('div');
    row.className = 'row';
    const needs = Object.entries(r.needs).map(([ing, n]) => `${INGREDIENTS[ing].name} x${n}`).join(', ');
    row.innerHTML = `<span><b>${r.name}</b>${locked ? ` 🔒 butuh ★${r.unlockRep}` : ''}<br><small>${needs} • ${r.time} dtk • jual Rp${r.sell.toLocaleString('id-ID')} • stok ${have}</small></span>`;
    const cookBtn = document.createElement('button');
    cookBtn.textContent = 'Masak';
    cookBtn.disabled = locked || G.cooking.jobs.length >= slots || !canCook(st, r);
    cookBtn.onclick = () => {
      const res = startCooking(G.cooking, st, r, slots);
      if (res === 'ok') {
        audio.cook();
        trackEvent(world.state, G.progress, 'cook', r.id);
        toast(`Memasak ${r.name}...`);
      }
      renderCook();
    };
    row.appendChild(cookBtn);
    const serveBtn = document.createElement('button');
    serveBtn.textContent = 'Sajikan';
    serveBtn.disabled = have < 1;
    serveBtn.onclick = () => {
      serveOne(r.id);
      renderCook();
      updateHUD();
    };
    row.appendChild(serveBtn);
    list.appendChild(row);
  }
}

function renderQuests() {
  const st = world.state;
  const list = $('questList');
  list.innerHTML = '';
  // Header count, from the real data: total quests and the two endings that
  // wait at the day-3 festival.
  const headEl = document.createElement('div');
  headEl.className = 'jobs';
  headEl.textContent = `${QUESTS.length} misi total • ${st.questsDone.length} selesai • ${Object.keys(ENDINGS).length} akhir cerita menanti di festival hari ke-3.`;
  list.appendChild(headEl);
  for (const id of st.questsActive) {
    const q = questById(id);
    if (!q) continue;
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span><b>${q.title}</b> — ${NEIGHBOURS.find((n) => n.id === q.giver)?.name ?? ''}<br><small>${q.text}<br>Kemajuan: ${questProgressText(q, G.progress, st)} • Hadiah: Rp${q.reward.coins} + ★${q.reward.rep}</small></span>`;
    list.appendChild(row);
  }
  if (!st.questsActive.length) {
    const row = document.createElement('div');
    row.className = 'row';
    row.textContent = 'Tidak ada misi aktif. Bicara dengan warga untuk misi baru.';
    list.appendChild(row);
  }
  const done = document.createElement('div');
  done.className = 'row';
  done.innerHTML = `<span><small>Selesai: ${st.questsDone.length}/12 misi • Total tersaji: ${st.totalServed} porsi</small></span>`;
  list.appendChild(done);
}

// ---------- Serving ----------
function serveOne(recipeId) {
  const st = world.state;
  if (G.rush) {
    const res = serveDish(G.rush, st, recipeId, st.upgrades.includes('chairs') ? 1 : 0);
    if (res && res !== 'nodish') {
      audio.coin();
      G.dayEarned += res.earned;
      G.dayServed += 1;
      trackEvent(world.state, G.progress, 'serve', recipeId);
      trackEvent(world.state, G.progress, 'rush', recipeId);
      toast(`${res.customer.name}: terima kasih! +Rp${res.earned.toLocaleString('id-ID')}`);
      return true;
    }
    if (res === 'nodish') { toast('Tidak ada stok masakan itu'); return false; }
  }
  const earned = serveFree(st, recipeId, st.upgrades.includes('chairs') ? 1 : 0);
  if (earned) {
    audio.coin();
    G.dayEarned += earned;
    G.dayServed += 1;
    trackEvent(world.state, G.progress, 'serve', recipeId);
    toast(`Tersaji! +Rp${earned.toLocaleString('id-ID')}`);
    return true;
  }
  toast('Tidak ada stok masakan itu');
  return false;
}

// ---------- Fishing ----------
function startFishingRound() {
  if (G.fishing.active) return;
  const kinds = Object.keys(FISH);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  startFishing(G.fishing, kind, world.state.upgrades.includes('rod'));
  audio.splash();
  announce(`Memancing ${FISH[kind].name}. Tekan spasi di zona hijau.`);
}

// ---------- Day / rush / festival ----------
function startRushNow() {
  const bonus = world.state.upgrades.includes('pot') ? 20 : 0;
  G.rush = startRush(world.seed + world.state.day * 31, world.state, bonus);
  G.rushStartedToday = true;
  G.customers = G.rush.customers.map((c, i) => ({
    x: (8.5 + (i % 3) * 2.5) * TILE,
    y: (14.5 + Math.floor(i / 3) * 2) * TILE,
    shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i % 5],
    short: recipeById(c.recipeId).name.split(' ')[0],
    patience: c.patience,
  }));
  audio.bell();
  toast('RUSH MAKAN SIANG! Sajikan pesanan pelanggan!');
  announce('Rush makan siang dimulai. Sajikan pesanan pelanggan.');
}

function endDay() {
  const st = world.state;
  saveGame(st, world.player);
  if (st.day >= 3) {
    finishGame();
    return;
  }
  $('sumTitle').textContent = `Hari ${st.day} selesai!`;
  $('sumBody').textContent = `Pendapatan hari ini Rp${G.dayEarned.toLocaleString('id-ID')} • ${G.dayServed} porsi tersaji • Reputasi ★${st.rep} • Misi selesai ${st.questsDone.length}/12. Besok: ${st.day + 1 === 3 ? 'festival kampung!' : 'hari baru, pelanggan baru.'}`;
  G.screen = 'summary';
  panels.summary.classList.add('open');
  announce($('sumBody').textContent);
}

function nextDay() {
  const st = world.state;
  st.day += 1;
  st.clock = 0;
  G.rushStartedToday = false;
  G.rush = null;
  G.customers = [];
  G.dayEarned = 0;
  G.dayServed = 0;
  G.cooking.jobs = [];
  activateDayQuests(st);
  saveGame(st, world.player);
  panels.summary.classList.remove('open');
  G.screen = SCREEN_PLAY;
  toast(`Hari ${st.day} — ${st.day === 3 ? 'hari festival!' : 'semangat!'}`);
}

function finishGame() {
  const st = world.state;
  const good = st.rep >= FESTIVAL_REP_GOOD;
  st.ending = good ? 'legend' : 'bertahan';
  st.festivalDone = true;
  const e = ENDINGS[st.ending];
  $('endTitle').textContent = e.title;
  $('endBody').textContent = `${e.text} (Reputasi akhir ★${st.rep}, ${st.totalServed} porsi tersaji, ${st.questsDone.length}/12 misi, Rp${st.coins.toLocaleString('id-ID')} di tangan.)`;
  G.screen = 'over';
  panels.ending.classList.add('open');
  audio.festival();
  saveGame(st, world.player);
  try {
    const best = Number.parseInt(window.localStorage.getItem('kampung-warteg-best-v1') ?? '0', 10) || 0;
    if (st.rep > best) window.localStorage.setItem('kampung-warteg-best-v1', String(st.rep));
  } catch { /* ignore */ }
  announce(`${e.title}. ${e.text}`);
}

// ---------- Movement ----------
function movePlayer(dt) {
  const dir = input.direction();
  const st = world.state;
  const speed = st.onBike ? BIKE_SPEED : WALK_SPEED;
  const p = world.player;
  if (dir.x === 0 && dir.y === 0) { p.moving = false; return; }
  p.moving = true;
  p.dir = dir.x !== 0 ? Math.sign(dir.x) : p.dir;
  const nx = p.x + dir.x * speed * dt;
  const ny = p.y + dir.y * speed * dt;
  // Axis-separated collision against solid tiles (player radius 10px).
  const r = 10;
  const canStand = (x, y) => {
    for (const [cx, cy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
      if (isSolid(world.map, Math.floor((x + cx) / TILE), Math.floor((y + cy) / TILE))) return false;
    }
    return true;
  };
  if (canStand(nx, p.y)) p.x = nx;
  if (canStand(p.x, ny)) p.y = ny;
  p.x = Math.max(r, Math.min(MAP_W * TILE - r, p.x));
  p.y = Math.max(r, Math.min(MAP_H * TILE - r, p.y));
}

function interact() {
  const st = world.state;
  const n = nearestNeighbour();
  if (n) { openDialogue(n); audio.click(); return; }
  const dq = deliverableQuest();
  if (dq) {
    st.dishes[dq.need.deliver] -= 1;
    trackEvent(world.state, G.progress, 'deliver', dq.need.deliver);
    audio.coin();
    toast(`Pesanan diantar ke ${districtAt(playerTile().tx, playerTile().ty).name}!`);
    return;
  }
  const d = currentDistrict();
  if (d && d.id === 'pasar') { showPanel('shop'); audio.click(); return; }
  if (d && d.id === 'warteg') { showPanel('cook'); audio.click(); return; }
  if (nearWater()) { startFishingRound(); return; }
}

// ---------- Step ----------
function step(dt) {
  const st = world.state;
  G.time += dt;
  for (const t of G.toasts) t.age += dt;
  G.toasts = G.toasts.filter((t) => t.age < 2.5);
  // Neighbours drift every 30 s of game time.
  G.neighbours = neighbourPositions(world.seed, st.clock);

  if (G.screen !== SCREEN_PLAY) return;
  if (G.panel) {
    // Panels pause movement but the clock and the rush keep running.
    stepClock(dt);
    return;
  }
  movePlayer(dt);
  stepClock(dt);
  if (G.fishing.active) stepFishing(G.fishing, dt);
}

function stepClock(dt) {
  const st = world.state;
  const prevClock = st.clock;
  st.clock += dt;
  // Lunch rush at noon, once a day.
  if (!G.rushStartedToday && prevClock < RUSH_HOUR_CLOCK && st.clock >= RUSH_HOUR_CLOCK) {
    startRushNow();
  }
  // Festival evening on day 3.
  if (st.day === 3 && hourOf(st.clock) >= 17 && !st.festivalDone) {
    st.festivalDone = true;
    G.festivalCrowd = true;
    audio.festival();
    toast('🎪 FESTIVAL KAMPUNG dimulai di Lapangan Bola!');
  }
  if (G.rush) {
    const res = stepRush(G.rush, st, dt, world.seed + st.day, (kind) => {
      if (kind === 'left') toast('Seorang pelanggan pergi karena kelamaan...');
    });
    // Sync canvas customers with the rush list.
    G.customers = G.rush.customers.map((c, i) => ({
      x: (8.5 + (i % 3) * 2.5) * TILE,
      y: (14.5 + Math.floor(i / 3) * 2) * TILE,
      shirt: ['#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085'][i % 5],
      short: recipeById(c.recipeId).name.split(' ')[0],
      patience: c.patience,
    }));
    if (res === 'done') {
      toast(`Rush selesai! Tersaji ${G.rush.served} porsi, Rp${G.rush.earned.toLocaleString('id-ID')}.`);
      G.rush = null;
      G.customers = [];
      saveGame(st, world.player);
    }
  }
  stepCooking(G.cooking, st, dt, (recipe) => {
    audio.cook();
    toast(`${recipe.name} matang!`);
  });
  if (st.clock >= DAY_SECONDS) {
    st.clock = DAY_SECONDS;
    endDay();
  }
}

function handleActions() {
  const actions = input.takeActions();
  const click = input.takeClick();
  if (click && G.fishing.active) {
    const res = tryCatch(G.fishing);
    if (res === 'catch') {
      const fish = G.fishing.fish;
      world.state.inventory.lele = (world.state.inventory.lele ?? 0) + 1;
      world.state.fishCaught += 1;
      audio.catchFish();
      trackEvent(world.state, G.progress, 'fish', 'lele');
      toast(`Dapat ${fish.name}! +1 Lele di tas.`);
      announce(`Dapat ${fish.name}.`);
    } else if (res === 'miss') {
      audio.splash();
      toast('Ikan kabur... coba lagi besok pagi.');
    }
  }
  if (click && G.rush && !G.panel) {
    // Click a customer bubble to serve their order. In 3D the click is
    // raycast to the ground; the nearest customer within 60 units (which
    // covers both the body and the order bubble above it) is served.
    const g = renderer.pickGround ? renderer.pickGround(click.x, click.y, world.player) : null;
    if (g) {
      let best = null, bestD = 60;
      for (const c of G.customers) {
        const d = Math.hypot(g.x - c.x, g.y - c.y);
        if (d < bestD) { best = c; bestD = d; }
      }
      if (best) {
        const want = G.rush.customers.find((x) => !x.served && recipeById(x.recipeId).name.split(' ')[0] === best.short);
        if (want) serveOne(want.recipeId);
      }
    }
  }
  if (G.screen === SCREEN_TITLE) {
    if (actions & ACTION_CONFIRM) startNewGame(false);
    return;
  }
  if (G.screen === 'summary') {
    if (actions & ACTION_CONFIRM) nextDay();
    return;
  }
  if (G.screen === 'over') {
    if (actions & ACTION_CONFIRM) startNewGame(false);
    return;
  }
  if (actions & ACTION_PAUSE) {
    if (G.screen === 'paused') {
      G.screen = SCREEN_PLAY;
      panels.pause.classList.remove('open');
    } else if (G.screen === SCREEN_PLAY) {
      G.screen = 'paused';
      panels.pause.classList.add('open');
    }
    return;
  }
  if (G.screen !== SCREEN_PLAY) return;
  if (actions & ACTION_CANCEL) {
    if (G.panel) closePanels();
    else if (G.fishing.active) { G.fishing.active = false; toast('Memancing dibatalkan.'); }
    return;
  }
  if (G.panel) return;
  if (actions & ACTION_INTERACT) interact();
  if (actions & ACTION_FISH && nearWater()) startFishingRound();
  if (actions & ACTION_BIKE && world.state.hasBike) {
    world.state.onBike = !world.state.onBike;
    audio.click();
    toast(world.state.onBike ? 'Naik motor! Vroom!' : 'Turun dari motor.');
  }
  if (actions & ACTION_CONFIRM && G.fishing.active) {
    const res = tryCatch(G.fishing);
    if (res === 'catch') {
      const fish = G.fishing.fish;
      world.state.inventory.lele = (world.state.inventory.lele ?? 0) + 1;
      world.state.fishCaught += 1;
      audio.catchFish();
      trackEvent(world.state, G.progress, 'fish', 'lele');
      toast(`Dapat ${fish.name}! +1 Lele di tas.`);
    } else if (res === 'miss') {
      audio.splash();
      toast('Ikan kabur... coba lagi.');
    }
  }
}

function startNewGame(fromSave) {
  const saved = fromSave ? loadGame() : null;
  if (saved && saved.state) {
    Object.assign(world.state, saved.state);
    world.player.x = saved.player?.x ?? world.player.x;
    world.player.y = saved.player?.y ?? world.player.y;
    G.progress = createQuestProgress();
    toast('Lanjutan dimuat. Selamat datang kembali, Sari!');
  } else {
    Object.assign(world.state, newState());
    world.player.x = 10.5 * TILE;
    world.player.y = 16.5 * TILE;
    G.progress = createQuestProgress();
    G.rush = null;
    G.customers = [];
    G.cooking.jobs = [];
    G.fishing.active = false;
  }
  activateDayQuests(world.state);
  G.screen = SCREEN_PLAY;
  panels.title.classList.remove('open');
  panels.ending.classList.remove('open');
  closePanels();
  announce('Bermain. WASD untuk jalan, E untuk interaksi.');
}

// ---------- Title buttons ----------
$('btnNew').onclick = () => { clearSave(); audio.click(); startNewGame(false); };
$('btnContinue').onclick = () => { audio.click(); startNewGame(true); };
$('btnHow').onclick = () => {
  audio.click();
  $('howto').open = !$('howto').open;
};
$('btnResume').onclick = () => {
  G.screen = SCREEN_PLAY;
  panels.pause.classList.remove('open');
};
$('btnRestart').onclick = () => {
  panels.pause.classList.remove('open');
  startNewGame(false);
};
$('btnNextDay').onclick = () => nextDay();
$('btnAgain').onclick = () => {
  panels.ending.classList.remove('open');
  startNewGame(false);
};
$('dlgClose').onclick = () => closePanels();
$('shopClose').onclick = () => closePanels();
$('cookClose').onclick = () => closePanels();
$('questClose').onclick = () => closePanels();
$('btnQuests').onclick = () => { if (G.screen === SCREEN_PLAY) showPanel('quests'); };
$('btnCook').onclick = () => { if (G.screen === SCREEN_PLAY) showPanel('cook'); };
$('btnShop').onclick = () => { if (G.screen === SCREEN_PLAY) showPanel('shop'); };
$('btnFish').onclick = () => { if (G.screen === SCREEN_PLAY && nearWater()) startFishingRound(); };

// Continue button only when a save exists.
if (!loadGame()) $('btnContinue').disabled = true;

// ---------- Shot mode / game loop ----------
function runShot(name) {
  const scene = stageShot(name, G);
  G.screen = scene.screen;
  // Shot-scoped DOM tweaks live in CSS under body.shot-<name> (rush banner
  // to the bottom so it never covers the MASJID sign; dialogue panel
  // smaller and at the bottom for ronda-night).
  document.body.classList.add(`shot-${name}`);
  if (name === 'title') panels.title.classList.add('open');
  else panels.title.classList.remove('open');
  if (name === 'market') showPanel('shop');
  if (name === 'ronda-night') {
    const n = G.neighbours.find((x) => x.id === 'sobri');
    if (n) openDialogue(n);
  }
  let painted = 0;
  function paint() {
    updateHUD();
    renderer.draw(
      { world, neighbours: G.neighbours, customers: G.customers, toasts: G.toasts, fishing: G.fishing, camZoom: G.camZoom, charScale: G.charScale, bikeRotY: G.bikeRotY, parkedBike: G.parkedBike, playerRotY: G.playerRotY, camPitch: G.camPitch, camSide: G.camSide, walkPhase: G.walkPhase, minimapCorner: G.minimapCorner },
      G.screen,
      G.time,
    );
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  // Wait for the self-hosted Poppins webfont before the first paint, so
  // the canvas text (HUD chips, signs, name labels) is drawn in Poppins
  // in the screenshots. document.fonts.ready resolves even if a font
  // fails to load, so a missing font can never stall the shot.
  const fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  fontsReady.then(() => requestAnimationFrame(paint));
}

function runGame() {
  let last = performance.now();
  let accumulator = 0;
  let saveTimer = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
    }
    saveTimer += 1;
    if (saveTimer % 600 === 0 && G.screen === SCREEN_PLAY) saveGame(world.state, world.player);
    // Keep the cook panel live while it is open: stove timers count down and
    // finished dishes become servable without closing and reopening it.
    // Every 10 frames (not 30) so the panel stays responsive at the lower
    // frame rate of the software 3D renderer.
    if (saveTimer % 10 === 0 && G.panel === 'cook') renderCook();
    updateHUD();
    renderer.draw(
      { world, neighbours: G.neighbours, customers: G.customers, toasts: G.toasts, fishing: G.fishing, camZoom: 1, charScale: 1, bikeRotY: null, parkedBike: null },
      G.screen,
      G.time,
    );
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.screen === SCREEN_PLAY) {
      G.screen = 'paused';
      panels.pause.classList.add('open');
    }
  });
  announce('Kampung Warteg. Tekan Enter atau klik Mulai untuk bermain.');
  requestAnimationFrame(frame);
}

// Debug + test hooks (read-only state for the browser playtest).
window.__warteg = {
  game: G,
  state: () => world.state,
  player: () => ({ x: world.player.x, y: world.player.y }),
  screen: () => G.screen,
  rush: () => G.rush,
  teleport(tx, ty) { world.player.x = tx * TILE; world.player.y = ty * TILE; },
  startRush() { startRushNow(); },
  give(recipeId, n) { world.state.dishes[recipeId] = (world.state.dishes[recipeId] ?? 0) + n; },
  setClock(v) { world.state.clock = v; },
  setDayRep(day, rep) { world.state.day = day; world.state.rep = rep; },
  fishing: () => G.fishing,
};

if (shot) runShot(shot);
else runGame();
