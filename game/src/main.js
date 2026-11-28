// main.js - bootstrap and the game loop. One job: own the Game state machine (title, playing,
// caught, escaped), read input into a control frame, step the simulation, and render. Also wires
// the ?demo= screenshot states used to capture the game's own renderer.
import { VIEW, WORLD, TUNE, STAGE, STAGE_NAMES } from './config.js';
import { generateWorld, stageAt, slowFactorAt, hideSpotNear, gateReached } from './world.js';
import { createTurkey, createFarmer, integrate, applyFriction, collectCorn, steerAndMove } from './entities.js';
import { attachFarmerBrain, updateFarmer } from './farmer-ai.js';
import { updateHazards, hazardHits } from './hazards.js';
import { createParticles } from './particles.js';
import { createRenderer } from './renderer.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createShot } from './shots.js';

const BEST_KEY = 'featheredFugitive.best';

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // storage unavailable; best just lives for this session
  }
}

class Game {
  constructor(particles, audio) {
    this.particles = particles;
    this.audio = audio;
    this.best = loadBest();
    this.screen = 'title';
    this.time = 0;
    this.pointer = { x: VIEW.w / 2, y: VIEW.h / 2, clicked: false };
    this.camera = { x: 0, y: 0 };
    this.shakeOffset = { x: 0, y: 0 };
    this.toast = null;
    this.reset(1);
    this.screen = 'title';
  }

  reset(seed) {
    this.seed = seed;
    this.world = generateWorld(seed);
    this.turkey = createTurkey(WORLD.w / 2, WORLD.startY);
    this.turkey.invuln = 1.2; // a short head start so the chase is fair
    this.farmer = createFarmer(WORLD.w / 2 + 30, WORLD.startY + 70);
    attachFarmerBrain(this.farmer, seed);
    this.farmer.state = 'patrol';
    this.farmer.patrolTarget = { x: WORLD.w / 2, y: WORLD.startY - 500 };
    this.farmer.facing = { x: 0, y: -1 };
    this.baseScore = 0;
    this.score = 0;
    this.corn = 0;
    this.golden = 0;
    this.lives = 3;
    this.stage = STAGE.FARM;
    this.minY = WORLD.startY;
    this.distance = 0;
    this.progress = 0;
    this.chase = 0;
    this.farmerState = 'patrol';
    this.hidePrompt = false;
    this.newBest = false;
    this.caughtReason = '';
    this.time = 0;
    this.toast = null;
    this.particles.clear();
    this.snapCamera();
  }

  snapCamera() {
    this.camera.y = clamp(this.turkey.y - VIEW.h * 0.62, 0, WORLD.h - VIEW.h);
    this.camera.x = 0;
  }

  startRun(seed) {
    this.reset(seed);
    this.screen = 'playing';
    this.audio.startMusic();
  }

  toastMsg(text, color) {
    this.toast = { text, color: color || '#e8b23a', life: 1.6 };
  }

  damage(reason, fromX, fromY) {
    if (this.turkey.invuln > 0 || this.turkey.hidden) return;
    this.lives -= 1;
    this.turkey.invuln = TUNE.invulnTime;
    this.audio.play('hit');
    this.particles.addShake(16);
    this.particles.burst(this.turkey.x, this.turkey.y, 16, {
      color: ['#d0342c', '#e8b23a', '#7a4a2a', '#f7ecd2'],
      speed: 140, life: 0.8, size: 3.5, kind: 'feather', gravity: 120, drag: 1.5,
    });
    // Knock the turkey away from the threat.
    const dx = this.turkey.x - fromX;
    const dy = this.turkey.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.turkey.vx += (dx / d) * 260;
    this.turkey.vy += (dy / d) * 260;
    this.turkey.dashTime = 0;
    this.toastMsg(reason === 'farmer' ? 'GRABBED! -1 life' : 'OUCH! -1 life', '#e23b2e');
    if (this.lives <= 0) {
      this.lives = 0;
      this.endRun(false, reason === 'farmer' ? 'Farmer Brisket caught Tuck.' : 'The kitchen got Tuck.');
    }
  }

