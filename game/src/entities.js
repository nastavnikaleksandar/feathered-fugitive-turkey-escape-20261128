// entities.js - the turkey and the farmer as moving circles, plus corn pickups.
// One job: create them, steer them, integrate their motion against the world, and collect corn.
import { TUNE } from './config.js';
import { collideCircle } from './world.js';

export function createTurkey(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    radius: TUNE.turkeyRadius,
    facing: { x: 0, y: -1 },
    dashTime: 0,
    dashCd: 0,
    invuln: 0,
    hidden: false,
    hideSpot: null,
    waddle: 0,
    moving: false,
    squash: 0,
  };
}

export function createFarmer(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    radius: TUNE.farmerRadius,
    facing: { x: 0, y: -1 },
    state: 'patrol',
    stateTime: 0,
    lastSeen: { x, y },
    stun: 0,
    searchAngle: 0,
    patrolTarget: { x, y },
    alert: 0,
    step: 0,
  };
}

// Approach a target velocity and integrate position with world collision.
export function steerAndMove(ent, world, tx, ty, speed, accel, dt) {
  const dx = tx - ent.x;
  const dy = ty - ent.y;
  const d = Math.hypot(dx, dy) || 1;
  const desiredX = (dx / d) * speed;
  const desiredY = (dy / d) * speed;
  ent.vx += clamp(desiredX - ent.vx, -accel * dt, accel * dt);
  ent.vy += clamp(desiredY - ent.vy, -accel * dt, accel * dt);
  integrate(ent, world, dt);
  if (Math.hypot(ent.vx, ent.vy) > 8) {
    ent.facing.x = ent.vx;
    ent.facing.y = ent.vy;
    const fl = Math.hypot(ent.facing.x, ent.facing.y) || 1;
    ent.facing.x /= fl;
    ent.facing.y /= fl;
  }
}

// Move by velocity, bouncing off solids; damps velocity on contact so nobody sticks.
export function integrate(ent, world, dt) {
  ent.x += ent.vx * dt;
  ent.y += ent.vy * dt;
  const touched = collideCircle(world, ent);
  if (touched) {
    ent.vx *= 0.55;
    ent.vy *= 0.55;
  }
}

// Apply friction when there is no input (used by the turkey when idle).
export function applyFriction(ent, friction, dt) {
  const damp = Math.max(0, 1 - friction * dt);
  ent.vx *= damp;
  ent.vy *= damp;
}

// Mark and return any corn the turkey is touching this frame.
export function collectCorn(turkey, world) {
  const got = [];
  if (turkey.hidden) return got;
  for (const c of world.corn) {
    if (c.taken) continue;
    if (Math.hypot(c.x - turkey.x, c.y - turkey.y) < turkey.radius + c.r + 4) {
      c.taken = true;
      got.push(c);
    }
  }
  return got;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}