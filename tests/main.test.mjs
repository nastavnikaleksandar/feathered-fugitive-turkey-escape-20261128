// Built-in node:test checks for the make.fun entrypoint (main.ts), the files it writes, the
// dossier it builds and the browser screenshots it ships. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const mainTs = join(repo, 'main.ts');
const tmpBase = process.env.MAKEFUN_TEST_TMP || join(homedir(), 'makefun-tmp');
mkdirSync(tmpBase, { recursive: true });

function runMain() {
  const out = mkdtempSync(join(tmpBase, 'makefun-test-'));
  const run = spawnSync(process.execPath, [mainTs], {
    cwd: repo,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, `main.ts failed: ${run.stderr}`);
  return out;
}

function treeBytes(dir) {
  const out = new Map();
  const walk = (rel) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else out.set(path, readFileSync(join(dir, path)));
    }
  };
  walk('');
  return out;
}

test('main.ts writes game/, screenshots/ and dossier.json', () => {
  const out = runMain();
  try {
    assert.ok(existsSync(join(out, 'game', 'index.html')), 'game/index.html is copied');
    assert.ok(existsSync(join(out, 'game', 'src', 'main.js')), 'game sources are copied');
    assert.ok(existsSync(join(out, 'screenshots', '01-title.png')), 'screenshots are copied');
    const dossierPath = join(out, 'dossier.json');
    assert.ok(existsSync(dossierPath), 'dossier.json is written');
    const dossier = JSON.parse(readFileSync(dossierPath, 'utf8'));
    assert.equal(dossier.schema, 'makefun/dossier/v1');
    assert.equal(dossier.cover, 0);
    assert.equal(dossier.images.length, 4);
    assert.ok(dossier.text.startsWith('## Game'), 'text starts with the Game block');
    assert.ok(dossier.text.includes('## Sources'), 'text lists the sources');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('two runs on the same repository write identical bytes', () => {
  const a = runMain();
  const b = runMain();
  try {
    const left = treeBytes(a);
    const right = treeBytes(b);
    assert.deepEqual([...left.keys()].sort(), [...right.keys()].sort());
    for (const [path, bytes] of left) {
      assert.ok(bytes.equals(right.get(path)), `${path} differs between runs`);
    }
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test('dossier.json equals buildDossier on the repository', async () => {
  const { buildDossier } = await import('../vendor/makefun-game.ts');
  const out = runMain();
  try {
    const expected = buildDossier(repo, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    });
    const actual = readFileSync(join(out, 'dossier.json'));
    assert.ok(actual.equals(Buffer.from(expected)), 'dossier.json matches buildDossier');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('screenshots are 3-4 real PNG/JPEG captures within the size caps', () => {
  const dir = join(repo, 'screenshots');
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  assert.ok(names.length >= 3 && names.length <= 4, `expected 3-4 screenshots, found ${names.length}`);
  for (const name of names) {
    const bytes = readFileSync(join(dir, name));
    assert.ok(bytes.length <= 262144, `${name} is over 256 KiB`);
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    assert.ok(png || jpeg, `${name} is neither PNG nor JPEG`);
    if (png) {
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      assert.ok(Math.max(width, height) <= 1280, `${name} long side over 1280`);
      assert.ok(Math.min(width, height) >= 480, `${name} short side under 480`);
      assert.ok(statSync(join(dir, name)).size > 1024, `${name} looks empty`);
    }
  }
});