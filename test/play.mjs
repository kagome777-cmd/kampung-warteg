// Real browser playtest for Kampung Warteg: drives the actual game in headless
// Chrome via CDP — clicks the real buttons, presses real keys, and asserts on
// the live state. No debug shortcuts for the actions themselves (movement,
// dialogue, shop, cooking, serving, fishing all go through the real UI).
//
//   node test/play.mjs
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = '/opt/meta-chromium/chrome';
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GAME_URL = 'file://' + join(ROOT, 'game', 'index.html');

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--hatch-webgl-allowed-domains-file=${POLICY}`,
  `--hatch-webgl-allowed-domains-sha256=${POLICY_SHA}`,
  '--allow-file-access-from-files',
  '--user-data-dir=/tmp/chrome-warteg-play',
  '--remote-debugging-port=9227', '--window-size=1280,720', 'about:blank',
], { stdio: 'pipe' });

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`ok   ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
}

const errors = [];
let wsUrl = null;
for (let i = 0; i < 30 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9227/json/list')).json();
    const page = list.find((t) => t.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(500);
}
if (!wsUrl) { console.error('Chrome did not start'); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('websocket connect timeout')), 10000);
  ws.onopen = () => { clearTimeout(t); resolve(); };
  ws.onerror = () => { clearTimeout(t); reject(new Error('websocket error')); };
});
let id = 0;
const pending = new Map();
const handlers = [];
const cdp = {
  send(method, params = {}) {
    return new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  },
  on(fn) { handlers.push(fn); },
};
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  } else if (m.method) {
    for (const h of handlers) h(m);
  }
};
cdp.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + JSON.stringify(m.params.args).slice(0, 300));
});
const evalJs = async (expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};
async function key(keyName, code, type = 'keyDown') {
  await cdp.send('Input.dispatchKeyEvent', { type, key: keyName, code, windowsVirtualKeyCode: keyName === ' ' ? 32 : keyName.toUpperCase().charCodeAt(0) });
}
async function press(keyName, code) {
  await key(keyName, code, 'keyDown');
  await sleep(80);
  await key(keyName, code, 'keyUp');
}
async function holdKey(keyName, code, ms) {
  await key(keyName, code, 'keyDown');
  await sleep(ms);
  await key(keyName, code, 'keyUp');
}
async function waitFor(fn, timeoutMs = 15000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error('waitFor timed out');
    await sleep(300);
  }
}

await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await cdp.send('Page.navigate', { url: GAME_URL });
await sleep(1500);
await waitFor(async () => (await evalJs(`typeof window.__warteg`)) === 'object');
check('game boots, __warteg present', true);

// --- title -> new game (real button click) ---
await evalJs(`document.getElementById('btnNew').click()`);
await sleep(500);
check('new game starts (screen play)', (await evalJs(`window.__warteg.screen()`)) === 'play');

// --- movement (real keys) ---
const x0 = (await evalJs(`window.__warteg.player()`)).x;
await holdKey('d', 'KeyD', 1000);
const x1 = (await evalJs(`window.__warteg.player()`)).x;
check('WASD moves Sari right', x1 > x0 + 50, `x ${x0} -> ${x1}`);
await holdKey('w', 'KeyW', 500);

// --- dialogue with Mbak Wulan (real E key) ---
await evalJs(`window.__warteg.teleport(36, 18)`);
await sleep(400);
await press('e', 'KeyE');
await sleep(400);
check('dialogue opens near neighbour', await evalJs(`document.getElementById('panelDialogue').classList.contains('open')`));
check('dialogue names Mbak Wulan', (await evalJs(`document.getElementById('dlgName').textContent`)).includes('Wulan'));
await press('Escape', 'Escape');
await sleep(300);

// --- shop: buy sayur with the real Beli button ---
await evalJs(`window.__warteg.teleport(38, 19)`);
await sleep(300);
await press('e', 'KeyE');
await sleep(400);
check('shop opens at the market', await evalJs(`document.getElementById('panelShop').classList.contains('open')`));
const coins0 = (await evalJs(`window.__warteg.state()`)).coins;
const sayur0 = (await evalJs(`window.__warteg.state()`)).inventory.sayur ?? 0;
await evalJs(`[...document.querySelectorAll('#shopList .row button')].find(b => b.closest('.row').textContent.includes('Sayur')).click()`);
await sleep(300);
const st1 = await evalJs(`window.__warteg.state()`);
check('buying sayur spends coins and stocks it', st1.coins === coins0 - 100 && (st1.inventory.sayur ?? 0) === sayur0 + 1, `coins ${coins0}->${st1.coins}`);
await press('Escape', 'Escape');
await sleep(300);

// --- cooking at the warteg (real Masak button) ---
await evalJs(`window.__warteg.teleport(12, 15)`);
await sleep(300);
await press('e', 'KeyE');
await sleep(400);
check('cook panel opens at the warteg', await evalJs(`document.getElementById('panelCook').classList.contains('open')`));
await evalJs(`[...document.querySelectorAll('#cookList .row')].find(r => r.textContent.includes('Nasi Goreng Kampung')).querySelector('button').click()`);
await sleep(500);
check('stove job starts', (await evalJs(`window.__warteg.game.cooking.jobs.length`)) === 1);
await waitFor(async () => ((await evalJs(`window.__warteg.state()`)).dishes['nasi-goreng'] ?? 0) >= 1, 15000);
check('nasi goreng finishes into stock', true);

