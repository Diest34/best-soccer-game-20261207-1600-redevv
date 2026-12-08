// EMBER CUP — Dawn Derby. The game's rules and state, with no drawing and
// no browser in it: two 5-a-side teams on a striped pitch, a ball with
// friction and bounces, dribbling, shooting, passing, tackles, goalkeepers
// who guard the line and dive, a 90-second match clock, goals and full time.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { AI, BALL, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_OVER = 16;
export const EVENT_STEAL = 64;

const CX = PITCH.x + PITCH.width / 2;
const CY = PITCH.y + PITCH.height / 2;
const MOUTH_TOP = CY - GOAL.mouth / 2;
const MOUTH_BOTTOM = CY + GOAL.mouth / 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Formation spots for one team; `attackRight` true for the Ember Reds. */
function formation(attackRight) {
  const s = attackRight ? 1 : -1;
  const gx = attackRight ? PITCH.x + 46 : PITCH.x + PITCH.width - 46;
  return [
    { role: 'gk', num: 1, x: gx, y: CY },
    { role: 'df', num: 4, x: CX - 260 * s, y: CY - 150 },
    { role: 'df', num: 5, x: CX - 260 * s, y: CY + 150 },
    { role: 'fw', num: 7, x: CX - 110 * s, y: CY - 90 },
    { role: 'fw', num: 9, x: CX - 110 * s, y: CY + 90 },
  ];
}

function makePlayer(team, spot, controlled) {
  return {
    team, role: spot.role, num: spot.num,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    homeX: spot.x, homeY: spot.y,
    controlled, kickCd: 0, stealCd: 0, think: 0, faceX: team === 'home' ? 1 : -1, faceY: 0,
  };
}

export function createWorld(seed) {
  const random = createRandom(seed ?? 7);
  const players = [];
  for (const spot of formation(true)) players.push(makePlayer('home', spot, spot.num === 9));
  for (const spot of formation(false)) players.push(makePlayer('away', spot, false));

  // The dawn crowd: fixed dots in the stands, drawn by the renderer.
  const crowd = [];
  const crowdColors = ['#e8b64c', '#4fc3f7', '#e5534b', '#f2f2f2', '#ff8a5c'];
  for (let i = 0; i < 420; i += 1) {
    const band = i % 4;
    let x; let y;
    if (band === 0) { x = 20 + random() * 1240; y = 12 + random() * 66; }
    else if (band === 1) { x = 20 + random() * 1240; y = 652 + random() * 56; }
    else if (band === 2) { x = 8 + random() * 56; y = 96 + random() * 548; }
    else { x = 1216 + random() * 56; y = 96 + random() * 548; }
    crowd.push({ x, y, color: crowdColors[Math.floor(random() * crowdColors.length)], r: 2 + random() * 2.5 });
  }

  const state = {
    players,
    ball: { x: CX, y: CY, vx: 0, vy: 0, owner: null },
    scoreHome: 0,
    scoreAway: 0,
    clock: 0,
    phase: 'title',
    goalBanner: 0,
    goalScorer: null,
    kickoffTimer: 0,
    elapsed: 0,
    crowd,
    random,
  };
  return state;
}

/** Put every player on its formation spot and the ball on the centre spot. */
function resetPositions(world) {
  for (const p of world.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.kickCd = 0; p.stealCd = 0;
    p.faceX = p.team === 'home' ? 1 : -1; p.faceY = 0;
  }
  world.ball.x = CX;
  world.ball.y = CY;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = null;
}

export function startGame(world) {
  resetPositions(world);
  world.scoreHome = 0;
  world.scoreAway = 0;
  world.clock = 0;
  world.elapsed = 0;
  world.phase = 'playing';
  world.goalBanner = 0;
  world.goalScorer = null;
  world.kickoffTimer = 0;
}

export function controlledPlayer(world) {
  return world.players.find((p) => p.controlled) ?? null;
}

