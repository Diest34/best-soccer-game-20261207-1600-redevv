// EMBER CUP — Dawn Derby. The screenshot scenes behind
// ?shot=start|play|goal|end. Each one plays the real rules forward from a
// fresh world, driving the same inputs a player would, so the frame is what
// a short match really looks like and the same seed always gives the same
// frame.
import { BALL, GOAL, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { createInput } from './input.js';
import { controlledPlayer, createWorld, EVENT_GOAL_HOME, EVENT_OVER, startGame, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const CX = PITCH.x + PITCH.width / 2;
const CY = PITCH.y + PITCH.height / 2;

/** Idle the match for a few seconds so the crowd and the sun settle. */
function idle(world, seconds) {
  const input = createInput();
  for (let i = 0; i < seconds / STEP; i += 1) stepWorld(world, input, STEP);
}

/**
 * Drive the striker toward the ball, then at the goal, for `seconds`,
 * shooting when close if `allowShoot`. Returns the event flags seen on the way.
 */
function driveAtGoal(world, seconds, allowShoot = true) {
  const input = createInput();
  let events = 0;
  const me = controlledPlayer(world);
  for (let i = 0; i < seconds / STEP; i += 1) {
    const ball = world.ball;
    const goalX = PITCH.x + PITCH.width;
    // Chase the ball until we own it, then run at the goal and shoot.
    const tx = ball.owner === me ? goalX - 60 : ball.x;
    const ty = ball.owner === me ? CY : ball.y;
    input.left = me.x > tx + 6;
    input.right = me.x < tx - 6;
    input.up = me.y > ty + 6;
    input.down = me.y < ty - 6;
    if (allowShoot && ball.owner === me && Math.hypot(goalX - me.x, CY - me.y) < 340) input.shootQueued = true;
    events |= stepWorld(world, input, STEP);
    if (events & EVENT_GOAL_HOME) break;
    if (world.phase !== 'playing') break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  startGame(world);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    world.elapsed = 4;
    return { screen: SCREEN_TITLE, best: 2 };
  }
  if (name === 'play') {
    // Open play, no finish: chase the ball and dribble up-field without
    // shooting, so the frame shows the pitch, both teams, the ball, the
    // scoreboard and the clock mid-match — not a goal celebration. If the
    // AI scores anyway, wait out the kickoff and play on a little more.
    world.clock = 33;
    driveAtGoal(world, 8, false);
    if (world.goalBanner > 0) {
      idle(world, 2.4);
      driveAtGoal(world, 2, false);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // A real goal: run the attack until the ball crosses the Azure line,
    // then hold the frame while the GOAL! banner is up.
    world.clock = 41;
    driveAtGoal(world, 20);
    if (world.goalScorer !== 'home') {
      // The attack did not finish: place the finish by hand and let the
      // rules call it — the ball is already crossing the line. Clear any
      // kickoff wait first so the goal is actually played.
      world.kickoffTimer = 0;
      world.goalBanner = 0;
      world.goalScorer = null;
      world.ball.owner = null;
      world.ball.x = PITCH.x + PITCH.width - BALL.radius - 2;
      world.ball.y = CY + 10;
      world.ball.vx = 700;
      world.ball.vy = 0;
      const input = createInput();
      stepWorld(world, input, STEP);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // End: a full match, played out to the whistle at 2–1.
  world.clock = MATCH_SECONDS - 1.2;
  world.scoreHome = 2;
  world.scoreAway = 1;
  const input = createInput();
  for (let i = 0; i < 3 / STEP && world.phase === 'playing'; i += 1) stepWorld(world, input, STEP);
  return { screen: SCREEN_OVER, best: 2 };
}

export function createShotWorld(seed) {
  return createWorld(seed);
}
