// EMBER CUP — Dawn Derby. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. */
export const PITCH = { x: 80, y: 100, width: 1120, height: 540 };
export const GOAL = { mouth: 120, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 90 real seconds; the clock reads them as 90 match minutes. */
export const MATCH_SECONDS = 90;

export const PLAYER = {
  radius: 14,
  speed: 330,
  accel: 2600,
  kickCooldown: 0.35,
  tackleCooldown: 0.3,
};

export const BALL = {
  radius: 9,
  friction: 1.6,
  maxSpeed: 980,
  shootSpeed: 780,
  passSpeed: 520,
  dribbleSpeed: 300,
};

export const AI = {
  chaseSpeed: 295,
  gkSpeed: 300,
  shootRange: 330,
  passChance: 0.012,
  stealChance: 0.5,
  stealCooldown: 0.4,
  reaction: 0.12,
};

export const PALETTE = {
  skyTop: '#2b1e4e',
  skyMid: '#c65a3c',
  skyLow: '#f2a65e',
  stands: '#241a33',
  crowdA: '#e8b64c',
  crowdB: '#4fc3f7',
  crowdC: '#e5534b',
  crowdD: '#f2f2f2',
  board: '#101018',
  boardText: '#ffd166',
  pitchA: '#3f9e4d',
  pitchB: '#379144',
  line: '#f5f5f0',
  home: '#e23b2e',
  homeDark: '#9e1f16',
  away: '#2e7fe2',
  awayDark: '#174a8f',
  ball: '#ffffff',
  text: '#f5f1e6',
  muted: '#cbbf9e',
  panel: 'rgba(16,12,28,0.88)',
  gold: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/** Where the best goal difference is kept between visits (this browser only). */
export const BEST_KEY = 'ember-cup.best-diff';
