// EMBER CUP — Dawn Derby, the entrypoint (Node 22, standard library only).
// The game is this directory's game/ folder, plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request), and this program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. It also runs a headless self-check of the simulation
// (world.js + the screenshot autopilot) before writing anything, so a broken
// game never ships.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import { controlledPlayer, createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_OVER, EVENT_SHOT, formatClock, startGame, stepWorld } from './game/src/world.js';
import { createInput } from './game/src/input.js';
import { stageShot } from './game/src/shots.js';
import { PITCH, STEP } from './game/src/config.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- Headless self-check: play the simulation without a browser. ----
// A fresh match must field two teams of five with the ball on the centre
// spot and the clock at 00:00; the striker must run, shoot and pass on
// command; a ball crossing either goal line inside the mouth must count;
// the kickoff must reset the teams; the whistle must blow at 90:00; the
// goalkeeper must stay home; the same seed must always build the same crowd.
function selfCheck() {
  const failures = [];
  const w = createWorld(7);
  startGame(w);
  if (w.players.length !== 10) failures.push(`self-check: match fields ${w.players.length} players, not 10`);
  if (w.players.filter((p) => p.team === 'home').length !== 5) failures.push('self-check: Ember Reds are not five');
  if (w.players.filter((p) => p.team === 'away').length !== 5) failures.push('self-check: Azure Blues are not five');
  if (w.ball.x !== PITCH.x + PITCH.width / 2 || w.ball.y !== PITCH.y + PITCH.height / 2) failures.push('self-check: the ball is not on the centre spot');
  if (w.scoreHome !== 0 || w.scoreAway !== 0 || w.clock !== 0) failures.push('self-check: a fresh match is not 0–0 at 00:00');
  if (formatClock(w) !== '00:00') failures.push(`self-check: the clock reads ${formatClock(w)}, not 00:00`);
  if (w.phase !== 'playing') failures.push(`self-check: a fresh match is not playing (phase ${w.phase})`);

  // The striker runs right on command.
  const me = controlledPlayer(w);
  const x0 = me.x;
  const run = createInput();
  run.right = true;
  stepWorld(w, run, STEP);
  if (me.x <= x0) failures.push('self-check: the striker did not run right');

  // The striker shoots: the ball flies at the Azure goal.
  w.ball.owner = me;
  me.kickCd = 0;
  const shot = createInput();
  shot.shootQueued = true;
  const sev = stepWorld(w, shot, STEP);
  if (!(sev & EVENT_SHOT)) failures.push('self-check: the striker did not shoot');
  if (w.ball.vx <= 0) failures.push('self-check: the shot did not fly at the Azure goal');
  if (w.ball.owner) failures.push('self-check: the ball stayed stuck to the striker after the shot');

  // The striker passes: the ball leaves toward a teammate.
  const w2 = createWorld(7);
  startGame(w2);
  const me2 = controlledPlayer(w2);
  w2.ball.owner = me2;
  me2.kickCd = 0;
  const pass = createInput();
  pass.passQueued = true;
  stepWorld(w2, pass, STEP);
  if (w2.ball.owner) failures.push('self-check: the pass never left the striker');
  if (Math.hypot(w2.ball.vx, w2.ball.vy) < 100) failures.push('self-check: the pass had no pace');

  // A ball crossing the right line inside the mouth is an Ember goal.
  const w3 = createWorld(7);
  startGame(w3);
  w3.ball.owner = null;
  w3.ball.x = PITCH.x + PITCH.width - 10;
  w3.ball.y = PITCH.y + PITCH.height / 2;
  w3.ball.vx = 700;
  w3.ball.vy = 0;
  const gev = stepWorld(w3, createInput(), STEP);
  if (!(gev & EVENT_GOAL_HOME)) failures.push('self-check: the ball crossed the Azure line and no goal was given');
  if (w3.scoreHome !== 1) failures.push(`self-check: Ember score is ${w3.scoreHome} after a goal`);
  if (w3.goalBanner <= 0 || w3.kickoffTimer <= 0) failures.push('self-check: no goal banner or kickoff wait after the goal');

  // The kickoff resets the teams and the ball.
  const idle = createInput();
  for (let i = 0; i < 3 / STEP && w3.kickoffTimer > 0; i += 1) stepWorld(w3, idle, STEP);
  if (w3.kickoffTimer > 0) failures.push('self-check: the kickoff wait never ended');
  if (w3.ball.x !== PITCH.x + PITCH.width / 2) failures.push('self-check: the kickoff did not put the ball back on the centre spot');
  if (w3.scoreHome !== 1) failures.push('self-check: the kickoff changed the score');

  // A ball crossing the left line inside the mouth is an Azure goal.
  const w4 = createWorld(7);
  startGame(w4);
  w4.ball.owner = null;
  w4.ball.x = PITCH.x + 10;
  w4.ball.y = PITCH.y + PITCH.height / 2;
  w4.ball.vx = -700;
  w4.ball.vy = 0;
  const gev4 = stepWorld(w4, createInput(), STEP);
  if (!(gev4 & EVENT_GOAL_AWAY)) failures.push('self-check: the ball crossed the Ember line and no Azure goal was given');
  if (w4.scoreAway !== 1) failures.push(`self-check: Azure score is ${w4.scoreAway} after a goal`);

  // Full time: the whistle blows at 90:00 and the match ends.
  const w5 = createWorld(7);
  startGame(w5);
  w5.clock = 89.99;
  const oev = stepWorld(w5, createInput(), STEP);
  if (w5.phase !== 'over' || !(oev & EVENT_OVER)) failures.push(`self-check: no full time at 90:00 (phase ${w5.phase})`);

  // The goalkeepers stay home by their own line.
  const w6 = createWorld(7);
  startGame(w6);
  const gk = w6.players.find((p) => p.team === 'home' && p.role === 'gk');
  const gkX0 = gk.x;
  for (let i = 0; i < 5 / STEP; i += 1) stepWorld(w6, createInput(), STEP);
  if (Math.abs(gk.x - gkX0) > 60) failures.push('self-check: the Ember goalkeeper wandered off his line');

  // A restart resets the match.
  startGame(w);
  if (w.phase !== 'playing' || w.scoreHome !== 0 || w.scoreAway !== 0 || w.clock !== 0) {
    failures.push('self-check: restarting did not reset the match');
  }

  // Determinism: the same seed builds the same crowd twice.
  const a = createWorld(42);
  const b = createWorld(42);
  const same = a.crowd.every((c, i) => c.x === b.crowd[i].x && c.y === b.crowd[i].y && c.color === b.crowd[i].color);
  if (!same) failures.push('self-check: same seed built different crowds');

  // The shot scenes: the end scene must reach full time, the goal scene
  // must score for Ember, the others must stage play.
  const end = createWorld(1);
  startGame(end);
  const endScene = stageShot('end', end);
  if (end.phase !== 'over') failures.push(`self-check: the end scene did not reach full time (phase ${end.phase})`);
  if (endScene.screen !== 'over') failures.push('self-check: end scene did not stage the over screen');
  const goal = createWorld(1);
  startGame(goal);
  const goalScene = stageShot('goal', goal);
  if (goal.goalScorer !== 'home' || goal.scoreHome < 1) failures.push(`self-check: the goal scene did not score for Ember (scorer ${goal.goalScorer}, ${goal.scoreHome}–${goal.scoreAway})`);
  if (goalScene.screen !== 'play') failures.push('self-check: goal scene did not stage the play screen');
  const play = createWorld(1);
  startGame(play);
  const playScene = stageShot('play', play);
  if (playScene.screen !== 'play') failures.push('self-check: play scene did not stage the play screen');
  if (play.clock < 33) failures.push(`self-check: play scene clock is ${formatClock(play)}, the match never ran`);

  if (failures.length > 0) {
    for (const f of failures) console.error(f);
    process.exit(1);
  }
  console.log('self-check ok: 10 players, striker runs/shoots/passes, both goals count, kickoff resets, full time at 90:00, keeper stays home, seed deterministic, all 4 shot scenes stage');
}

selfCheck();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all,
// or a path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isPngOrJpeg(path) {
  const head = readFileSync(path).subarray(0, 8);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/** Every refusal the entry would meet, in plain words, before buildDossier. */
function localRefusals() {
  const found = [];
  const gameDir = join(out, 'game');
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else {
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (statSync(index).size > 1024 * 1024) found.push('dossier cap: game/index.html is over 1 MiB');
    let entries = 0;
    let bytes = 0;
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        entries += 1;
        if (st.isDirectory()) walk(p);
        else bytes += st.size;
      }
    };
    walk(gameDir);
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${entries} entries (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  }
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > caps.screenshots.max) found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    for (const name of shots) {
      const p = join(shotsDir, name);
      if (statSync(p).size > caps.screenshots.max_bytes) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
      if (!isPngOrJpeg(p)) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}

const refused = localRefusals();
if (refused.length > 0) {
  for (const line of refused) console.error(line);
  process.exit(1);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written: ${out}/dossier.json`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
