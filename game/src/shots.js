// shots.js - stage the game's own renderer into the four screenshot states (?demo=title|farmyard|
// kitchen|escaped) and provide the autopilot that plays the staged scenes forward. One job: turn a
// demo name into a genuine, already-simulated frame of the real game.
import { WORLD, VIEW } from './config.js';
import { gateReached } from './world.js';

const STEP = 1 / 60;

// A simple steering pilot: head for the gate, avoid the farmer, active hazards and nearby solids.
export function autopilot(game) {
  const t = game.turkey;
  const f = game.farmer;
  const w = game.world;
  let dx = w.gate.x + w.gate.w / 2 - t.x;
  let dy = w.gate.y + 30 - t.y;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  let rx = 0;
  let ry = 0;

  const fdx = t.x - f.x;
  const fdy = t.y - f.y;
  const fd = Math.hypot(fdx, fdy) || 1;
  if (fd < 180) {
    const s = (180 - fd) / 180;
    rx += (fdx / fd) * s * 1.7;
    ry += (fdy / fd) * s * 1.7;
  }

  for (const h of w.hazards) {
    if (!h.active) continue;
    let hx;
    let hy;
    let hr = 92;
    if (h.type === 'knife') {
      hx = h.cx;
      hy = h.cy;
    } else if (h.type === 'pitchfork') {
      hx = h.tipX;
      hy = h.tipY;
    } else if (h.rect) {
      hx = h.rect.x + h.rect.w / 2;
      hy = h.rect.y + h.rect.h / 2;
      hr = Math.max(h.rect.w, h.rect.h) / 2 + 26;
    } else continue;
    const vx = t.x - hx;
    const vy = t.y - hy;
    const vd = Math.hypot(vx, vy) || 1;
    if (vd < hr) {
      const s = (hr - vd) / hr;
      rx += (vx / vd) * s * 2.1;
      ry += (vy / vd) * s * 2.1;
    }
  }

  for (const z of w.slowZones) {
    const cx = Math.max(z.x, Math.min(t.x, z.x + z.w));
    const cy = Math.max(z.y, Math.min(t.y, z.y + z.h));
    const vx = t.x - cx;
    const vy = t.y - cy;
    const vd = Math.hypot(vx, vy) || 1;
    if (vd < 40) {
      const s = (40 - vd) / 40;
      rx += (vx / vd) * s * 1.2;
      ry += (vy / vd) * s * 1.2;
    }
  }

  for (const s of w.solids) {
    if (s.kind === 'gate') continue;
    const cx = Math.max(s.x, Math.min(t.x, s.x + s.w));
    const cy = Math.max(s.y, Math.min(t.y, s.y + s.h));
    const vx = t.x - cx;
    const vy = t.y - cy;
    const vd = Math.hypot(vx, vy) || 1;
    if (vd < 48) {
      const s2 = (48 - vd) / 48;
      rx += (vx / vd) * s2 * 1.5;
      ry += (vy / vd) * s2 * 1.5;
    }
  }

  const mx = dx + rx;
  const my = dy + ry;
  const ax = mx > 0.28 ? 1 : mx < -0.28 ? -1 : 0;
  const ay = my > 0.28 ? 1 : my < -0.28 ? -1 : 0;
  const dash = fd < 150 && t.dashCd <= 0 && (ax !== 0 || ay !== 0);
  return { ax, ay, dash, hide: false };
}

function runFor(game, seconds) {
  const steps = Math.floor(seconds / STEP);
  const startStage = game.stage;
  for (let i = 0; i < steps; i += 1) {
    if (game.screen !== 'playing') break;
    game.step(STEP, autopilot(game));
    if (game.stage !== startStage && game.screen !== 'playing') break;
  }
}

export function createShot(name, game) {
  const w = game.world;
  if (name === 'title') {
    game.screen = 'title';
    return;
  }

  if (name === 'kitchen') {
    // Drop the turkey into the kitchen with the farmer on its heels, framed so the oven
    // banks and a swinging carving knife are both on screen.
    game.turkey.x = WORLD.w / 2;
    game.turkey.y = 720;
    game.turkey.vx = 0;
    game.turkey.vy = 0;
    game.farmer.x = WORLD.w / 2 + 30;
    game.farmer.y = 840;
    game.farmer.state = 'chase';
    game.farmer.lastSeen = { x: game.turkey.x, y: game.turkey.y };
    game.stage = 2;
    game.minY = game.turkey.y;
    game.baseScore = 900;
    game.corn = 9;
    game.golden = 1;
    game.snapCamera();
    game.screen = 'playing';
    runFor(game, 0.7);
    return;
  }

  if (name === 'escaped') {
    game.baseScore = 1500;
    game.corn = 16;
    game.golden = 3;
    game.minY = w.gate.y + 60;
    game.turkey.x = w.gate.x + w.gate.w / 2;
    game.turkey.y = w.gate.y + w.gate.h + 26;
    game.turkey.vx = 0;
    game.turkey.vy = 0;
    game.farmer.x = WORLD.w / 2;
    game.farmer.y = w.gate.y + 320;
    game.snapCamera();
    game.screen = 'playing';
    for (let i = 0; i < 90 && game.screen === 'playing'; i += 1) {
      game.step(STEP, { ax: 0, ay: -1, dash: false, hide: false });
      if (gateReached(w, game.turkey)) break;
    }
    if (game.screen === 'playing') game.endRun(true, '');
    return;
  }

  // Default: farmyard. Farmer on the turkey's heels from behind so the pursuit reads at a glance.
  game.turkey.x = WORLD.w / 2;
  game.turkey.y = WORLD.startY;
  game.farmer.x = WORLD.w / 2 + 24;
  game.farmer.y = Math.min(WORLD.h - 60, game.turkey.y + 95);
  game.farmer.state = 'chase';
  game.farmer.facing = { x: 0, y: -1 };
  game.farmer.lastSeen = { x: game.turkey.x, y: game.turkey.y };
  game.snapCamera();
  game.screen = 'playing';
  runFor(game, 1.0);
}