  endRun(escaped, reason) {
    this.screen = escaped ? 'escaped' : 'caught';
    this.caughtReason = reason || '';
    if (escaped) {
      this.baseScore += this.lives * TUNE.escapeLifeBonus + TUNE.stageClearBonus;
      this.audio.play('escaped');
      this.particles.burst(this.turkey.x, this.turkey.y, 40, {
        color: ['#e8b23a', '#f4c542', '#c9a227', '#f7ecd2'],
        speed: 200, life: 1.2, size: 4, kind: 'spark', gravity: 200, drag: 1,
      });
    } else {
      this.audio.play('caught');
    }
    this.score = this.baseScore + Math.floor(this.distance * TUNE.distanceScore);
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      saveBest(this.best);
    }
    if (this.audio.isMuted && this.audio.isMuted()) this.audio.setMuted(true);
  }

  step(dt, control) {
    this.time += dt;
    if (this.screen === 'playing') this.stepPlaying(dt, control);
    this.particles.update(dt);
    this.shakeOffset = this.particles.offset();
    if (this.toast) {
      this.toast.life -= dt;
      if (this.toast.life <= 0) this.toast = null;
    }
  }

  stepPlaying(dt, control) {
    const t = this.turkey;
    t.invuln = Math.max(0, t.invuln - dt);
    t.dashCd = Math.max(0, t.dashCd - dt);

    // Hiding.
    if (control.hide) {
      if (t.hidden) {
        t.hidden = false;
        t.hideSpot = null;
        this.audio.play('unhide');
      } else {
        const spot = hideSpotNear(this.world, t.x, t.y);
        if (spot) {
          t.hidden = true;
          t.hideSpot = spot;
          t.x = spot.x + spot.w / 2;
          t.y = spot.y + spot.h / 2;
          t.vx = 0;
          t.vy = 0;
          this.audio.play('hide');
          this.toastMsg('Hidden! Stay still...', '#e3c46a');
        }
      }
    }

    // Dash.
    if (control.dash && t.dashCd <= 0 && !t.hidden && (control.ax || control.ay)) {
      t.dashTime = TUNE.dashTime;
      t.dashCd = TUNE.dashCooldown;
      this.audio.play('dash');
      this.particles.burst(t.x, t.y, 8, { color: ['#f7ecd2', '#e8b23a'], speed: 90, life: 0.4, size: 2.5, drag: 3 });
    }

    const slow = slowFactorAt(this.world, t.x, t.y);
    let speed = TUNE.turkeySpeed * slow;
    if (t.dashTime > 0) {
      t.dashTime -= dt;
      speed *= TUNE.dashMul;
      if (Math.random() < 0.6) this.particles.spawn({ x: t.x, y: t.y, vx: -t.vx * 0.2, vy: -t.vy * 0.2, life: 0.35, size: 2.5, color: '#f7ecd2', drag: 2 });
    }

    t.moving = false;
    if (!t.hidden) {
      let ax = control.ax;
      let ay = control.ay;
      const mag = Math.hypot(ax, ay);
      if (mag > 0) {
        ax /= mag;
        ay /= mag;
        t.vx += ax * TUNE.turkeyAccel * dt;
        t.vy += ay * TUNE.turkeyAccel * dt;
        const v = Math.hypot(t.vx, t.vy);
        if (v > speed) {
          t.vx = (t.vx / v) * speed;
          t.vy = (t.vy / v) * speed;
        }
        t.facing.x = ax;
        t.facing.y = ay;
        t.moving = true;
      } else {
        applyFriction(t, TUNE.turkeyFriction, dt);
      }
      integrate(t, this.world, dt);
      if (t.moving) t.waddle += Math.hypot(t.vx, t.vy) * dt * 0.06;
    } else {
      applyFriction(t, TUNE.turkeyFriction, dt);
    }

    // Corn.
    const got = collectCorn(t, this.world);
    for (const c of got) {
      if (c.golden) {
        this.golden += 1;
        this.baseScore += TUNE.goldenCornScore;
        this.audio.play('golden');
        this.particles.burst(c.x, c.y, 14, { color: ['#ffe066', '#f4c542', '#fff'], speed: 120, life: 0.6, size: 3, kind: 'spark', gravity: 60 });
      } else {
        this.corn += 1;
        this.baseScore += TUNE.cornScore;
        this.audio.play('corn');
        this.particles.burst(c.x, c.y, 7, { color: ['#f4c542', '#d99a1c'], speed: 90, life: 0.5, size: 2.5, gravity: 80 });
      }
    }

    // Farmer.
    updateFarmer(this.farmer, t, this.world, dt, this.time, this.stage, {
      onSpotted: () => {
        this.audio.play('spotted');
        this.toastMsg('SPOTTED! Run!', '#e23b2e');
      },
      onSearch: () => this.toastMsg('Brisket lost you...', '#e8b23a'),
    });

    // Hazards.
    updateHazards(this.world, this.time);
    if (!t.hidden && t.invuln <= 0) {
      for (const h of this.world.hazards) {
        if (hazardHits(h, t)) {
          this.damage('hazard', h.cx || h.x || t.x, h.cy || h.y || t.y);
          break;
        }
      }
    }

    // Farmer catch.
    if (!t.hidden && t.invuln <= 0 && this.farmer.stun <= 0) {
      const d = Math.hypot(t.x - this.farmer.x, t.y - this.farmer.y);
      if (d < this.farmer.radius + t.radius + TUNE.catchRange) {
        this.damage('farmer', this.farmer.x, this.farmer.y);
        this.farmer.stun = TUNE.stunTime;
        this.farmer.vx = 0;
        this.farmer.vy = 0;
      }
    }

    // Stage progression.
    const s = stageAt(t.y);
    if (s > this.stage) {
      this.stage = s;
      this.baseScore += TUNE.stageClearBonus;
      this.audio.play('stage');
      this.toastMsg('STAGE ' + (s + 1) + ': ' + STAGE_NAMES[s].toUpperCase(), '#e8b23a');
    }

    // Distance / progress / score.
    if (t.y < this.minY) this.minY = t.y;
    this.distance = Math.max(0, (WORLD.startY - this.minY) / 10);
    this.progress = clamp((WORLD.startY - t.y) / (WORLD.startY - this.world.gate.y - 40), 0, 1);
    this.score = this.baseScore + Math.floor(this.distance * TUNE.distanceScore);
    this.chase = this.farmer.proximity || 0;
    this.farmerState = this.farmer.state;
    this.hidePrompt = !t.hidden && !!hideSpotNear(this.world, t.x, t.y);

    // Camera follow (turkey sits in the lower third).
    const targetY = clamp(t.y - VIEW.h * 0.62, 0, WORLD.h - VIEW.h);
    this.camera.y += (targetY - this.camera.y) * Math.min(1, dt * 8);
    this.camera.x = 0;

    // Escape.
    if (gateReached(this.world, t) && this.screen === 'playing') {
      this.endRun(true, '');
    }
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function boot() {
  const canvas = document.getElementById('game');
  const renderer = createRenderer(canvas);
  const particles = createParticles();
  const audio = createAudio();
  const input = createInput(canvas);
  const game = new Game(particles, audio);
  window.__feathered = game; // handy for debugging; harmless in play

  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  let seed = 1;
  if (demo) {
    seed = Number(params.get('seed')) || 1;
    game.reset(seed);
    createShot(demo, game);
    game.audio.setMuted(true);
  }

  function controlFromInput() {
    const a = input.axis();
    return {
      ax: a.x,
      ay: a.y,
      dash: input.wasPressed(' ', 'shift'),
      hide: input.wasPressed('e'),
    };
  }

  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;

    game.pointer.x = input.pointer.x;
    game.pointer.y = input.pointer.y;
    game.pointer.clicked = input.pointer.clicked;

    if (demo) {
      // The staged scene was already simulated by createShot; keep its framing and let
      // only the particles and clock breathe so the capture shows a living frame.
      game.time += dt;
      game.particles.update(dt);
      game.shakeOffset = game.particles.offset();
      if (game.toast) {
        game.toast.life -= dt;
        if (game.toast.life <= 0) game.toast = null;
      }
    } else if (game.screen === 'title') {
      if (input.wasPressed('enter') || input.pointer.clicked) {
        audio.play('click');
        game.startRun((Math.random() * 1e9) >>> 0);
      }
    } else if (game.screen === 'playing') {
      if (input.wasPressed('m')) audio.toggleMute();
      game.step(dt, controlFromInput());
    } else if (input.wasPressed('enter') || input.pointer.clicked) {
      audio.play('click');
      game.startRun((Math.random() * 1e9) >>> 0);
    }

    renderer.render(game);
    if (!document.body.dataset.ready) document.body.dataset.ready = '1';
    input.endFrame();
    requestAnimationFrame(frame);
  }

  // First paint so a capture never catches a blank canvas.
  renderer.render(game);
  document.body.dataset.ready = '1';
  requestAnimationFrame(frame);

  // Audio needs a gesture; the first key/click unlocks it.
  const unlock = () => {
    audio.ensure();
    if (game.screen === 'playing') audio.startMusic();
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('mousedown', unlock);
  };
  window.addEventListener('keydown', unlock);
  window.addEventListener('mousedown', unlock);
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}

export { Game, boot };