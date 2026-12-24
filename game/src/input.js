// Keyboard + mouse input: held keys as a direction vector, plus one-shot
// actions (confirm, cancel, interact, bike, fish) the loop consumes each frame.
export const ACTION_CONFIRM = 1;
export const ACTION_CANCEL = 2;
export const ACTION_INTERACT = 4;
export const ACTION_BIKE = 8;
export const ACTION_FISH = 16;
export const ACTION_PAUSE = 32;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  Escape: ACTION_CANCEL,
  e: ACTION_INTERACT,
  E: ACTION_INTERACT,
  m: ACTION_BIKE,
  M: ACTION_BIKE,
  f: ACTION_FISH,
  F: ACTION_FISH,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
};

const KEY_DIRS = {
  ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
  ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
  ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let click = null;

  function onKeyDown(ev) {
    if (KEY_DIRS[ev.key]) {
      held.add(ev.key);
      ev.preventDefault();
    }
    if (KEY_ACTIONS[ev.key] !== undefined) {
      queued |= KEY_ACTIONS[ev.key];
      if (ev.key === ' ') ev.preventDefault();
    }
  }
  function onKeyUp(ev) {
    held.delete(ev.key);
  }
  function onMouseDown(ev) {
    const rect = canvas.getBoundingClientRect();
    click = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    direction() {
      let x = 0;
      let y = 0;
      for (const k of held) {
        const d = KEY_DIRS[k];
        if (d) { x += d[0]; y += d[1]; }
      }
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    takeActions() {
      const a = queued;
      queued = 0;
      return a;
    },
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}
