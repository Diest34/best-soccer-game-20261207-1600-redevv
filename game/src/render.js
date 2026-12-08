// EMBER CUP — Dawn Derby. The renderer. Everything is drawn in code on one
// canvas: a dawn sky over the stands, a crowd of dots, ad boards, a striped
// pitch with its lines and two netted goals, two teams of numbered players,
// the ball, the scoreboard and the clock. No images, no network — the same
// picture the player sees is what the screenshots capture.
import { FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TITLE_FONT } from './config.js';
import { formatClock, resultText } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CX = PITCH.x + PITCH.width / 2;
const CY = PITCH.y + PITCH.height / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  // The bitmap is the logical playfield: 1280x720 drawing units map 1:1,
  // and CSS stretches it to the window. Without this the canvas stays its
  // 300x150 default and only the top-left corner of the pitch is ever seen.
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  function drawSkyAndStands(world) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.35, PALETTE.skyMid);
    g.addColorStop(0.55, PALETTE.skyLow);
    g.addColorStop(0.56, PALETTE.stands);
    g.addColorStop(1, PALETTE.stands);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // The dawn sun, low over the far stand.
    const sun = ctx.createRadialGradient(880, 52, 4, 880, 52, 90);
    sun.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
    sun.addColorStop(0.4, 'rgba(255, 190, 110, 0.55)');
    sun.addColorStop(1, 'rgba(255, 190, 110, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(760, 0, 260, 150);
    // The crowd, a dot each.
    for (const dot of world.crowd) {
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Ad boards around the pitch.
    ctx.fillStyle = PALETTE.board;
    ctx.fillRect(PITCH.x - 14, PITCH.y - 22, PITCH.width + 28, 16);
    ctx.fillRect(PITCH.x - 14, PITCH.y + PITCH.height + 6, PITCH.width + 28, 16);
    ctx.fillStyle = PALETTE.boardText;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER CUP  ·  DAWN DERBY  ·  MAKE.FUN', CX, PITCH.y - 14);
    ctx.fillText('RED DEVILS ENERGY  ·  AZURE AIRLINES  ·  SUNRISE SPORTS', CX, PITCH.y + PITCH.height + 14);
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 14;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CX, PITCH.y);
    ctx.lineTo(CX, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX, CY, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CX, CY, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and goal areas, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 170;
      ctx.strokeRect(x0, CY - 130, 170, 260);
      const gx0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 70;
      ctx.strokeRect(gx0, CY - 70, 70, 140);
      // Penalty spot and arc.
      const sx = side === 0 ? PITCH.x + 120 : PITCH.x + PITCH.width - 120;
      ctx.beginPath();
      ctx.arc(sx, CY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, CY, 62, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, Math.PI * 1.5],
      [PITCH.x, PITCH.y + PITCH.height, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const left = side === 0;
      const x0 = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const y0 = CY - GOAL.mouth / 2;
      // Net, a faint mesh.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0 + (i * GOAL.depth) / 4, y0);
        ctx.lineTo(x0 + (i * GOAL.depth) / 4, y0 + GOAL.mouth);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, y0 + (i * GOAL.mouth) / 6);
        ctx.lineTo(x0 + GOAL.depth, y0 + (i * GOAL.mouth) / 6);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(left ? PITCH.x : PITCH.x + PITCH.width, y0);
      ctx.lineTo(x0, y0);
      ctx.lineTo(x0, y0 + GOAL.mouth);
      ctx.lineTo(left ? PITCH.x : PITCH.x + PITCH.width, y0 + GOAL.mouth);
      ctx.stroke();
    }
  }

  function drawPlayer(p, world) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ellipse(ctx, p.x + 2, p.y + PLAYER.radius - 2, PLAYER.radius, 5);
    ctx.fill();
    const shirt = p.team === 'home' ? PALETTE.home : PALETTE.away;
    const dark = p.team === 'home' ? PALETTE.homeDark : PALETTE.awayDark;
    // Body.
    ctx.fillStyle = shirt;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head band and number.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // The human's marker: a white ring and a little arrow above.
    if (p.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 14);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 24);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 24);
      ctx.closePath();
      ctx.fill();
    }
    // Goalkeeper gloves: a pale ring.
    if (p.role === 'gk') {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius - 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBall(world) {
    const b = world.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(ctx, b.x + 3, b.y + 7, 10, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + world.elapsed * 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 6.5, b.y + Math.sin(a) * 6.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboard(world) {
    const w = 560;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(12,10,22,0.92)';
    rr(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.7)';
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.home;
    ctx.fillText('EMBER', x + 150, y + h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.away;
    ctx.fillText('AZURE', x + w - 150, y + h / 2 + 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${world.scoreHome} — ${world.scoreAway}`, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(formatClock(world), x + w / 2, y + h - 4);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText('EMBER CUP · DAWN DERBY', x + w / 2, y + 11);
  }

  function drawControlsHint() {
    ctx.fillStyle = PALETTE.text;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows — run   ·   SPACE — shoot   ·   X — pass   ·   click — shoot there   ·   P — pause   ·   M — mute', FIELD.width / 2, FIELD.height - 26);
  }

  function drawGoalBanner(world) {
    if (world.goalBanner <= 0 || !world.goalScorer) return;
    const scorer = world.goalScorer === 'home' ? 'EMBER REDS' : 'AZURE BLUES';
    const color = world.goalScorer === 'home' ? PALETTE.home : PALETTE.away;
    ctx.fillStyle = 'rgba(10,8,18,0.55)';
    ctx.fillRect(0, CY - 92, FIELD.width, 184);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 84px ${TITLE_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', FIELD.width / 2, CY - 28);
    ctx.fillStyle = color;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${scorer} SCORE  ·  ${world.scoreHome} — ${world.scoreAway}`, FIELD.width / 2, CY + 42);
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,8,20,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 96px ${TITLE_FONT}`;
    ctx.fillText('EMBER CUP', FIELD.width / 2, 218);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${TITLE_FONT}`;
    ctx.fillText('— DAWN DERBY —', FIELD.width / 2, 292);
    ctx.font = `21px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Ember Reds vs Azure Blues · five a side · ninety minutes at dawn', FIELD.width / 2, 344);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('You are Ember #9, Rook the striker. Beat the Blues before full time.', FIELD.width / 2, 388);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `17px ${FONT}`;
      ctx.fillText(`Best win so far: by ${best} goal${best === 1 ? '' : 's'}`, FIELD.width / 2, 424);
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const pulse = 0.75 + 0.25 * Math.sin(world.elapsed * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press Enter or click to kick off', FIELD.width / 2, 486);
    ctx.globalAlpha = 1;
    drawControlsHint();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,8,20,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 64px ${TITLE_FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Esc to play on · R to restart the match', FIELD.width / 2, FIELD.height / 2 + 40);
  }

  function drawOver(world) {
    ctx.fillStyle = 'rgba(10,8,20,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, FIELD.width / 2 - 330, 150, 660, 340, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    rr(ctx, FIELD.width / 2 - 330, 150, 660, 340, 18);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 30px ${TITLE_FONT}`;
    ctx.fillText('FULL TIME', FIELD.width / 2, 196);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${TITLE_FONT}`;
    ctx.fillText(resultText(world), FIELD.width / 2, 258);
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillStyle = PALETTE.home;
    ctx.textAlign = 'right';
    ctx.fillText('EMBER', FIELD.width / 2 - 90, 330);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.away;
    ctx.fillText('AZURE', FIELD.width / 2 + 90, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${world.scoreHome} — ${world.scoreAway}`, FIELD.width / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    const line = world.scoreHome > world.scoreAway
      ? 'The cup is Ember\'s — the dawn crowd sings your name, Rook.'
      : world.scoreHome < world.scoreAway
        ? 'Azure take the dawn. The Reds will want a rematch.'
        : 'Nobody takes the dawn derby — honours even at the whistle.';
    for (const [i, l] of wrapText(ctx, line, 560).entries()) {
      ctx.fillText(l, FIELD.width / 2, 392 + i * 24);
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Press R or click to play again', FIELD.width / 2, 452);
  }

  function draw(world, screen, best) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawSkyAndStands(world);
    drawPitch();
    drawGoals();
    for (const p of world.players) drawPlayer(p, world);
    drawBall(world);
    drawScoreboard(world);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(world);
    else {
      drawGoalBanner(world);
      if (world.goalBanner <= 0) drawControlsHint();
    }
  }

  return { draw };
}
