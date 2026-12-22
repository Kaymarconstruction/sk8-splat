// MODE_HALFPIPE — Stage 1-2 Main Halfpipe Bowl ("SPLAAAT!" Trick Jam)
// Atari / retro Olympic vert trick score jam: hit 1,500 PTS or 3 CLEAN TRICKS!
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow, textWidth } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';

const W = 480, H = 320;
const BOWL_L = 56, BOWL_R = 424, COPING_Y = 166, FLOOR_Y = 266;
const TARGET_SCORE = 1500, TARGET_TRICKS = 3;

function bowlY(x) {
  if (x <= BOWL_L) return COPING_Y;
  if (x >= BOWL_R) return COPING_Y;
  const cx = (BOWL_L + BOWL_R) / 2;
  const half = (BOWL_R - BOWL_L) / 2;
  const u = (x - cx) / half; // -1..1
  return FLOOR_Y - (FLOOR_Y - COPING_Y) * Math.pow(Math.abs(u), 2.35);
}

export function createHalfpipe(charId, onClear) {
  let x = W / 2, y = FLOOR_Y, vx = 3.2, vy = 0;
  let airborne = false, dir = 1, tick = 0;
  let jamScore = 0, cleanTricks = 0, combo = 1;
  let trickUsedInAir = false, airTricks = [], trickAnimT = 0, trickAngle = 0;
  let clearT = 0, spotlightT = 0, shakeT = 0;
  const particles = [], popups = [];

  // Floating ? drip targets above left & right coping
  const targets = [
    { x: 64, y: 96, active: true, respawn: 0 },
    { x: 416, y: 96, active: true, respawn: 0 },
    { x: 112, y: 74, active: true, respawn: 0 },
    { x: 368, y: 74, active: true, respawn: 0 },
  ];

  function burst(px, py, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 2.6;
      particles.push({ x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, c: color, life: 22 + Math.random() * 14 });
    }
  }

  function popup(px, py, text, color = PAL.yellow) {
    popups.push({ x: px, y: py, text, color, life: 52 });
  }

  function update(inp, addScore) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (trickAnimT > 0) trickAnimT--;

    if (clearT > 0) {
      clearT++;
      spotlightT++;
      if (clearT > 95) onClear();
      return;
    }

    // Respawn floating ? targets
    for (const tg of targets) {
      if (!tg.active) { tg.respawn--; if (tg.respawn <= 0) tg.active = true; }
    }

    if (!airborne) {
      // Slope-assisted acceleration inside the U-bowl
      const cx = W / 2;
      const slopePush = ((cx - x) / ((BOWL_R - BOWL_L) / 2)) * 0.28;
      vx += slopePush;

      if (inp.held('left')) { vx -= 0.24; dir = -1; }
      if (inp.held('right')) { vx += 0.24; dir = 1; }

      // Pump boost when pressing down or ollie near walls!
      const nearWall = x < BOWL_L + 65 || x > BOWL_R - 65;
      if ((inp.held('down') || inp.hit('ollie')) && nearWall) {
        vx += Math.sign(vx || dir) * 0.34;
        if (tick % 6 === 0) burst(x, y, PAL.cyan, 3);
      }

      vx = Math.max(-7.8, Math.min(7.8, vx));
      x += vx;
      if (Math.abs(vx) > 0.2) dir = Math.sign(vx);
      y = bowlY(x);

      // Launch into vert air at either coping!
      if (x <= BOWL_L + 6 && vx < -2.4) {
        airborne = true;
        x = BOWL_L + 6;
        vy = -Math.min(6.8, 4.6 + Math.abs(vx) * 0.38);
        vx = 0.35; // gentle drift back into bowl
        trickUsedInAir = false; airTricks = []; trickAngle = 0;
        sfx.ollie();
        burst(x, COPING_Y, PAL.lime, 8);
      } else if (x >= BOWL_R - 6 && vx > 2.4) {
        airborne = true;
        x = BOWL_R - 6;
        vy = -Math.min(6.8, 4.6 + Math.abs(vx) * 0.38);
        vx = -0.35;
        trickUsedInAir = false; airTricks = []; trickAngle = 0;
        sfx.ollie();
        burst(x, COPING_Y, PAL.lime, 8);
      } else if (inp.hit('ollie') && Math.abs(x - cx) < 110) {
        // Center mini-ollie pop
        airborne = true;
        vy = -5.4;
        trickUsedInAir = false; airTricks = []; trickAngle = 0;
        sfx.ollie();
      }
    } else {
      // Airborne vert physics
      if (inp.held('left')) vx -= 0.08;
      if (inp.held('right')) vx += 0.08;
      vx = Math.max(-4.5, Math.min(4.5, vx));
      x = Math.max(BOWL_L - 8, Math.min(BOWL_R + 8, x + vx));
      vy += 0.22;
      y = Math.max(54, y + vy);

      // Mid-air tricks!
      if (y < COPING_Y + 6 && airTricks.length < 2) {
        let trick = null;
        const highApex = y < 96;
        if (inp.hit('splat')) trick = highApex ? { name: 'PRISM SPLAT 360!', pts: 500, c: PAL.magenta } : { name: 'SPLAT-SPIN!', pts: 400, c: PAL.magenta };
        else if (inp.hit('ollie')) trick = highApex ? { name: 'PRISM KICKFLIP!', pts: 450, c: PAL.lime } : { name: 'KICKFLIP!', pts: 300, c: PAL.lime };
        else if (inp.hit('down')) trick = { name: 'INDY GRAB!', pts: 250, c: PAL.cyan };

        if (trick) {
          trickUsedInAir = true;
          airTricks.push(trick);
          trickAnimT = 18;
          sfx.trick();
          shakeT = 4;
          burst(x, y - 16, trick.c, 12);
          popup(x, y - 34, trick.name, trick.c);
        }
      }

      if (trickAnimT > 0) trickAngle += 0.42;

      // Smash floating ? drip targets!
      for (const tg of targets) {
        if (!tg.active) continue;
        if (Math.abs(x - tg.x) < 22 && Math.abs((y - 16) - tg.y) < 22) {
          tg.active = false; tg.respawn = 140;
          sfx.mega();
          const pts = 250 * combo;
          jamScore += pts;
          addScore(pts);
          burst(tg.x, tg.y, PAL.yellow, 14);
          popup(tg.x, tg.y - 12, '+' + pts + ' DRIP!', PAL.yellow);
        }
      }

      // Land back on bowl
      const surf = bowlY(x);
      if (vy > 0 && y >= surf) {
        y = surf;
        airborne = false;
        trickAngle = 0;
        sfx.land();
        if (trickUsedInAir) {
          const basePts = airTricks.reduce((s, t) => s + t.pts, 0);
          const total = basePts * combo;
          jamScore += total;
          addScore(total);
          cleanTricks++;
          combo = Math.min(8, combo + 1);
          shakeT = 6;
          burst(x, y, PAL.yellow, 14);
          popup(x, y - 30, 'LANDED! +' + total + ' (x' + combo + ')', PAL.yellow);
        }
        // Maintain strong downhill momentum into the bowl!
        vx = x < W / 2 ? Math.max(4.6, Math.abs(vy) * 0.85) : -Math.max(4.6, Math.abs(vy) * 0.85);
        vy = 0;

        if (jamScore >= TARGET_SCORE || cleanTricks >= TARGET_TRICKS) {
          clearT = 1;
          sfx.spotlight();
          sfx.win();
          popup(W / 2, 118, 'SPLAAAT!! JAM CLEAR!', PAL.lime);
          burst(W / 2, 130, PAL.lime, 28);
          burst(W / 2, 130, PAL.magenta, 20);
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.55; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function draw(ctx, art, i1) {
    ctx.save();
    if (shakeT > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));

    // 1. Vibrant Midnight Splat Festival Parallax
    const bg = art.bgSets[charId] || art.bgSets.alien || [];
    for (const l of bg) {
      if (l && l.img) ctx.drawImage(l.img, 0, 0);
    }

    // Spotlights beam behind Prism Core
    ctx.save();
    const beamAlpha = clearT > 0 ? 0.34 : 0.14;
    ctx.fillStyle = `rgba(92,255,59,${beamAlpha})`;
    ctx.beginPath(); ctx.moveTo(80, 0); ctx.lineTo(W / 2 - 36, 175); ctx.lineTo(W / 2 + 36, 175); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,43,214,${beamAlpha})`;
    ctx.beginPath(); ctx.moveTo(W - 80, 0); ctx.lineTo(W / 2 - 36, 175); ctx.lineTo(W / 2 + 36, 175); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Prism Core hovering at center stage!
    i1.drawPrismCore(ctx, tick * 0.14, W / 2, 134 + Math.sin(tick * 0.08) * 4, 1);

    // Cheering Crowd on left & right decks
    const crowdKey = (Math.floor(tick / 12) % 2) ? 'crowd_1' : 'crowd_0';
    i1.drawLandmark(ctx, crowdKey, 30, COPING_Y);
    i1.drawLandmark(ctx, crowdKey, W - 30, COPING_Y);

    // 2. U-Bowl Halfpipe Structure
    ctx.fillStyle = '#120c24';
    ctx.beginPath();
    ctx.moveTo(0, COPING_Y);
    for (let px = 0; px <= W; px += 4) ctx.lineTo(px, bowlY(px));
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fill();

    // Neon rim + grid stripes
    ctx.strokeStyle = PAL.cyan;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let px = 0; px <= W; px += 4) {
      const py = bowlY(px);
      if (px === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Magenta coping caps
    ctx.fillStyle = PAL.magenta;
    ctx.fillRect(BOWL_L - 6, COPING_Y - 2, 10, 5);
    ctx.fillRect(BOWL_R - 4, COPING_Y - 2, 10, 5);

    // 3. Floating ? Drip Targets
    for (const tg of targets) {
      if (!tg.active) continue;
      const bob = Math.sin(tick * 0.1 + tg.x) * 3;
      drawFrame(ctx, art.sheets.tiles, 'drip_block', tg.x - 8, tg.y - 8 + bob, false, tick / 10);
    }

    // 4. Player Skater
    const skSheet = art.sheets[charId] || art.sheets.alien;
    const animName = airborne ? (trickAnimT > 0 ? 'throw' : 'ollie') : 'skate';
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y - skSheet.fh / 2));
    if (trickAngle) ctx.rotate(trickAngle * dir);
    drawFrame(ctx, skSheet, animName, -skSheet.fw / 2, -skSheet.fh / 2, dir < 0, tick / 8);
    ctx.restore();

    // 5. Particles & Popups
    for (const p of particles) {
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    }
    for (const { pop: pop, y: py_ } of layoutPopups(popups.map((q) => ({ ...q, x: q.x })))) {
      drawTextShadow(ctx, pop.text, Math.round(pop.x - pop.text.length * 3), Math.round(py_), pop.color, 1);
    }

    // 6. Halfpipe Jam Progress Bar
    if (globalThis.__SK8_ROUND) {
      // Compact two-line panel raised into the circular safe zone
      ctx.fillStyle = 'rgba(7,6,13,0.85)';
      ctx.fillRect(124, 234, 232, 28);
      ctx.strokeStyle = PAL.lime; ctx.lineWidth = 1;
      ctx.strokeRect(124, 234, 232, 28);
      drawTextShadow(ctx, `JAM: ${jamScore}/${TARGET_SCORE}  TRICKS: ${cleanTricks}/${TARGET_TRICKS}  x${combo}`, W / 2, 238, PAL.yellow, '#07060d', 1, 'center');
      drawTextShadow(ctx, 'WALLS: LAUNCH - AIR: A/B/DOWN', W / 2, 250, PAL.cyan, '#07060d', 1, 'center');
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(7,6,13,0.85)';
    ctx.fillRect(10, H - 30, W - 20, 22);
    ctx.strokeStyle = PAL.lime; ctx.lineWidth = 1;
    ctx.strokeRect(10, H - 30, W - 20, 22);
    drawTextShadow(ctx, `JAM: ${jamScore}/${TARGET_SCORE}  TRICKS: ${cleanTricks}/${TARGET_TRICKS}  x${combo}`, 18, H - 24, PAL.yellow, 1);
    drawTextShadow(ctx, 'WALLS: LAUNCH - AIR: A/B/DOWN', 238, H - 24, PAL.cyan, 1);

    ctx.restore();
  }

  return { update, draw, getCombo: () => combo, getProgress: () => Math.min(1, Math.max(jamScore / TARGET_SCORE, cleanTricks / TARGET_TRICKS)) };
}