/** The match clock as fans read it: one real second is one match minute. */
export function formatClock(world) {
  const minutes = Math.floor(world.clock);
  const seconds = Math.floor((world.clock - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function resultText(world) {
  if (world.scoreHome > world.scoreAway) return 'EMBER WIN THE CUP';
  if (world.scoreHome < world.scoreAway) return 'AZURE WIN THE CUP';
  return 'A DAWN DRAW';
}

function clampToPitch(p) {
  p.x = Math.max(PITCH.x + PLAYER.radius, Math.min(PITCH.x + PITCH.width - PLAYER.radius, p.x));
  p.y = Math.max(PITCH.y + PLAYER.radius, Math.min(PITCH.y + PITCH.height - PLAYER.radius, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 4) { p.vx = 0; p.vy = 0; return; }
  p.vx = ((tx - p.x) / d) * speed;
  p.vy = ((ty - p.y) / d) * speed;
  p.faceX = (tx - p.x) / d;
  p.faceY = (ty - p.y) / d;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p);
}

function aimAtGoal(team, fromX, fromY) {
  const goalX = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  // Aim at the far post side the shooter is not standing on: shots corner.
  const targetY = CY + (fromY > CY ? -1 : 1) * (GOAL.mouth / 2 - 14);
  const d = Math.hypot(goalX - fromX, targetY - fromY) || 1;
  return { x: (goalX - fromX) / d, y: (targetY - fromY) / d };
}

function shootBall(world, shooter, dirX, dirY, speed) {
  world.ball.owner = null;
  world.ball.vx = dirX * speed;
  world.ball.vy = dirY * speed;
  // Nudge the ball out of the shooter's feet so it does not re-stick.
  world.ball.x = shooter.x + dirX * (PLAYER.radius + BALL.radius + 4);
  world.ball.y = shooter.y + dirY * (PLAYER.radius + BALL.radius + 4);
  shooter.kickCd = PLAYER.kickCooldown;
}

function nearestTeammate(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

function nearestTeammateToBall(world, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'gk') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function stepAI(world, p, dt) {
  const ball = world.ball;
  const random = world.random;
  p.think -= dt;
  const goalX = p.team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  const ownGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;

  if (p.role === 'gk') {
    // Guard the line, shuffle with the ball, dive when it comes close.
    const guardX = ownGoalX + (p.team === 'home' ? 34 : -34);
    let targetY = CY + (ball.y - CY) * 0.55;
    let speed = AI.gkSpeed;
    const ballComing = (p.team === 'home' ? ball.vx < -260 : ball.vx > 260)
      && dist(ball.x, ball.y, ownGoalX, CY) < 260;
    if (ballComing) {
      targetY = ball.y;
      speed = AI.gkSpeed * 1.5;
    }
    moveToward(p, guardX, targetY, speed, dt);
    return;
  }

  if (ball.owner === p) {
    // Dribble at the goal; shoot in range, pass now and then.
    const dGoal = dist(p.x, p.y, goalX, CY);
    if (dGoal < AI.shootRange && p.kickCd <= 0 && random() < 0.09) {
      const aim = aimAtGoal(p.team, p.x, p.y);
      shootBall(world, p, aim.x, aim.y, BALL.shootSpeed * (0.9 + random() * 0.2));
      return;
    }
    if (p.think <= 0) {
      p.think = 0.5 + random() * 0.8;
      if (random() < 0.3) {
        const mate = nearestTeammate(world, p);
        if (mate && p.kickCd <= 0) {
          const d = dist(p.x, p.y, mate.x, mate.y) || 1;
          shootBall(world, p, (mate.x - p.x) / d, (mate.y - p.y) / d, BALL.passSpeed);
        }
      }
    }
    moveToward(p, goalX, CY + (p.y - CY) * 0.4, AI.chaseSpeed, dt);
    return;
  }

  if (ball.owner && ball.owner.team === p.team) {
    // Support: push up-field of the ball carrier, stay onside of the play.
    const tx = p.homeX + (ball.x - CX) * 0.25;
    const ty = p.homeY + (ball.y - CY) * 0.35;
    moveToward(p, tx, ty, AI.chaseSpeed * 0.8, dt);
    return;
  }

  // The ball is loose or theirs: each team's nearest outfield player chases it.
  const chaser = nearestTeammateToBall(world, p.team);
  if (chaser === p) {
    moveToward(p, ball.x, ball.y, AI.chaseSpeed, dt);
  } else {
    // The rest hold shape, shading toward the ball.
    const tx = p.homeX + (ball.x - CX) * 0.15;
    const ty = p.homeY + (ball.y - CY) * 0.2;
    moveToward(p, tx, ty, AI.chaseSpeed * 0.7, dt);
  }
}

function stepBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner's feet.
    const o = ball.owner;
    const speed = Math.hypot(o.vx, o.vy);
    const fx = speed > 10 ? o.vx / speed : o.faceX;
    const fy = speed > 10 ? o.vy / speed : o.faceY;
    ball.x = o.x + fx * (PLAYER.radius + BALL.radius + 2);
    ball.y = o.y + fy * (PLAYER.radius + BALL.radius + 2);
    ball.vx = o.vx;
    ball.vy = o.vy;
    return 0;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 8) { ball.vx = 0; ball.vy = 0; }

  // Top and bottom boards.
  if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.7; }
  if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.7; }

  // Goal lines: a mouth means a goal, anything else bounces.
  const inMouth = ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM;
  if (ball.x < PITCH.x + BALL.radius) {
    if (inMouth && ball.vx < 0) return EVENT_GOAL_AWAY;
    ball.x = PITCH.x + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.7;
  }
  if (ball.x > PITCH.x + PITCH.width - BALL.radius) {
    if (inMouth && ball.vx > 0) return EVENT_GOAL_HOME;
    ball.x = PITCH.x + PITCH.width - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.7;
  }
  return 0;
}

