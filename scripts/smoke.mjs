// Headless logic smoke test: stubs the browser, imports the real Game, and runs full
// simulations with the autopilot to prove the game is playable, can be escaped and caught,
// and never throws. Run: node scripts/smoke.mjs
globalThis.window = {
  localStorage: { getItem: () => null, setItem: () => {} },
  addEventListener() {},
  removeEventListener() {},
};
globalThis.document = {
  readyState: 'loading',
  addEventListener() {},
  body: { dataset: {} },
};
globalThis.performance = { now: () => 0 };

const { Game } = await import('../game/src/main.js');
const { autopilot } = await import('../game/src/shots.js');

const particles = {
  items: [],
  clear() {},
  update() {},
  offset() { return { x: 0, y: 0 }; },
  burst() {},
  spawn() {},
  addShake() {},
  draw() {},
};
const audio = {
  play() {},
  startMusic() {},
  setMuted() {},
  isMuted() { return false; },
  toggleMute() {},
  ensure() { return null; },
};

const DT = 1 / 60;
let failures = 0;

function playRun(seed, policy) {
  const game = new Game(particles, audio);
  game.startRun(seed);
  let steps = 0;
  const maxSteps = 60 * 180; // 3 simulated minutes cap
  while (game.screen === 'playing' && steps < maxSteps) {
    game.step(DT, policy(game));
    steps += 1;
  }
  return { game, steps };
}

// 1) Autopilot should escape most seeds within the time cap.
let escapes = 0;
for (let seed = 1; seed <= 12; seed += 1) {
  const { game, steps } = playRun(seed, autopilot);
  if (game.screen === 'escaped') escapes += 1;
  console.log(`seed ${seed}: screen=${game.screen} score=${game.score} corn=${game.corn} lives=${game.lives} dist=${game.distance.toFixed(0)}m steps=${steps}`);
  if (game.screen === 'playing') {
    console.log('  WARN: run did not finish within cap');
  }
}
console.log(`autopilot escapes: ${escapes}/12`);

// 2) A passive turkey (no input) should get caught, not hang.
const idle = playRun(7, () => ({ ax: 0, ay: 0, dash: false, hide: false }));
console.log(`idle run: screen=${idle.game.screen} lives=${idle.game.lives} steps=${idle.steps}`);
if (idle.game.screen === 'playing') {
  console.log('  WARN: idle turkey never resolved');
}

// 3) Determinism: same seed + same policy => same outcome.
const a = playRun(42, autopilot);
const b = playRun(42, autopilot);
const same = a.game.score === b.game.score && a.game.screen === b.game.screen && a.game.corn === b.game.corn;
console.log(`determinism seed 42: ${same ? 'OK' : 'MISMATCH'} (${a.game.score}/${b.game.score})`);
if (!same) failures += 1;

if (escapes < 1) {
  console.log('FAIL: autopilot never escaped');
  failures += 1;
}
if (idle.game.screen === 'playing') {
  console.log('FAIL: idle run did not resolve');
  failures += 1;
}

console.log(failures === 0 ? 'SMOKE OK' : `SMOKE FAILURES: ${failures}`);
process.exitCode = failures === 0 ? 0 : 1;