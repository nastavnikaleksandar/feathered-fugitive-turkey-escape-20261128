// input.js - keyboard and pointer input, edge-triggered actions.
// One job: turn raw browser events into a small state the game loop reads each frame.
import { VIEW } from './config.js';

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set(); // cleared each frame after being read
  const pointer = { x: VIEW.w / 2, y: VIEW.h / 2, clicked: false };

  const MOVE_KEYS = new Set([
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    'w', 'a', 's', 'd', ' ',
  ]);

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (MOVE_KEYS.has(key) || key === 'shift' || key === 'e' || key === 'm' || key === 'enter') {
      event.preventDefault();
    }
    if (!down.has(key)) pressed.add(key);
    down.add(key);
  }
  function onKeyUp(event) {
    down.delete(event.key.toLowerCase());
  }
  function onMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * VIEW.w;
    pointer.y = ((event.clientY - rect.top) / rect.height) * VIEW.h;
  }
  function onDown(event) {
    pointer.clicked = true;
    onMove(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onDown);

  return {
    pointer,
    isDown(...keys) {
      return keys.some((k) => down.has(k));
    },
    wasPressed(...keys) {
      return keys.some((k) => pressed.has(k));
    },
    axis() {
      let x = 0;
      let y = 0;
      if (down.has('arrowleft') || down.has('a')) x -= 1;
      if (down.has('arrowright') || down.has('d')) x += 1;
      if (down.has('arrowup') || down.has('w')) y -= 1;
      if (down.has('arrowdown') || down.has('s')) y += 1;
      return { x, y };
    },
    endFrame() {
      pressed.clear();
      pointer.clicked = false;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('mousedown', onDown);
    },
  };
}