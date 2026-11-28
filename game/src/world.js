// world.js - build a seeded farm-to-kitchen level and answer geometry questions.
// One job: own the level layout (solids, slow zones, corn, hazards, hide spots, gate) and the
// collision / line-of-sight helpers the entities and the farmer AI use.
import { WORLD, STAGE, STAGE_CFG, STAGE_TOP, STAGE_BOTTOM, TUNE } from './config.js';
import { makeRng, range, pick, chance } from './rng.js';

export function stageAt(y) {
  if (y >= STAGE_TOP[STAGE.FARM]) return STAGE.FARM;
  if (y >= STAGE_TOP[STAGE.BARN]) return STAGE.BARN;
  return STAGE.KITCHEN;
}

function rect(x, y, w, h, extra) {
  return Object.assign({ x, y, w, h }, extra || {});
}

function overlapsSolids(solids, x, y, w, h, pad) {
  const p = pad || 0;
  for (const s of solids) {
    if (x < s.x + s.w + p && x + w + p > s.x && y < s.y + s.h + p && y + h + p > s.y) return true;
  }
  return false;
}

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const solids = [];
  const slowZones = [];
  const corn = [];
  const hazards = [];
  const hideSpots = [];

  // Outer boundary walls (the turkey is fenced in on three sides; the gate is the way out north).
  solids.push(rect(0, 0, 34, WORLD.h, { kind: 'wall' }));
  solids.push(rect(WORLD.w - 34, 0, 34, WORLD.h, { kind: 'wall' }));
  solids.push(rect(0, 0, WORLD.w, 40, { kind: 'wall' }));
  solids.push(rect(0, WORLD.h - 30, WORLD.w, 30, { kind: 'wall' }));

  const gate = rect(WORLD.w / 2 - 110, 40, 220, 90, { kind: 'gate' });

  for (let stage = 0; stage < 3; stage += 1) {
    const cfg = STAGE_CFG[stage];
    const top = STAGE_TOP[stage] + 70;
    const bottom = STAGE_BOTTOM[stage] - 70;
    const bandH = bottom - top;

    // Interior blocks: crates, bales, counters. Kept clear of the gate column and the start.
    let placed = 0;
    let guard = 0;
    while (placed < cfg.solids && guard < 400) {
      guard += 1;
      const w = range(rng, 64, 176);
      const h = range(rng, 44, 120);
      const x = range(rng, 60, WORLD.w - 60 - w);
      const y = range(rng, top, bottom - h);
      if (stage === STAGE.KITCHEN && y < 260 && x + w > WORLD.w / 2 - 150 && x < WORLD.w / 2 + 150) continue;
      if (y > WORLD.startY - 220) continue; // keep the spawn pocket open
      if (x + w > WORLD.w / 2 - 58 && x < WORLD.w / 2 + 58) continue; // keep a central escape corridor open
      if (overlapsSolids(solids, x, y, w, h, 46)) continue;
      const kind = stage === STAGE.FARM ? pick(rng, ['crate', 'bale', 'trough'])
        : stage === STAGE.BARN ? pick(rng, ['crate', 'beam', 'bale'])
          : pick(rng, ['counter', 'stove', 'block']);
      solids.push(rect(x, y, w, h, { kind, stage }));
      placed += 1;
    }

    // Hay bales double as hiding spots (press E beside one).
    let hay = 0;
    guard = 0;
    while (hay < cfg.hay && guard < 300) {
      guard += 1;
      const w = range(rng, 58, 84);
      const h = range(rng, 40, 54);
      const x = range(rng, 70, WORLD.w - 70 - w);
      const y = range(rng, top, bottom - h);
      if (y > WORLD.startY - 200) continue;
      if (x + w > WORLD.w / 2 - 40 && x < WORLD.w / 2 + 40) continue;
      if (overlapsSolids(solids, x, y, w, h, 40)) continue;
      const bale = rect(x, y, w, h, { kind: 'hay', stage, hide: true });
      solids.push(bale);
      hideSpots.push(bale);
      hay += 1;
    }

    // Farmyard only: puddles and tractor ruts that slow the turkey.
    for (let i = 0; i < cfg.puddles; i += 1) {
      const w = range(rng, 70, 130);
      const h = range(rng, 40, 70);
      const x = range(rng, 60, WORLD.w - 60 - w);
      const y = range(rng, top, bottom - h);
      if (overlapsSolids(solids, x, y, w, h, 20)) continue;
      slowZones.push(rect(x, y, w, h, { kind: 'puddle', factor: 0.55, stage }));
    }
    for (let i = 0; i < cfg.ruts; i += 1) {
      const w = range(rng, 90, 150);
      const h = range(rng, 26, 40);
      const x = range(rng, 60, WORLD.w - 60 - w);
      const y = range(rng, top, bottom - h);
      if (overlapsSolids(solids, x, y, w, h, 20)) continue;
      slowZones.push(rect(x, y, w, h, { kind: 'rut', factor: 0.68, stage }));
    }

    // Fence gates in the farmyard: short walls with a wide central gap to slip through.
    if (stage === STAGE.FARM) {
      for (let i = 0; i < 2; i += 1) {
        const y = range(rng, top + 120, bottom - 160);
        const gapW = 210;
        const gapX = WORLD.w / 2 - gapW / 2 + range(rng, -30, 30);
        solids.push(rect(40, y, gapX - 40, 22, { kind: 'fence', stage }));
        solids.push(rect(gapX + gapW, y, WORLD.w - 40 - (gapX + gapW), 22, { kind: 'fence', stage }));
      }
    }

    // Corn scattered through the stage.
    let c = 0;
    guard = 0;
    while (c < cfg.corn && guard < 500) {
      guard += 1;
      const x = range(rng, 70, WORLD.w - 70);
      const y = range(rng, top, bottom);
      if (overlapsSolids(solids, x - 10, y - 10, 20, 20, 12)) continue;
      const golden = chance(rng, 0.12);
      corn.push({ x, y, r: golden ? 12 : 9, golden, taken: false, bob: rng() * Math.PI * 2, stage });
      c += 1;
    }

    // Stage hazards.
    if (stage === STAGE.BARN) {
      for (let i = 0; i < cfg.hazards; i += 1) {
        if (i % 2 === 0) {
          hazards.push({ type: 'pitchfork', x: range(rng, 180, WORLD.w - 180), y: range(rng, top + 80, bottom - 80), len: range(rng, 70, 100), phase: rng() * Math.PI * 2, speed: range(rng, 1.1, 1.6), stage });
        } else {
          hazards.push({ type: 'chute', x: range(rng, 140, WORLD.w - 140), y: range(rng, top + 40, bottom - 200), w: 60, period: range(rng, 2.6, 3.6), phase: rng() * 3, stage });
        }
      }
    } else if (stage === STAGE.KITCHEN) {
      for (let i = 0; i < cfg.hazards; i += 1) {
        if (i % 2 === 0) {
          const left = i % 4 === 0;
          hazards.push({ type: 'oven', x: left ? 40 : WORLD.w - 120, y: range(rng, top + 60, bottom - 120), w: 80, h: 70, dir: left ? 1 : -1, period: range(rng, 2.4, 3.2), phase: rng() * 3, stage });
        } else {
          hazards.push({ type: 'knife', y: range(rng, top + 80, bottom - 80), x: range(rng, 200, WORLD.w - 200), range: range(rng, 150, 230), speed: range(rng, 0.9, 1.4), phase: rng() * Math.PI * 2, vertical: chance(rng, 0.5), stage });
        }
      }
    }
  }

  return { seed, solids, slowZones, corn, hazards, hideSpots, gate, rng };
}

