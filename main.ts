// Feathered Fugitive: The Great Gobble Getaway - entrypoint the make.fun grader runs.
//
// The game is this repository's game/ folder: plain static files a desktop browser loads
// offline (game/index.html plus its ES modules, no library, no network request). This program
// copies game/ and screenshots/ beside this file into MAKEFUN_OUTPUT_DIR (default /output) and
// writes dossier.json there with buildDossier from the vendored make.fun library, exactly as the
// kit's starter demonstrates. The scorer re-runs this same file on the submitted commit and
// requires the dossier to match byte for byte, so nothing here may depend on the machine.
//
// Play it locally with `node serve.ts` and open http://localhost:8080.
// Outside the grader's container, point MAKEFUN_OUTPUT_DIR at a writable directory:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });

if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing: the entry is a directory of static files with its page at game/index.html');
}

// The playable game and its real browser captures travel with the entry.
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json). Only text_max_bytes shapes the dossier bytes;
// the rest refuse an entry the scorer would refuse: more than 4 screenshots or one over 256 KiB,
// more than 993 entries under game/ or 48 MiB of game files, or a game path over 1000 bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);