// EMBER CUP — Dawn Derby. Keyboard and mouse input. The world reads a plain
// object each step ({up, down, left, right, shootQueued, ...}) so the headless
// self-check and the screenshot autopilot can drive the same world without a
// browser. In the browser, createBrowserInput wires the real devices to that
// same shape, and takeActions drains one-shot actions (confirm, pause, mute,
// restart) so a held key fires once per press.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

/** The neutral input state: no keys, no buttons, mouse off-screen. */
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    shootQueued: false,
    passQueued: false,
    mouseX: -1,
    mouseY: -1,
    clickX: -1,
    clickY: -1,
    clicked: false,
    actions: 0,
  };
}

/**
 * Wire keyboard + mouse on `canvas` into a fresh input state.
 * Returns { input, takeActions }.
 */
export function createBrowserInput(canvas) {
  const input = createInput();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') {
      if (event.code === 'Space') input.shootQueued = true;
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyX') input.passQueued = true;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
      // Movement keys are read live below; fall through.
    } else return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  });

  function readKeys() {
    // Held keys are polled each frame through a live key set.
    return keys;
  }
  const keys = new Set();
  window.addEventListener('keydown', (event) => keys.add(event.code));
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    input.mouseX = -1;
    input.mouseY = -1;
  });

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (event) => {
    trackMouse(event);
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
    input.clicked = true;
    if (event.button === 0) actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    const t = event.touches[0];
    trackMouse(t);
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
    input.clicked = true;
    actions |= ACTION_CONFIRM;
  }, { passive: false });

  return {
    input,
    readKeys,
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
  };
}

/** Fill the held-direction fields of `input` from a live key set. */
export function pollDirections(input, keys) {
  input.up = keys.has('ArrowUp') || keys.has('KeyW');
  input.down = keys.has('ArrowDown') || keys.has('KeyS');
  input.left = keys.has('ArrowLeft') || keys.has('KeyA');
  input.right = keys.has('ArrowRight') || keys.has('KeyD');
}
