// particles.js - lightweight particle pool and screen-shake state.
// One job: spawn, step and draw the little bits of feedback (feathers, dust, sparks, heat).
import { COLORS } from './config.js';

export function createParticles() {
  const items = [];
  const shake = { mag: 0, decay: 0 };

  function spawn(spec) {
    items.push({
      x: spec.x,
      y: spec.y,
      vx: spec.vx || 0,
      vy: spec.vy || 0,
      life: spec.life || 0.6,
      maxLife: spec.life || 0.6,
      size: spec.size || 3,
      color: spec.color || COLORS.cream,
      gravity: spec.gravity || 0,
      drag: spec.drag || 0,
      kind: spec.kind || 'dot',
      spin: spec.spin || 0,
      rot: spec.rot || 0,
    });
  }

  function burst(x, y, count, opts) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = (opts.speed || 60) * (0.4 + Math.random() * 0.8);
      spawn({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (opts.lift || 0),
        life: (opts.life || 0.6) * (0.6 + Math.random() * 0.7),
        size: (opts.size || 3) * (0.6 + Math.random() * 0.8),
        color: Array.isArray(opts.color) ? opts.color[(Math.random() * opts.color.length) | 0] : opts.color,
        gravity: opts.gravity || 0,
        drag: opts.drag || 2,
        kind: opts.kind || 'dot',
        spin: (Math.random() - 0.5) * 10,
      });
    }
  }

  function addShake(mag) {
    shake.mag = Math.min(22, Math.max(shake.mag, mag));
    shake.decay = 1;
  }

  function update(dt) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0) {
        items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    if (shake.mag > 0.1) {
      shake.mag *= Math.pow(0.0025, dt);
    } else {
      shake.mag = 0;
    }
  }

  function offset() {
    if (shake.mag <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * shake.mag,
      y: (Math.random() - 0.5) * shake.mag,
    };
  }

  function draw(ctx) {
    for (const p of items) {
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      if (p.kind === 'feather') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.8, p.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'spark') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function clear() {
    items.length = 0;
    shake.mag = 0;
  }

  return { spawn, burst, addShake, update, offset, draw, clear, items };
}