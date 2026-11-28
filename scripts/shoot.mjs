// Capture the four real in-browser screenshots with Firefox + geckodriver, using a tiny
// dependency-free W3C WebDriver client over HTTP. Serves game/ locally on 127.0.0.1 only.
// Run: node scripts/shoot.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const REPO = new URL('..', import.meta.url).pathname;
const HTTP_PORT = 8099;
const DRIVER_PORT = 4444;
const BASE = `http://127.0.0.1:${HTTP_PORT}`;
const DRIVER = `http://127.0.0.1:${DRIVER_PORT}`;
const OUT = `${REPO}screenshots`;

// Firefox and geckodriver are snap packages here: AppArmor only lets them write under a
// non-hidden directory in $HOME (and /tmp, which is a quota-limited tmpfs that fills up).
// Keep the WebDriver profile and the children's TMPDIR in a writable home directory.
const WORK = process.env.GECKODRIVER_PROFILE_ROOT || join(homedir(), 'makefun-tmp', 'gdprofiles');
mkdirSync(WORK, { recursive: true });
const CHILD_ENV = { ...process.env, TMPDIR: WORK };

const SHOTS = [
  { name: '01-title.png', demo: 'title' },
  { name: '02-farmyard.png', demo: 'farmyard' },
  { name: '03-kitchen.png', demo: 'kitchen' },
  { name: '04-escaped.png', demo: 'escaped' },
];

function startServer() {
  const p = spawn(process.execPath, [`${REPO}serve.ts`, '--port', String(HTTP_PORT)], { stdio: 'ignore', env: CHILD_ENV });
  return p;
}
function startDriver() {
  const p = spawn('geckodriver', ['--port', String(DRIVER_PORT), '--profile-root', WORK], { stdio: 'ignore', env: CHILD_ENV });
  return p;
}

async function waitPort(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      // not up yet
    }
    await sleep(150);
  }
  return false;
}

async function api(method, path, body) {
  const res = await fetch(DRIVER + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(json.value)}`);
  return json.value;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = startServer();
  const driver = startDriver();
  let session = null;
  try {
    if (!(await waitPort(BASE))) throw new Error('static server did not start');
    if (!(await waitPort(`${DRIVER}/status`))) throw new Error('geckodriver did not start');

    session = await api('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          browserName: 'firefox',
          'moz:firefoxOptions': { args: ['-headless'], prefs: { 'browser.tabs.remote.autostart': false } },
        },
      },
    });
    console.log('session', session.sessionId);

    try {
      await api('POST', `/session/${session.sessionId}/window/rect`, { x: 0, y: 0, width: 1024, height: 576 });
    } catch (e) {
      console.log('window rect note:', e.message);
    }

    for (const shot of SHOTS) {
      const url = `${BASE}/index.html?demo=${shot.demo}&seed=1`;
      await api('POST', `/session/${session.sessionId}/url`, { url });
      // Wait until the game has painted and the staged simulation is live.
      let ready = false;
      for (let i = 0; i < 80; i += 1) {
        const state = await api('POST', `/session/${session.sessionId}/execute/sync`, {
          script: 'return { ready: document.body && document.body.dataset.ready, hasGame: !!window.__feathered, screen: window.__feathered && window.__feathered.screen };',
          args: [],
        });
        if (state && state.ready === '1' && state.hasGame) {
          ready = true;
          break;
        }
        await sleep(100);
      }
      if (!ready) throw new Error(`game never became ready for ${shot.demo}`);
      // Let the simulation animate a moment so particles and motion are visible.
      await sleep(1400);
      const data = await api('GET', `/session/${session.sessionId}/screenshot`);
      const buf = Buffer.from(data, 'base64');
      writeFileSync(`${OUT}/${shot.name}`, buf);
      const info = await api('POST', `/session/${session.sessionId}/execute/sync`, {
        script: 'var g=window.__feathered; return { screen:g.screen, stage:g.stage, score:g.score, lives:g.lives, turkey:[g.turkey.x|0,g.turkey.y|0], farmer:[g.farmer.x|0,g.farmer.y|0], farmerState:g.farmer.state, cameraY:g.camera.y|0 };',
        args: [],
      });
      console.log(`shot ${shot.name}: ${buf.length} bytes`, JSON.stringify(info));
    }

    // Report any browser console errors captured by the driver.
    try {
      const logs = await api('GET', `/session/${session.sessionId}/log?type=browser`);
      const errors = (logs || []).filter((l) => l.level === 'SEVERE');
      if (errors.length) console.log('BROWSER ERRORS:', JSON.stringify(errors, null, 2));
      else console.log('no severe browser console errors');
    } catch {
      // log endpoint optional
    }
  } finally {
    if (session) {
      try { await api('DELETE', `/session/${session.sessionId}`); } catch { /* ignore */ }
    }
    server.kill();
    driver.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});