function tryControl(world) {
  const ball = world.ball;
  if (ball.owner) return;
  if (Math.hypot(ball.vx, ball.vy) > BALL.dribbleSpeed) return;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < PLAYER.radius + BALL.radius + 6 && d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    ball.owner = best;
    // A goalkeeper who smothers it clears it up-field at once.
    if (best.role === 'gk') {
      const dirX = best.team === 'home' ? 1 : -1;
      shootBall(world, best, dirX, (world.random() - 0.5) * 0.8, BALL.passSpeed);
    }
  }
}

function trySteals(world) {
  const ball = world.ball;
  if (!ball.owner) return 0;
  let events = 0;
  for (const p of world.players) {
    if (p.team === ball.owner.team || p.stealCd > 0) continue;
    if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 8) {
      p.stealCd = AI.stealCooldown;
      if (world.random() < AI.stealChance) {
        ball.owner = p;
        ball.vx = (world.random() - 0.5) * 160;
        ball.vy = (world.random() - 0.5) * 160;
        events |= EVENT_STEAL;
      }
    }
  }
  return events;
}

function doGoal(world, scorer) {
  if (scorer === 'home') world.scoreHome += 1;
  else world.scoreAway += 1;
  world.goalScorer = scorer;
  world.goalBanner = 2.2;
  world.kickoffTimer = 2.2;
  world.ball.vx = 0;
  world.ball.vy = 0;
}

/**
 * Advance one fixed step. `input` is the plain object from input.js; the
 * human player is the Ember #9, everyone else is AI.
 */
export function stepWorld(world, input, dt) {
  if (world.phase !== 'playing') return 0;
  let events = 0;
  world.elapsed += dt;
  world.clock += dt;

  if (world.kickoffTimer > 0) {
    world.kickoffTimer -= dt;
    if (world.kickoffTimer <= 0) {
      resetPositions(world);
      world.goalBanner = 0;
      world.goalScorer = null;
    }
    if (world.clock >= MATCH_SECONDS) {
      world.phase = 'over';
      return EVENT_OVER;
    }
    return 0;
  }

  if (world.clock >= MATCH_SECONDS) {
    world.phase = 'over';
    return EVENT_OVER;
  }

  // The human: Ember #9, WASD/arrows, Space shoot, X pass, click shoots.
  const me = controlledPlayer(world);
  if (me) {
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (input.clicked && input.clickX >= 0) {
      // A click steers the striker toward the point for this step.
      const dx = input.clickX - me.x;
      const dy = input.clickY - me.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) { mx = dx / d; my = dy / d; }
    }
    const len = Math.hypot(mx, my) || 1;
    me.vx += (mx / len) * PLAYER.accel * dt;
    me.vy += (my / len) * PLAYER.accel * dt;
    const speed = Math.hypot(me.vx, me.vy);
    if (speed > PLAYER.speed) { me.vx = (me.vx / speed) * PLAYER.speed; me.vy = (me.vy / speed) * PLAYER.speed; }
    if (mx !== 0 || my !== 0) { me.faceX = mx / len; me.faceY = my / len; }
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    me.vx *= Math.max(0, 1 - 6 * dt);
    me.vy *= Math.max(0, 1 - 6 * dt);
    clampToPitch(me);

    if (world.ball.owner === me && me.kickCd <= 0) {
      if (input.shootQueued) {
        let dirX; let dirY;
        if (input.clicked && input.clickX >= 0) {
          const d = dist(me.x, me.y, input.clickX, input.clickY) || 1;
          dirX = (input.clickX - me.x) / d;
          dirY = (input.clickY - me.y) / d;
        } else {
          const aim = aimAtGoal('home', me.x, me.y);
          dirX = aim.x; dirY = aim.y;
        }
        shootBall(world, me, dirX, dirY, BALL.shootSpeed);
        events |= EVENT_SHOT;
      } else if (input.passQueued) {
        const mate = nearestTeammate(world, me);
        if (mate) {
          const d = dist(me.x, me.y, mate.x, mate.y) || 1;
          shootBall(world, me, (mate.x - me.x) / d, (mate.y - me.y) / d, BALL.passSpeed);
          events |= EVENT_PASS;
        }
      }
    }
  }
  input.shootQueued = false;
  input.passQueued = false;
  input.clicked = false;

  for (const p of world.players) {
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.stealCd = Math.max(0, p.stealCd - dt);
    if (!p.controlled) stepAI(world, p, dt);
  }

  tryControl(world);
  events |= trySteals(world);
  const goalEvent = stepBall(world, dt);
  if (goalEvent === EVENT_GOAL_HOME) { doGoal(world, 'home'); return events | EVENT_GOAL_HOME; }
  if (goalEvent === EVENT_GOAL_AWAY) { doGoal(world, 'away'); return events | EVENT_GOAL_AWAY; }
  return events;
}
