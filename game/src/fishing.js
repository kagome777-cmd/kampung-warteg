// The fishing mini-game at Jembatan Sungai. A marker sweeps a bar; press
// SPACE (or click) inside the green catch zone to hook the fish. Three fish
// kinds, each with its own zone width and tug speed. Pure logic — render.js
// draws the bar, main.js wires the input.
export const FISH = {
  lele: { name: 'Lele', zone: 0.22, speed: 1.6, value: 'lele' },
  nila: { name: 'Nila', zone: 0.16, speed: 2.2, value: 'lele' },
  mujair: { name: 'Mujair', zone: 0.28, speed: 1.2, value: 'lele' },
};

export function createFishing() {
  return { active: false, fish: null, pos: 0, dir: 1, zoneAt: 0.5, zoneW: 0.2, tries: 0, result: null };
}

/** Start a round. rodBonus widens the catch zone (Joran Bambu Karso). */
export function startFishing(fishing, fishKind, rodBonus) {
  const fish = FISH[fishKind] || FISH.lele;
  const w = Math.min(0.45, fish.zone + (rodBonus ? 0.08 : 0));
  fishing.active = true;
  fishing.fish = fish;
  fishing.pos = 0;
  fishing.dir = 1;
  fishing.zoneW = w;
  fishing.zoneAt = 0.25 + Math.random() * 0.5;
  fishing.tries = 0;
  fishing.result = null;
  return fish;
}

export function stepFishing(fishing, dt) {
  if (!fishing.active) return;
  fishing.pos += fishing.dir * fishing.fish.speed * dt;
  if (fishing.pos > 1) { fishing.pos = 1; fishing.dir = -1; }
  if (fishing.pos < 0) { fishing.pos = 0; fishing.dir = 1; }
}

/** The player tries to hook the fish now. Returns 'catch' | 'miss' | null. */
export function tryCatch(fishing) {
  if (!fishing.active) return null;
  fishing.tries += 1;
  const lo = fishing.zoneAt - fishing.zoneW / 2;
  const hi = fishing.zoneAt + fishing.zoneW / 2;
  if (fishing.pos >= lo && fishing.pos <= hi) {
    fishing.active = false;
    fishing.result = 'catch';
    return 'catch';
  }
  if (fishing.tries >= 3) {
    fishing.active = false;
    fishing.result = 'miss';
    return 'miss';
  }
  // A miss nudges the zone elsewhere so the player must re-aim.
  fishing.zoneAt = 0.2 + Math.random() * 0.6;
  return 'again';
}
