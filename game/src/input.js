// Keyboard and mouse input. Keys are read as a held set each frame; single presses
// (enter car, punch, pause, weapon) are taken as edge-triggered actions.

export const ACTION_ENTER = 1;
export const ACTION_PUNCH = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;
export const ACTION_MUTE = 32;

const KEY_ACTIONS = {
  KeyE: ACTION_ENTER,
  KeyF: ACTION_PUNCH,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  const held = new Set();
  const queue = [];
  let mouseDown = false;
  let orbitDX = 0;
  let orbitDY = 0;
  let wheel = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) queue.push(action);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseDown(event) {
    if (event.target !== canvas) return;
    mouseDown = true;
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    queue.push(ACTION_SHOOT);
  }
  function onMouseUp() {
    mouseDown = false;
    dragging = false;
  }
  function onMouseMove(event) {
    if (!dragging) return;
    orbitDX += event.clientX - lastX;
    orbitDY += event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
  }
  function onWheel(event) {
    wheel += event.deltaY;
  }
  function onBlur() {
    held.clear();
    mouseDown = false;
    dragging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('blur', onBlur);

  return {
    // True while the key is held down.
    held(code) {
      return held.has(code);
    },
    // Forward/back/left/right as -1, 0 or 1, from WASD or the arrow keys.
    drive() {
      const f = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0)
        - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const s = (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0)
        - (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0);
      return { forward: f, steer: s };
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    handbrake() {
      return held.has('Space');
    },
    mouseDown() {
      return mouseDown;
    },
    // Mouse orbit drag since the last read, in pixels.
    takeOrbit() {
      const out = { dx: orbitDX, dy: orbitDY, wheel };
      orbitDX = 0;
      orbitDY = 0;
      wheel = 0;
      return out;
    },
    // Edge-triggered actions pressed since the last read.
    takeActions() {
      let out = 0;
      while (queue.length) out |= queue.shift();
      return out;
    },
  };
}
