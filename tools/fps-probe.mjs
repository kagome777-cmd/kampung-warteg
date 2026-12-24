// Frame-time probe: loads the game, starts a new game, and measures how
// many rAF frames run per second + the average draw cost.
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = '/opt/meta-chromium/chrome';
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GAME_URL = 'file://' + join(ROOT, 'game', 'index.html') + '?seed=7';

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--hatch-webgl-allowed-domains-file=${POLICY}`,
  `--hatch-webgl-allowed-domains-sha256=${POLICY_SHA}`,
  '--allow-file-access-from-files',
  '--user-data-dir=/tmp/chrome-warteg-fps', '--remote-debugging-port=9228',
  '--window-size=1280,720', 'about:blank',
], { stdio: 'pipe' });

let wsUrl = null;
for (let i = 0; i < 30 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9228/json/list')).json();
    const page = list.find((t) => t.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(500);
}
if (!wsUrl) { console.error('Chrome did not start'); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), 10000);
  ws.onopen = () => { clearTimeout(t); resolve(); };
  ws.onerror = () => { clearTimeout(t); reject(new Error('ws error')); };
});
let id = 0;
const pending = new Map();
const cdp = {
  send(method, params = {}) {
    return new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  },
};
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id).res(msg.result); pending.delete(msg.id); }
};
await cdp.send('Page.enable');
await cdp.send('Page.navigate', { url: GAME_URL });
await sleep(2500);
async function evalJs(expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r?.result?.value;
}
// Start a new game (title screen -> play).
await evalJs(`document.getElementById('btnNew').click()`);
await sleep(1000);
// Measure rAF rate over 4 seconds.
const fps = await evalJs(`new Promise((res) => {
  let n = 0;
  const t0 = performance.now();
  function tick() { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(tick); else res(n / 4); }
  requestAnimationFrame(tick);
})`);
console.log('rAF frames/sec:', fps);
// Measure a single draw() cost by timing 20 draws via the game loop hook.
const fpsInfo = await evalJs(`window.__wartegFps || null`);
console.log('draw cmds/frame:', fpsInfo);
chrome.kill();
process.exit(0);
