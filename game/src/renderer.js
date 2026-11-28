// renderer.js - every pixel the player sees, drawn with the Canvas 2D API in an original autumn
// style. One job: render the world, the turkey, Farmer Brisket, hazards, particles, the HUD and
// the title / caught / escaped screens from the game state it is handed.
import { VIEW, WORLD, COLORS as C, STAGE, STAGE_NAMES } from './config.js';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
}

function shadow(ctx, x, y, rx) {
  ctx.fillStyle = C.shadow;
  ellipse(ctx, x, y, rx, rx * 0.42);
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = VIEW.w;
  let H = VIEW.h;

  function resize() {
    W = VIEW.w;
    H = VIEW.h;
  }

  // ---- environment ----
  function drawGround(stage, cam) {
    // Base field colour per stage.
    if (stage === STAGE.KITCHEN) {
      ctx.fillStyle = '#e9dcc4';
      ctx.fillRect(0, 0, W, H);
      const tile = 60;
      const ox = -((cam.y * 0.0) % tile);
      for (let y = -tile; y < H + tile; y += tile) {
        for (let x = 0; x < W; x += tile) {
          const dark = ((Math.floor(x / tile) + Math.floor((y + cam.y) / tile)) & 1) === 0;
          ctx.fillStyle = dark ? '#d9c6a6' : '#efe3cd';
          ctx.fillRect(x + ox, y, tile - 2, tile - 2);
        }
      }
    } else if (stage === STAGE.BARN) {
      ctx.fillStyle = C.timber;
      ctx.fillRect(0, 0, W, H);
      const plank = 54;
      const off = (cam.y % plank);
      for (let x = 0; x < W; x += plank) {
        ctx.fillStyle = (x / plank) % 2 === 0 ? '#835027' : '#744522';
        ctx.fillRect(x, 0, plank - 3, H);
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 2;
        for (let y = -plank + off; y < H; y += 90) {
          ctx.beginPath();
          ctx.moveTo(x + 8, y);
          ctx.lineTo(x + plank - 12, y + 30);
          ctx.stroke();
        }
      }
    } else {
      const grd = ctx.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, C.grass);
      grd.addColorStop(1, C.grassDark);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
      // Dirt path down the middle.
      ctx.fillStyle = C.dirt;
      ctx.fillRect(W * 0.32, 0, W * 0.36, H);
      ctx.fillStyle = C.dirtDark;
      for (let y = -(cam.y % 120); y < H; y += 120) {
        ctx.globalAlpha = 0.25;
        ellipse(ctx, W * 0.5, y + 40, 130, 26);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Grass tufts.
      ctx.strokeStyle = C.grassDark;
      ctx.lineWidth = 3;
      for (let i = 0; i < 60; i += 1) {
        const gx = (i * 137 + 40) % W;
        const gy = ((i * 271) % WORLD.h) - cam.y;
        if (gy < -20 || gy > H + 20) continue;
        if (gx > W * 0.3 && gx < W * 0.7) continue;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 4, gy - 10);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 5, gy - 9);
        ctx.stroke();
      }
    }
  }

  function drawSolid(s, cam) {
    const x = s.x;
    const y = s.y - cam.y;
    if (y > H + 40 || y + s.h < -40) return;
    if (s.kind === 'wall' || s.kind === 'fence') {
      ctx.fillStyle = C.timberDark;
      ctx.fillRect(x, y, s.w, s.h);
      ctx.fillStyle = C.timber;
      if (s.w > s.h) {
        for (let i = 0; i < s.w; i += 26) ctx.fillRect(x + i + 3, y + 3, 20, s.h - 6);
      } else {
        for (let i = 0; i < s.h; i += 26) ctx.fillRect(x + 3, y + i + 3, s.w - 6, 20);
      }
      return;
    }
    if (s.kind === 'hay') {
      ctx.fillStyle = C.strawDark;
      rr(ctx, x, y, s.w, s.h, 8);
      ctx.fill();
      ctx.fillStyle = C.straw;
      rr(ctx, x + 3, y + 3, s.w - 6, s.h - 8, 6);
      ctx.fill();
      ctx.strokeStyle = C.strawDark;
      ctx.lineWidth = 2;
      for (let i = 10; i < s.w - 6; i += 14) {
        ctx.beginPath();
        ctx.moveTo(x + i, y + 4);
        ctx.lineTo(x + i, y + s.h - 6);
        ctx.stroke();
      }
      return;
    }
    if (s.kind === 'counter' || s.kind === 'stove') {
      ctx.fillStyle = s.kind === 'stove' ? '#5b6670' : C.steelDark;
      rr(ctx, x, y, s.w, s.h, 6);
      ctx.fill();
      ctx.fillStyle = s.kind === 'stove' ? '#3f4852' : C.steel;
      rr(ctx, x + 4, y + 4, s.w - 8, s.h * 0.5, 4);
      ctx.fill();
      return;
    }
    // crate / beam / trough / block: a warm wooden box.
    ctx.fillStyle = C.timberDark;
    rr(ctx, x, y, s.w, s.h, 5);
    ctx.fill();
    ctx.fillStyle = C.timber;
    rr(ctx, x + 3, y + 3, s.w - 6, s.h - 6, 4);
    ctx.fill();
    ctx.strokeStyle = C.timberDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6);
    ctx.lineTo(x + s.w - 6, y + s.h - 6);
    ctx.moveTo(x + s.w - 6, y + 6);
    ctx.lineTo(x + 6, y + s.h - 6);
    ctx.stroke();
  }

  function drawSlowZone(z, cam) {
    const y = z.y - cam.y;
    if (y > H + 30 || y + z.h < -30) return;
    if (z.kind === 'puddle') {
      ctx.fillStyle = 'rgba(90,140,170,0.55)';
      ellipse(ctx, z.x + z.w / 2, y + z.h / 2, z.w / 2, z.h / 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,230,240,0.5)';
      ellipse(ctx, z.x + z.w * 0.4, y + z.h * 0.4, z.w * 0.18, z.h * 0.14);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(70,45,20,0.5)';
      ctx.lineWidth = 5;
      for (let i = 8; i < z.w; i += 22) {
        ctx.beginPath();
        ctx.moveTo(z.x + i, y + 4);
        ctx.lineTo(z.x + i, y + z.h - 4);
        ctx.stroke();
      }
    }
  }

  function drawCorn(c, cam, time) {
    const y = c.y - cam.y + Math.sin(time * 3 + c.bob) * 3;
    if (y < -30 || y > H + 30) return;
    ctx.save();
    ctx.translate(c.x, y);
    if (c.golden) {
      ctx.fillStyle = 'rgba(255,220,90,0.5)';
      ellipse(ctx, 0, 0, 18, 18);
      ctx.fill();
    }
    ctx.fillStyle = c.golden ? '#ffe066' : C.corn;
    ellipse(ctx, 0, 0, c.r * 0.7, c.r * 1.15);
    ctx.fill();
    ctx.strokeStyle = c.golden ? '#c9a020' : C.cornDark;
    ctx.lineWidth = 1.5;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 4, -c.r * 0.9);
      ctx.lineTo(i * 4, c.r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = C.leaf;
    ctx.fillRect(-2, -c.r * 1.3, 4, 6);
    ctx.restore();
  }

  function drawHazard(h, cam, time) {
    const y = h.y - cam.y;
    if (h.type === 'pitchfork') {
      if (y < -140 || y > H + 140) return;
      ctx.save();
      ctx.translate(h.x, y);
      ctx.rotate(h.angle);
      ctx.strokeStyle = C.timberDark;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(h.len, 0);
      ctx.stroke();
      ctx.strokeStyle = C.steel;
      ctx.lineWidth = 4;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(h.len, i * 7);
        ctx.lineTo(h.len + 16, i * 9);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = C.timberDark;
      ellipse(ctx, h.x, y, 8, 8);
      ctx.fill();
    } else if (h.type === 'chute') {
      if (y < -260 || y > H + 60) return;
      ctx.fillStyle = C.timberDark;
      ctx.fillRect(h.x - h.w / 2 - 6, y - 20, h.w + 12, 26);
      if (h.charge > 0) {
        ctx.fillStyle = `rgba(120,90,50,${0.25 + 0.3 * h.charge})`;
        ctx.fillRect(h.rect.x, y, h.rect.w, h.rect.h);
      }
      if (h.active) {
        ctx.fillStyle = C.corn;
        for (let i = 0; i < 40; i += 1) {
          const gx = h.rect.x + ((i * 37) % h.rect.w);
          const gy = y + ((time * 420 + i * 53) % h.rect.h);
          ctx.fillRect(gx, gy, 5, 7);
        }
      }
    } else if (h.type === 'oven') {
      if (y < -120 || y > H + 120) return;
      ctx.fillStyle = '#4a525c';
      rr(ctx, h.x, y, h.w, h.h, 6);
      ctx.fill();
      ctx.fillStyle = h.active ? C.heat : h.charge > 0.4 ? '#c85a1a' : '#2b3038';
      rr(ctx, h.x + 8, y + 10, h.w - 16, h.h - 20, 4);
      ctx.fill();
      if (h.active || h.charge > 0.3) {
        const a = h.active ? 0.85 : 0.3 * h.charge;
        ctx.fillStyle = `rgba(255,120,20,${a})`;
        ctx.fillRect(h.rect.x, h.rect.y, h.rect.w, h.rect.h);
        ctx.fillStyle = `rgba(255,220,120,${a})`;
        for (let i = 0; i < 6; i += 1) {
          const fx = h.rect.x + (h.dir > 0 ? 6 : h.rect.w - 6) + Math.sin(time * 8 + i) * 10;
          const fy = h.rect.y + 10 + i * 12;
          ellipse(ctx, fx, fy, 6, 10);
          ctx.fill();
        }
      }
    } else if (h.type === 'knife') {
      if (y < -80 || y > H + 80) return;
      ctx.save();
      ctx.translate(h.cx, y);
      ctx.rotate(h.angle + Math.PI / 2);
      ctx.fillStyle = C.steel;
      rr(ctx, -8, -34, 16, 60, 4);
      ctx.fill();
      ctx.fillStyle = C.steelDark;
      ctx.fillRect(-8, 18, 16, 10);
      ctx.fillStyle = C.timberDark;
      rr(ctx, -7, 26, 14, 22, 4);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---- characters ----
  function drawTurkey(t, cam, time) {
    const sx = t.x;
    const sy = t.y - cam.y;
    if (t.invuln > 0 && Math.floor(time * 14) % 2 === 0) return;
    ctx.save();
    ctx.translate(sx, sy);
    const bob = t.moving ? Math.sin(t.waddle * 2) * 2 : Math.sin(time * 2) * 1;
    ctx.translate(0, bob);
    if (t.hidden) ctx.globalAlpha = 0.85;
    shadow(ctx, 0, t.radius * 0.9, t.radius * 1.1);
    // Tail fan.
    const fan = 7;
    for (let i = 0; i < fan; i += 1) {
      const a = -Math.PI / 2 + (i - (fan - 1) / 2) * 0.34;
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = [C.rust, C.gold, C.leaf, C.rustDark, C.leafRed][i % 5];
      ellipse(ctx, 0, -t.radius * 1.5, 6, 15);
      ctx.fill();
      ctx.restore();
    }
    // Body.
    ctx.fillStyle = C.turkeyBody;
    ellipse(ctx, 0, 0, t.radius * 1.05, t.radius * 1.15);
    ctx.fill();
    ctx.fillStyle = C.turkeyWing;
    ellipse(ctx, -t.radius * 0.35, 2, t.radius * 0.55, t.radius * 0.7, -0.4);
    ctx.fill();
    // Head.
    ctx.fillStyle = C.turkeyBody;
    ellipse(ctx, 0, -t.radius * 1.05, t.radius * 0.62, t.radius * 0.66);
    ctx.fill();
    // Wattle + beak.
    ctx.fillStyle = C.wattle;
    ellipse(ctx, 0, -t.radius * 0.5, 3.4, 5);
    ctx.fill();
    ctx.fillStyle = C.beak;
    ctx.beginPath();
    ctx.moveTo(t.facing.x * 4, -t.radius * 1.1 + t.facing.y * 3);
    ctx.lineTo(t.facing.x * 12, -t.radius * 1.1 + t.facing.y * 9);
    ctx.lineTo(t.facing.x * 4, -t.radius * 0.85 + t.facing.y * 3);
    ctx.closePath();
    ctx.fill();
    // Eye.
    ctx.fillStyle = C.ink;
    ellipse(ctx, t.facing.x * 3 - 3, -t.radius * 1.15, 2.2, 2.4);
    ctx.fill();
    ctx.fillStyle = C.white;
    ellipse(ctx, t.facing.x * 3 - 3.6, -t.radius * 1.22, 0.9, 0.9);
    ctx.fill();
    // Feet.
    ctx.strokeStyle = C.beak;
    ctx.lineWidth = 2.5;
    const step = t.moving ? Math.sin(t.waddle * 2) * 4 : 0;
    ctx.beginPath();
    ctx.moveTo(-4, t.radius * 0.9);
    ctx.lineTo(-4 - step, t.radius * 1.25);
    ctx.moveTo(4, t.radius * 0.9);
    ctx.lineTo(4 + step, t.radius * 1.25);
    ctx.stroke();
    ctx.restore();
    if (t.hidden) {
      ctx.fillStyle = C.cream;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('shh...', sx, sy - t.radius * 2.2);
    }
  }

  function drawSightCone(f, cam) {
    if (f.stun > 0) return;
    const sx = f.x;
    const sy = f.y - cam.y;
    const ang = Math.atan2(f.facing.y, f.facing.x);
    const half = 0.98;
    const range = 340;
    const chasing = f.state === 'chase';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    const grd = ctx.createRadialGradient(0, 0, 20, 0, 0, range);
    if (chasing) {
      grd.addColorStop(0, 'rgba(226,59,46,0.35)');
      grd.addColorStop(1, 'rgba(226,59,46,0)');
    } else {
      grd.addColorStop(0, 'rgba(240,200,80,0.28)');
      grd.addColorStop(1, 'rgba(240,200,80,0)');
    }
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, range, -half, half);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFarmer(f, cam) {
    const sx = f.x;
    const sy = f.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    shadow(ctx, 0, f.radius * 0.95, f.radius * 1.15);
    const step = Math.sin(f.step * 2) * 3;
    // Legs / boots.
    ctx.strokeStyle = C.denimDark;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-6, f.radius * 0.6);
    ctx.lineTo(-7 - step, f.radius * 1.15);
    ctx.moveTo(6, f.radius * 0.6);
    ctx.lineTo(7 + step, f.radius * 1.15);
    ctx.stroke();
    ctx.fillStyle = C.timberDark;
    ctx.fillRect(-12 - step, f.radius * 1.05, 10, 6);
    ctx.fillRect(2 + step, f.radius * 1.05, 10, 6);
    // Overalls body.
    ctx.fillStyle = C.denim;
    rr(ctx, -f.radius * 0.8, -f.radius * 0.4, f.radius * 1.6, f.radius * 1.2, 6);
    ctx.fill();
    ctx.fillStyle = C.denimDark;
    ctx.fillRect(-f.radius * 0.8, f.radius * 0.2, f.radius * 1.6, 5);
    ctx.fillStyle = C.straw;
    ctx.fillRect(-3, -f.radius * 0.3, 6, 6);
    // Arms.
    ctx.strokeStyle = C.skin;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-f.radius * 0.8, 0);
    ctx.lineTo(-f.radius * 1.1, f.radius * 0.4);
    ctx.moveTo(f.radius * 0.8, 0);
    ctx.lineTo(f.radius * 1.1, f.radius * 0.3);
    ctx.stroke();
    // Pitchfork in hand.
    ctx.strokeStyle = C.timberDark;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(f.radius * 1.1, f.radius * 0.3);
    ctx.lineTo(f.radius * 1.5, -f.radius * 1.1);
    ctx.stroke();
    ctx.strokeStyle = C.steel;
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(f.radius * 1.5 + i * 4, -f.radius * 1.1);
      ctx.lineTo(f.radius * 1.5 + i * 5, -f.radius * 1.4);
      ctx.stroke();
    }
    // Head.
    ctx.fillStyle = C.skin;
    ellipse(ctx, 0, -f.radius * 0.95, f.radius * 0.62, f.radius * 0.66);
    ctx.fill();
    // Straw hat.
    ctx.fillStyle = C.strawDark;
    ellipse(ctx, 0, -f.radius * 1.35, f.radius * 1.0, f.radius * 0.34);
    ctx.fill();
    ctx.fillStyle = C.straw;
    ellipse(ctx, 0, -f.radius * 1.5, f.radius * 0.6, f.radius * 0.42);
    ctx.fill();
    // Angry brows + eyes.
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, -f.radius * 1.05);
    ctx.lineTo(-2, -f.radius * 0.92);
    ctx.moveTo(7, -f.radius * 1.05);
    ctx.lineTo(2, -f.radius * 0.92);
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ellipse(ctx, -4, -f.radius * 0.9, 1.8, 1.8);
    ctx.fill();
    ellipse(ctx, 4, -f.radius * 0.9, 1.8, 1.8);
    ctx.fill();
    // Moustache.
    ctx.fillStyle = C.timberDark;
    ellipse(ctx, 0, -f.radius * 0.62, 6, 3);
    ctx.fill();
    ctx.restore();
    if (f.state === 'search') {
      ctx.fillStyle = C.cream;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', sx, sy - f.radius * 2.2);
    } else if (f.state === 'chase') {
      ctx.fillStyle = C.danger;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, sy - f.radius * 2.2);
    }
  }

  // ---- HUD ----
  function turkeyIcon(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = filled ? C.turkeyBody : 'rgba(0,0,0,0.18)';
    ellipse(ctx, 0, 2, 8, 9);
    ctx.fill();
    ctx.fillStyle = filled ? C.rust : 'rgba(0,0,0,0.12)';
    for (let i = -1; i <= 1; i += 1) {
      ellipse(ctx, i * 5, -7, 3, 6, i * 0.4);
      ctx.fill();
    }
    ctx.fillStyle = filled ? C.beak : 'rgba(0,0,0,0.15)';
    ctx.fillRect(-1.5, -9, 3, 4);
    ctx.restore();
  }

  function cornIcon(x, y) {
    ctx.fillStyle = C.corn;
    ellipse(ctx, x, y, 4.5, 7);
    ctx.fill();
    ctx.strokeStyle = C.cornDark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
  }

  function drawHUD(g) {
    // Top bar.
    ctx.fillStyle = 'rgba(43,26,16,0.55)';
    rr(ctx, 12, 12, W - 24, 52, 12);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('SCORE', 30, 30);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = C.gold;
    ctx.fillText(String(g.score), 30, 50);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(247,236,210,0.7)';
    ctx.fillText('BEST ' + g.best, 30 + ctx.measureText(String(g.score)).width + 44, 52);

    // Stage + distance progress (centre).
    ctx.textAlign = 'center';
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(STAGE_NAMES[g.stage], W / 2, 30);
    const barW = 260;
    const barX = W / 2 - barW / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    rr(ctx, barX, 40, barW, 12, 6);
    ctx.fill();
    ctx.fillStyle = C.leaf;
    rr(ctx, barX, 40, Math.max(6, barW * g.progress), 12, 6);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText(Math.floor(g.distance) + ' m to the gate', W / 2, 60);

    // Lives + corn (right).
    ctx.textAlign = 'right';
    for (let i = 0; i < 3; i += 1) turkeyIcon(W - 40 - i * 26, 34, i < g.lives);
    cornIcon(W - 150, 50);
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('x' + g.corn, W - 140, 51);

    // Chase / proximity meter (bottom-left).
    const mw = 220;
    const mx = 24;
    const my = H - 42;
    ctx.fillStyle = 'rgba(43,26,16,0.55)';
    rr(ctx, mx - 6, my - 6, mw + 12, 30, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    rr(ctx, mx, my, mw, 14, 7);
    ctx.fill();
    const prox = Math.max(0, Math.min(1, g.chase));
    const grd = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grd.addColorStop(0, '#e8b23a');
    grd.addColorStop(0.6, '#e07a1a');
    grd.addColorStop(1, C.danger);
    ctx.fillStyle = grd;
    rr(ctx, mx, my, Math.max(4, mw * prox), 14, 7);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FARMER', mx, my - 10);
    if (g.farmerState === 'chase') {
      ctx.fillStyle = C.danger;
      ctx.textAlign = 'right';
      ctx.fillText('SPOTTED!', mx + mw, my - 10);
    } else if (g.farmerState === 'search') {
      ctx.fillStyle = C.gold;
      ctx.textAlign = 'right';
      ctx.fillText('SEARCHING', mx + mw, my - 10);
    }

    // Dash + hide prompts (bottom-right).
    ctx.textAlign = 'right';
    const dx = W - 30;
    const ready = g.turkey.dashCd <= 0;
    ctx.fillStyle = ready ? C.gold : 'rgba(247,236,210,0.4)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(ready ? 'DASH ready (Space)' : 'dash...', dx, H - 46);
    if (g.hidePrompt) {
      ctx.fillStyle = C.cream;
      ctx.fillText('E  hide in hay', dx, H - 26);
    }
    if (g.audio && g.audio.isMuted && g.audio.isMuted()) {
      ctx.fillStyle = 'rgba(247,236,210,0.6)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('muted (M)', dx, H - 66);
    }
  }

  function drawToast(g) {
    if (!g.toast || g.toast.life <= 0) return;
    const a = Math.min(1, g.toast.life * 2);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = C.ink;
    ctx.fillText(g.toast.text, W / 2 + 2, 120 + 2);
    ctx.fillStyle = g.toast.color || C.gold;
    ctx.fillText(g.toast.text, W / 2, 120);
    ctx.globalAlpha = 1;
  }

  function drawVignette() {
    const grd = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(43,26,16,0.35)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
  }

  // ---- full screens ----
  function drawTitle(g, time) {
    // Autumn sky + field backdrop.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, C.skyTop);
    sky.addColorStop(0.55, C.skyLow);
    sky.addColorStop(0.56, C.grass);
    sky.addColorStop(1, C.grassDark);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    ctx.fillStyle = 'rgba(255,240,190,0.9)';
    ellipse(ctx, W * 0.78, H * 0.24, 70, 70);
    ctx.fill();
    // Rolling hills.
    ctx.fillStyle = C.leaf;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.56);
    ctx.quadraticCurveTo(W * 0.25, H * 0.44, W * 0.5, H * 0.56);
    ctx.quadraticCurveTo(W * 0.75, H * 0.66, W, H * 0.52);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = C.grassDark;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.66);
    ctx.quadraticCurveTo(W * 0.3, H * 0.58, W * 0.6, H * 0.68);
    ctx.quadraticCurveTo(W * 0.85, H * 0.74, W, H * 0.64);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    // Big turkey mascot (left).
    ctx.save();
    ctx.translate(W * 0.24, H * 0.66 + Math.sin(time * 2) * 4);
    ctx.scale(2.6, 2.6);
    drawTurkey({ x: 0, y: 0, radius: 15, facing: { x: 0.2, y: -1 }, moving: false, waddle: 0, invuln: 0, hidden: false }, { y: 0 }, time);
    ctx.restore();
    // Farmer peeking (right).
    ctx.save();
    ctx.translate(W * 0.8, H * 0.62);
    ctx.scale(2.2, 2.2);
    drawFarmer({ x: 0, y: 0, radius: 19, facing: { x: -1, y: 0.2 }, step: time * 3, state: 'chase', stun: 0, alert: 1 }, { y: 0 });
    ctx.restore();

    // Title panel.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(43,26,16,0.82)';
    rr(ctx, W / 2 - 300, 54, 600, 168, 20);
    ctx.fill();
    ctx.fillStyle = C.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('A THANKSGIVING ESCAPE', W / 2, 92);
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('FEATHERED', W / 2, 140);
    ctx.fillStyle = C.leaf;
    ctx.fillText('FUGITIVE', W / 2, 188);
    ctx.fillStyle = C.cream;
    ctx.font = 'italic 18px system-ui, sans-serif';
    ctx.fillText('The Great Gobble Getaway', W / 2, 212);

    // Start button.
    const bw = 260;
    const bh = 60;
    const bx = W / 2 - bw / 2;
    const by = H * 0.5 + 30;
    const hover = g.pointer.x > bx && g.pointer.x < bx + bw && g.pointer.y > by && g.pointer.y < by + bh;
    ctx.fillStyle = hover ? C.leaf : C.rust;
    rr(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('START ESCAPE', W / 2, by + 32);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(43,26,16,0.8)';
    ctx.fillText('click or press Enter', W / 2, by + 52);

    // Controls card.
    ctx.fillStyle = 'rgba(43,26,16,0.7)';
    rr(ctx, W / 2 - 250, H - 96, 500, 76, 14);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('WASD / Arrows  move     Space / Shift  dash     E  hide in hay     M  mute', W / 2, H - 66);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(247,236,210,0.75)';
    ctx.fillText('Outrun Farmer Brisket through Farmyard, Barn and Kitchen. Reach the back gate!', W / 2, H - 42);
  }

  function drawEnd(g, escaped, time) {
    ctx.fillStyle = escaped ? 'rgba(20,40,20,0.55)' : 'rgba(60,10,10,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    const panelW = 460;
    const panelH = 320;
    const px = W / 2 - panelW / 2;
    const py = H / 2 - panelH / 2;
    ctx.fillStyle = 'rgba(43,26,16,0.92)';
    rr(ctx, px, py, panelW, panelH, 22);
    ctx.fill();
    ctx.fillStyle = escaped ? C.gold : C.danger;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(escaped ? 'ESCAPED!' : 'CAUGHT!', W / 2, py + 70);
    ctx.fillStyle = C.cream;
    ctx.font = 'italic 16px system-ui, sans-serif';
    ctx.fillText(escaped ? 'Tuck is free. Dinner will have to wait.' : g.caughtReason || 'Farmer Brisket got the turkey.', W / 2, py + 100);

    ctx.textAlign = 'left';
    ctx.font = 'bold 18px system-ui, sans-serif';
    const rows = [
      ['SCORE', String(g.score)],
      ['CORN', String(g.corn) + (g.golden ? '  (' + g.golden + ' golden)' : '')],
      ['DISTANCE', Math.floor(g.distance) + ' m'],
      ['BEST', String(g.best)],
    ];
    let ry = py + 140;
    for (const [k, v] of rows) {
      ctx.fillStyle = 'rgba(247,236,210,0.7)';
      ctx.fillText(k, px + 60, ry);
      ctx.fillStyle = C.gold;
      ctx.textAlign = 'right';
      ctx.fillText(v, px + panelW - 60, ry);
      ctx.textAlign = 'left';
      ry += 30;
    }
    if (g.newBest) {
      ctx.textAlign = 'center';
      ctx.fillStyle = C.leaf;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('NEW BEST!', W / 2, ry + 4);
    }

    const bw = 240;
    const bh = 54;
    const bx = W / 2 - bw / 2;
    const by = py + panelH - 74;
    const hover = g.pointer.x > bx && g.pointer.x < bx + bw && g.pointer.y > by && g.pointer.y < by + bh;
    ctx.fillStyle = hover ? C.leaf : C.rust;
    rr(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('RUN AGAIN', W / 2, by + 26);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('click or press Enter', W / 2, by + 44);
  }

  function render(g) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const time = g.time;

    if (g.screen === 'title') {
      drawTitle(g, time);
      return;
    }

    const cam = g.camera;
    ctx.save();
    const off = g.shakeOffset || { x: 0, y: 0 };
    ctx.translate(off.x, off.y);
    drawGround(g.stage, cam);
    for (const z of g.world.slowZones) drawSlowZone(z, cam);
    // Gate marker at the top.
    const gy = g.world.gate.y - cam.y;
    if (gy > -120 && gy < H + 40) {
      ctx.fillStyle = C.leaf;
      rr(ctx, g.world.gate.x, gy, g.world.gate.w, g.world.gate.h, 10);
      ctx.fill();
      ctx.fillStyle = C.cream;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BACK GATE', g.world.gate.x + g.world.gate.w / 2, gy + 34);
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('ESCAPE', g.world.gate.x + g.world.gate.w / 2, gy + 56);
    }
    for (const s of g.world.solids) drawSolid(s, cam);
    for (const c of g.world.corn) if (!c.taken) drawCorn(c, cam, time);
    for (const h of g.world.hazards) drawHazard(h, cam, time);
    drawSightCone(g.farmer, cam);
    // Draw farmer and turkey sorted by y so the lower one overlaps.
    const ents = [
      { y: g.farmer.y, draw: () => drawFarmer(g.farmer, cam) },
      { y: g.turkey.y, draw: () => drawTurkey(g.turkey, cam, time) },
    ].sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();
    g.particles.draw(ctx);
    ctx.restore();

    drawVignette();
    drawHUD(g);
    drawToast(g);

    if (g.screen === 'caught') drawEnd(g, false, time);
    else if (g.screen === 'escaped') drawEnd(g, true, time);
  }

  return { render, resize };
}