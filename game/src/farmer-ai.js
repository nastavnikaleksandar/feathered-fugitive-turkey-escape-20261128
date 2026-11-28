// farmer-ai.js - Farmer Brisket's brain: patrol, chase with interception, and search the last
// seen spot. One job: decide the farmer's state and where he moves, so the chase reads clearly.
import { TUNE, WORLD } from './config.js';
import { makeRng, range } from './rng.js';
import { lineBlocked } from './world.js';
import { steerAndMove } from './entities.js';

const TAU = Math.PI * 2;

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return Math.abs(d);
}

export function attachFarmerBrain(farmer, seed) {
  farmer.rng = makeRng((seed ^ 0x51ab3c) >>> 0);
  farmer.loseTimer = 0;
  farmer.repathTimer = 0;
  return farmer;
}

function pickPatrolTarget(farmer, turkey) {
  const rng = farmer.rng;
  // Sometimes sweep near the turkey's side of the map so a camping turkey is not safe forever.
  if (rng() < 0.4) {
    farmer.patrolTarget.x = Math.max(120, Math.min(WORLD.w - 120, turkey.x + range(rng, -220, 220)));
    farmer.patrolTarget.y = Math.max(120, Math.min(WORLD.h - 200, turkey.y + range(rng, -260, 160)));
    return;
  }
  // Otherwise head north, toward the gate, to cut the escape off.
  const aheadY = Math.max(120, turkey.y - range(rng, 120, 520));
  farmer.patrolTarget.x = range(rng, 120, WORLD.w - 120);
  farmer.patrolTarget.y = Math.max(120, Math.min(WORLD.h - 200, aheadY));
}

function canSee(farmer, turkey, world) {
  if (turkey.hidden) return false;
  const dx = turkey.x - farmer.x;
  const dy = turkey.y - farmer.y;
  const dist = Math.hypot(dx, dy);
  if (dist > TUNE.sightRange) return false;
  if (dist < 86) return !lineBlocked(world, farmer.x, farmer.y, turkey.x, turkey.y);
  const facingAngle = Math.atan2(farmer.facing.y, farmer.facing.x);
  if (angDiff(angleTo(farmer.x, farmer.y, turkey.x, turkey.y), facingAngle) > TUNE.sightHalfAngle) return false;
  return !lineBlocked(world, farmer.x, farmer.y, turkey.x, turkey.y);
}

export function updateFarmer(farmer, turkey, world, dt, time, stage, hooks) {
  const speed = TUNE.farmerSpeed[stage];
  farmer.stateTime += dt;
  if (farmer.stun > 0) {
    farmer.stun -= dt;
    farmer.vx *= 0.8;
    farmer.vy *= 0.8;
    farmer.alert = Math.max(0, farmer.alert - dt);
    return;
  }

  const sees = canSee(farmer, turkey, world);
  const dist = Math.hypot(turkey.x - farmer.x, turkey.y - farmer.y);

  if (sees) {
    if (farmer.state !== 'chase') {
      farmer.state = 'chase';
      farmer.stateTime = 0;
      farmer.loseTimer = 0;
      if (hooks && hooks.onSpotted) hooks.onSpotted();
    }
    farmer.lastSeen.x = turkey.x;
    farmer.lastSeen.y = turkey.y;
    farmer.loseTimer = 0;
    // Intercept: aim where the turkey is going, not where it is.
    const lead = 0.26;
    const tx = turkey.x + turkey.vx * lead;
    const ty = turkey.y + turkey.vy * lead;
    steerAndMove(farmer, world, tx, ty, speed, TUNE.farmerAccel, dt);
    farmer.alert = Math.min(1, farmer.alert + dt * 2.4);
  } else {
    farmer.alert = Math.max(0, farmer.alert - dt * 0.8);
    if (farmer.state === 'chase') {
      farmer.loseTimer += dt;
      steerAndMove(farmer, world, farmer.lastSeen.x, farmer.lastSeen.y, speed, TUNE.farmerAccel, dt);
      if (farmer.loseTimer > TUNE.loseSightTime) {
        farmer.state = 'search';
        farmer.stateTime = 0;
        farmer.searchAngle = angleTo(farmer.x, farmer.y, farmer.lastSeen.x, farmer.lastSeen.y);
        if (hooks && hooks.onSearch) hooks.onSearch();
      }
    } else if (farmer.state === 'search') {
      const d = Math.hypot(farmer.lastSeen.x - farmer.x, farmer.lastSeen.y - farmer.y);
      if (d > 34 && farmer.stateTime < TUNE.searchTime * 0.6) {
        steerAndMove(farmer, world, farmer.lastSeen.x, farmer.lastSeen.y, speed * 0.9, TUNE.farmerAccel, dt);
      } else {
        // Sweep the area, turning to look around.
        farmer.searchAngle += dt * 2.2;
        farmer.vx *= 0.85;
        farmer.vy *= 0.85;
        farmer.facing.x = Math.cos(farmer.searchAngle);
        farmer.facing.y = Math.sin(farmer.searchAngle);
        farmer.x += Math.cos(farmer.searchAngle) * speed * 0.25 * dt;
        farmer.y += Math.sin(farmer.searchAngle) * speed * 0.25 * dt;
        if (farmer.stateTime > TUNE.searchTime) {
          farmer.state = 'patrol';
          farmer.stateTime = 0;
          pickPatrolTarget(farmer, turkey);
          if (hooks && hooks.onPatrol) hooks.onPatrol();
        }
      }
    } else {
      // Patrol toward a target that keeps him between the turkey and the gate.
      const d = Math.hypot(farmer.patrolTarget.x - farmer.x, farmer.patrolTarget.y - farmer.y);
      if (d < 40 || farmer.stateTime > 6) {
        pickPatrolTarget(farmer, turkey);
        farmer.stateTime = 0;
      }
      steerAndMove(farmer, world, farmer.patrolTarget.x, farmer.patrolTarget.y, speed * 0.55, TUNE.farmerAccel, dt);
    }
  }

  // Keep a readable proximity value even when not actively chasing.
  const prox = turkey.hidden ? 0 : Math.max(0, 1 - dist / TUNE.sightRange);
  farmer.proximity = Math.max(farmer.alert, prox * 0.7);
  farmer.step += Math.hypot(farmer.vx, farmer.vy) * dt * 0.05;
}