// --- lunch rush: serve a real order through the UI ---
await evalJs(`window.__warteg.startRush()`);
await sleep(500);
const rush = await evalJs(`window.__warteg.rush()`);
check('rush starts with customers', rush && rush.customers.length >= 5, JSON.stringify(rush)?.slice(0, 80));
const wantId = rush.customers.find((c) => !c.served)?.recipeId;
await evalJs(`window.__warteg.give('${wantId}', 1)`);
await sleep(800); // let the cook panel re-render with the new stock
const servedBefore = (await evalJs(`window.__warteg.state()`)).totalServed;
await evalJs(`(() => {
  const rows = [...document.querySelectorAll('#cookList .row')];
  const target = window.__warteg.rush().customers.find(c => !c.served);
  const recipeName = { 'nasi-goreng': 'Nasi Goreng Kampung', 'telur-balado': 'Telur Balado', 'tempe-orek': 'Tempe Orek', 'sayur-lodeh': 'Sayur Lodeh', 'ayam-goreng': 'Ayam Goreng', 'es-teh': 'Es Teh Manis', 'kopi-tubruk': 'Kopi Tubruk', 'mie-goreng': 'Mie Goreng', 'nasi-uduk': 'Nasi Uduk', 'sayur-asem': 'Sayur Asem', 'pecel-lele': 'Pecel Lele', 'tahu-bacem': 'Tahu Bacem', 'soto-ayam': 'Soto Ayam', 'gado-gado': 'Gado-Gado', 'ikan-bakar': 'Ikan Bakar', 'sambal-terasi': 'Sambal Terasi', 'bubur-ayam': 'Bubur Ayam', 'nasi-uduk-komplit': 'Nasi Uduk Komplit' }[target.recipeId];
  const row = rows.find(r => r.textContent.includes(recipeName));
  if (!row) return 'no-row';
  const btns = [...row.querySelectorAll('button')];
  const serve = btns.find(b => b.textContent === 'Sajikan');
  if (!serve) return 'no-btn';
  serve.click();
  return 'served';
})()`);
await sleep(400);
const servedAfter = (await evalJs(`window.__warteg.state()`)).totalServed;
check('serving a rush order through the UI works', servedAfter === servedBefore + 1, `${servedBefore} -> ${servedAfter}`);
await press('Escape', 'Escape');
await sleep(300);

// --- fishing at the bridge (real F + Space timing) ---
await evalJs(`window.__warteg.teleport(23, 29)`);
await sleep(300);
await press('f', 'KeyF');
await sleep(400);
check('fishing starts near the river', (await evalJs(`window.__warteg.fishing().active`)) === true);
let caught = false;
for (let i = 0; i < 120; i++) {
  const f = await evalJs(`(() => { const g = window.__warteg.fishing(); return g.active ? { pos: g.pos, lo: g.zoneAt - g.zoneW / 2, hi: g.zoneAt + g.zoneW / 2 } : null; })()`);
  if (!f) { caught = (await evalJs(`window.__warteg.state()`)).inventory.lele > 0; break; }
  if (f.pos > f.lo + 0.02 && f.pos < f.hi - 0.02) {
    await press(' ', 'Space');
    await sleep(300);
    const f2 = await evalJs(`window.__warteg.fishing().active`);
    if (!f2) { caught = true; break; }
  }
  await sleep(60);
}
check('fishing mini-game catches a lele', caught === true);
const lele = (await evalJs(`window.__warteg.state()`)).inventory.lele ?? 0;
check('lele lands in the inventory', lele >= 1, `lele=${lele}`);

// --- day end -> summary -> day 2 ---
await evalJs(`window.__warteg.setClock(239)`);
await waitFor(async () => (await evalJs(`window.__warteg.screen()`)) === 'summary', 10000);
check('day ends with a summary screen', true);
await evalJs(`document.getElementById('btnNextDay').click()`);
await sleep(500);
check('day 2 begins', (await evalJs(`window.__warteg.state()`)).day === 2);

// --- ending: day 3, high rep, clock to the end ---
await evalJs(`window.__warteg.setDayRep(3, 65); window.__warteg.setClock(239)`);
await waitFor(async () => (await evalJs(`window.__warteg.screen()`)) === 'over', 10000);
const endTitle = await evalJs(`document.getElementById('endTitle').textContent`);
check('high-rep ending is Warteg Legenda', endTitle.includes('LEGENDA'), endTitle);
await evalJs(`document.getElementById('btnAgain').click()`);
await sleep(500);
check('play again restarts at day 1', (await evalJs(`window.__warteg.state()`)).day === 1);

// --- save exists ---
await sleep(2000);
const saved = await evalJs(`!!localStorage.getItem('kampung-warteg-save-v1')`);
check('autosave wrote to localStorage', saved === true);

console.log('console errors:', errors.length, errors.join(' | ').slice(0, 400));
chrome.kill();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail || errors.length ? 1 : 0);