// Push a circle entity out of every solid it overlaps; returns true if it touched anything.
export function collideCircle(world, ent) {
  let touched = false;
  const r = ent.radius;
  for (let iter = 0; iter < 2; iter += 1) {
    for (const s of world.solids) {
      const cx = Math.max(s.x, Math.min(ent.x, s.x + s.w));
      const cy = Math.max(s.y, Math.min(ent.y, s.y + s.h));
      let dx = ent.x - cx;
      let dy = ent.y - cy;
      let dist = Math.hypot(dx, dy);
      if (dist < r) {
        touched = true;
        if (dist === 0) {
          // Centre is inside the rect: push out along the shallowest axis.
          const left = ent.x - s.x;
          const right = s.x + s.w - ent.x;
          const top = ent.y - s.y;
          const bottom = s.y + s.h - ent.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) ent.x = s.x - r;
          else if (m === right) ent.x = s.x + s.w + r;
          else if (m === top) ent.y = s.y - r;
          else ent.y = s.y + s.h + r;
        } else {
          dx /= dist;
          dy /= dist;
          ent.x = cx + dx * r;
          ent.y = cy + dy * r;
        }
      }
    }
  }
  ent.x = Math.max(r + 34, Math.min(WORLD.w - 34 - r, ent.x));
  ent.y = Math.max(r + 40, Math.min(WORLD.h - 30 - r, ent.y));
  return touched;
}

export function slowFactorAt(world, x, y) {
  let factor = 1;
  for (const z of world.slowZones) {
    if (x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h) factor = Math.min(factor, z.factor);
  }
  return factor;
}

export function hideSpotNear(world, x, y) {
  let best = null;
  let bestD = 46;
  for (const h of world.hideSpots) {
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    const d = Math.hypot(cx - x, cy - y);
    if (d < bestD + Math.max(h.w, h.h) / 2) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

// True when the straight line from (x1,y1) to (x2,y2) is interrupted by a solid (sight blocked).
export function lineBlocked(world, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.floor(dist / 14));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    for (const s of world.solids) {
      if (s.kind === 'gate') continue;
      if (px > s.x && px < s.x + s.w && py > s.y && py < s.y + s.h) return true;
    }
  }
  return false;
}

export function gateReached(world, ent) {
  const g = world.gate;
  return ent.y - ent.radius <= g.y + g.h && ent.x > g.x - 20 && ent.x < g.x + g.w + 20;
}

export { TUNE };