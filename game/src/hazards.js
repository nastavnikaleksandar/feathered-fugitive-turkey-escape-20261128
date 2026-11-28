// hazards.js - the stage dangers: swinging pitchfork, falling grain chute, timed oven heat
// bursts and the moving carving knife. One job: advance each hazard's cycle and test the turkey.
import { TUNE } from './config.js';

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  return Math.hypot(px - cx, py - cy);
}

export function updateHazards(world, time) {
  for (const h of world.hazards) {
    if (h.type === 'pitchfork') {
      h.angle = Math.sin(time * h.speed + h.phase) * 1.15;
      h.tipX = h.x + Math.cos(h.angle) * h.len;
      h.tipY = h.y + Math.sin(h.angle) * h.len + 6;
      h.active = true;
      h.telegraph = 0.5 + 0.5 * Math.abs(Math.cos(time * h.speed + h.phase));
    } else if (h.type === 'chute') {
      const cycle = ((time + h.phase) % h.period) / h.period;
      h.charge = cycle < 0.55 ? cycle / 0.55 : cycle < 0.8 ? 1 : 0;
      h.active = cycle >= 0.55 && cycle < 0.82;
      h.rect = { x: h.x - h.w / 2, y: h.y, w: h.w, h: 230 };
      h.telegraph = h.charge;
    } else if (h.type === 'oven') {
      const cycle = ((time + h.phase) % h.period) / h.period;
      h.charge = cycle < 0.6 ? cycle / 0.6 : cycle < 0.82 ? 1 : 0;
      h.active = cycle >= 0.6 && cycle < 0.84;
      const reach = 96;
      h.rect = h.dir > 0
        ? { x: h.x + h.w, y: h.y + 6, w: reach, h: h.h - 12 }
        : { x: h.x - reach, y: h.y + 6, w: reach, h: h.h - 12 };
      h.telegraph = h.charge;
    } else if (h.type === 'knife') {
      const s = Math.sin(time * h.speed + h.phase) * h.range;
      h.cx = h.vertical ? h.x : h.x + s;
      h.cy = h.vertical ? h.y + s : h.y;
      h.angle = h.vertical ? Math.PI / 2 : 0;
      h.active = true;
      h.telegraph = 0.4;
    }
  }
}

function circleRect(cx, cy, r, rc) {
  const nx = Math.max(rc.x, Math.min(cx, rc.x + rc.w));
  const ny = Math.max(rc.y, Math.min(cy, rc.y + rc.h));
  return Math.hypot(cx - nx, cy - ny) < r;
}

// True when the turkey (ent) is being hurt by hazard h right now.
export function hazardHits(h, ent) {
  if (!h.active) return false;
  const r = ent.radius;
  if (h.type === 'pitchfork') {
    return segDist(ent.x, ent.y, h.x, h.y, h.tipX, h.tipY) < r + 12;
  }
  if (h.type === 'knife') {
    return Math.hypot(ent.x - h.cx, ent.y - h.cy) < r + 20;
  }
  if (h.type === 'chute' || h.type === 'oven') {
    return circleRect(ent.x, ent.y, r, h.rect);
  }
  return false;
}

export { segDist, TUNE };