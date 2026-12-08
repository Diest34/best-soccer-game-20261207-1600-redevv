// EMBER CUP — Dawn Derby. Boot and the one loop: input is read every frame,
// the world advances in fixed 1/60 s steps (several in a slow frame, none in
// a fast one), and the renderer paints what is there. The game moves between
// four screens: title, play, paused and over. WASD or arrows run, Space
// shoots, X passes, a click shoots toward the point, R restarts, P pauses,
// M mutes.
//
// ?seed=N fixes the crowd and the AI's jitter. ?shot=start|play|goal|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_OVER, EVENT_PASS, EVENT_SHOT, EVENT_STEAL, formatClock, startGame, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createBrowserInput, pollDirections } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { createShotWorld, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = shot ? createShotWorld(seed) : createWorld(seed);
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best win then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const { input, takeActions, readKeys } = createBrowserInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function launch() {
    sound.unlock();
    startGame(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.whistle();
    announce('Kick off. Ember Reds against Azure Blues. You are number 9, Rook the striker.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    sound.fullTime();
    const diff = world.scoreHome - world.scoreAway;
    if (diff > best) {
      best = diff;
      saveBest(best);
    }
    announce(`Full time. Ember ${world.scoreHome}, Azure ${world.scoreAway}. ${formatClock(world)}. Press R or click to play again.`);
  }

  function handleActions() {
    const actions = takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) launch();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) launch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.elapsed += STEP;
      return;
    }
    pollDirections(input, readKeys());
    const events = stepWorld(world, input, STEP);
    if (events & EVENT_SHOT) sound.kick();
    if (events & EVENT_PASS) sound.pass();
    if (events & EVENT_STEAL) sound.steal();
    if (events & EVENT_GOAL_HOME) {
      sound.goal();
      announce(`GOAL! Ember Reds score. Ember ${world.scoreHome}, Azure ${world.scoreAway}.`);
    }
    if (events & EVENT_GOAL_AWAY) {
      sound.whistle();
      announce(`Azure Blues score. Ember ${world.scoreHome}, Azure ${world.scoreAway}.`);
    }
    if (events & EVENT_OVER) endGame();
    input.clicked = false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Cup, Dawn Derby. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
