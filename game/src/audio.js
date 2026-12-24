// Procedural sound: tiny WebAudio bleeps, no audio files. Everything is
// guarded so a muted or headless browser never throws.
export function createAudio() {
  let ctx = null;
  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }
  function tone(freq, dur, type, vol, when = 0) {
    const c = ensure();
    if (!c) return;
    try {
      if (c.state === 'suspended') void c.resume();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, c.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + dur);
      o.connect(g).connect(c.destination);
      o.start(c.currentTime + when);
      o.stop(c.currentTime + when + dur + 0.02);
    } catch { /* silent */ }
  }
  return {
    click() { tone(660, 0.07, 'square', 0.05); },
    coin() { tone(880, 0.09, 'sine', 0.09); tone(1318, 0.14, 'sine', 0.07, 0.08); },
    cook() { tone(392, 0.12, 'triangle', 0.08); tone(523, 0.12, 'triangle', 0.08, 0.1); },
    splash() { tone(220, 0.25, 'sine', 0.1); tone(165, 0.3, 'sine', 0.08, 0.1); },
    catchFish() { tone(523, 0.1, 'sine', 0.09); tone(659, 0.1, 'sine', 0.09, 0.09); tone(784, 0.2, 'sine', 0.09, 0.18); },
    bell() { tone(1046, 0.3, 'sine', 0.08); tone(784, 0.4, 'sine', 0.06, 0.15); },
    pop() { tone(1200, 0.06, 'square', 0.04); },
    festival() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, i * 0.12));
    },
  };
}
