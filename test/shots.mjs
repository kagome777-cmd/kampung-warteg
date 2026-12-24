// Take Kampung Warteg's 4 dossier screenshots in headless Chrome via CDP.
// Loads each ?shot= scene from file:// (with --allow-file-access-from-files
// so ES modules load), waits for window.__shotReady, captures a 1280x720 JPEG.
//
//   node test/shots.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
const CHROME = '/opt/meta-chromium/chrome';
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// file:// + --allow-file-access-from-files: ES modules load from file://
// (plain file:// blocks module scripts; localhost HTTP is blocked by this
// Chromium's Local Network Access checks). This matches the Dec 13 runs.
const GAME_URL = 'file://' + join(ROOT, 'game', 'index.html');

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  `--hatch-webgl-allowed-domains-file=${POLICY}`,
  `--hatch-webgl-allowed-domains-sha256=${POLICY_SHA}`,
  '--allow-file-access-from-files',
  '--user-data-dir=/tmp/chrome-warteg-shots',
  '--remote-debugging-port=9226', '--window-size=1280,720', 'about:blank',
], { stdio: 'pipe' });

const errors = [];
const failedReqs = [];
const extReqs = [];
let wsUrl = null;
for (let i = 0; i < 30 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9226/json/list')).json();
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
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push('console.error: ' + JSON.stringify(m.params.args).slice(0, 300));
  }
  if (m.method === 'Network.loadingFailed') failedReqs.push(m.params.errorText);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
    failedReqs.push(m.params.response.status + ' ' + m.params.response.url);
  }
  if (m.method === 'Network.requestWillBeSent') {
    const u = m.params.request.url;
    if (/^(https?|wss?):/.test(u) && !u.startsWith('http://127.0.0.1')) extReqs.push(u);
  }
});
const evalJs = async (expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};

await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.send('Network.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

let ok = true;
for (const shot of SHOTS) {
  await cdp.send('Page.navigate', { url: GAME_URL + shot.query });
  await sleep(1500);
  let ready = false;
  for (let i = 0; i < 20; i++) {
    ready = await evalJs(`window.__shotReady === true`);
    if (ready) break;
    await sleep(300);
  }
  if (!ready) { console.error(`shot ${shot.name}: __shotReady never set`); ok = false; continue; }
  const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  const buf = Buffer.from(r.data, 'base64');
  const path = join(ROOT, 'screenshots', shot.name);
  writeFileSync(path, buf);
  console.log(`shot ${shot.name}: ${buf.length} bytes (max 262144) ${buf.length <= 262144 ? 'OK' : 'TOO BIG'}`);
  if (buf.length > 262144) ok = false;
}

console.log('console errors:', errors.length, errors.join(' | ').slice(0, 500));
console.log('failed requests:', failedReqs.length, failedReqs.join('; '));
console.log('external requests:', extReqs.length, extReqs.join('; '));
chrome.kill();
process.exit(ok && errors.length === 0 && failedReqs.length === 0 && extReqs.length === 0 ? 0 : 1);
