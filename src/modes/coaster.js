// MODE_COASTER_GRIND — Stage 1-4 Elevated Magenta Rail Escape (Section 6)
// High-speed side-profile rollercoaster grind-n-slide to CHIPEE Overlook Ledge!
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups, clampRoundPopupX } from '../popups.js';
import { VOID_EXT_TILES } from '../issues/issue1_assets.js';

const W = 480, H = 320, TS = 16;
const GOAL_DIST = 5400; // ~26 seconds of tight arcade sprint
const TIERS = [118, 178, 232]; // Upper, Mid, Lower magenta rail heights

export function createCoaster(charId, onClear, onLoseLife, opts = {}) {
  const isSewer = opts.theme === 'sewer_chase';
  const isCamp = opts.theme === 'camp_coaster';
  const isOrbit = opts.theme === 'orbit_coaster' || opts.theme === 'starlight_breaker';
  const isVariety = opts.theme === 'starlight_breaker';
  const varietySet = new Set();
  let lastVarietyTrick = null;
  let staticFlashT = 0;
  const goalLabel = opts.goalLabel || 'OVERLOOK';
  const clearBanner = opts.clearBanner || 'CHIPEE OVERLOOK REACHED!';
  let chasmWarned = false;
  let dist = 0, speed = 3.5;
  let py = TIERS[1], vy = 0, onRail = true;
  let boostT = 0, boostCd = 0, invuln = 0, combo = 1, tick = 0, clearT = 0, shakeT = 0;
  const particles = [], popups = [];

  // Hand-crafted rollercoaster magenta rail segments (xStart, xEnd, tierIdx)
  const rails = [
    { x0: 0, x1: 680, y: TIERS[1] },
    { x0: 560, x1: 1120, y: TIERS[0] },
    { x0: 760, x1: 1460, y: TIERS[2] },
    { x0: 1220, x1: 1920, y: TIERS[1] },
    { x0: 1680, x1: 2380, y: TIERS[0] },
    { x0: 2040, x1: 2860, y: TIERS[2] },
    { x0: 2560, x1: 3320, y: TIERS[1] },
    { x0: 3040, x1: 3820, y: TIERS[0] },
    { x0: 3420, x1: 4220, y: TIERS[2] },
    { x0: 3920, x1: 4720, y: TIERS[1] },
    { x0: 4460, x1: 5120, y: TIERS[0] },
    { x0: 4820, x1: 5560, y: TIERS[1] },
  ];

  // Void Barriers (smash with B Splat-Boost or jump over!) & Void Skaters
  const obstacles = [
    { kind: 'barrier', x: 520, y: TIERS[1], alive: true },
    { kind: 'void_skater', x: 960, y: TIERS[2], alive: true },
    { kind: 'barrier', x: 1400, y: TIERS[1], alive: true },
    { kind: 'void_skater', x: 1860, y: TIERS[0], alive: true },
    { kind: 'barrier', x: 2340, y: TIERS[2], alive: true },
    { kind: 'void_skater', x: 2820, y: TIERS[1], alive: true },
    { kind: 'barrier', x: 3260, y: TIERS[0], alive: true },
    { kind: 'void_skater', x: 3740, y: TIERS[2], alive: true },
    { kind: 'barrier', x: 4200, y: TIERS[1], alive: true },
    { kind: 'void_skater', x: 4680, y: TIERS[0], alive: true },
    { kind: 'barrier', x: 5060, y: TIERS[1], alive: true },
  ];

  // Drip token streams along rails
  const tokens = [];
  for (const r of rails) {
    for (let tx = r.x0 + 64; tx < r.x1 - 48; tx += 44) {
      tokens.push({ x: tx, y: r.y - 20, taken: false });
    }
  }

  function burst(x, y, c, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 2.8;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, c, life: 18 + Math.random() * 12 });
    }
  }

  function popup(x, y, text, color = PAL.yellow) {
    popups.push({ x, y, text, color, life: 42 });
  }

  function recordVarietyTrick(trickName, addScore) {
    if (!isVariety) return;
    if (lastVarietyTrick === trickName && varietySet.size < 4) {
      staticFlashT = 18;
      sfx.glitchReset();
      popup(110, py - 42, 'LOOP STATIC! NEW TRICK!', PAL.lime);
      return;
    }
    lastVarietyTrick = trickName;
    if (!varietySet.has(trickName)) {
      varietySet.add(trickName);
      sfx.starZip();
      addScore(400);
      burst(110, py - 18, PAL.cyan, 12);
      popup(110, py - 42, trickName + '! (' + varietySet.size + '/4)', PAL.yellow);
      if (varietySet.size === 4) {
        popup(W / 2, 92, '4/4 VARIETY! 11:59 BARRIER SHATTERED!', PAL.lime);
        addScore(1200);
        shakeT = 10;
      }
    }
  }

  function update(inp, addScore, addToken) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (invuln > 0) invuln--;
    if (boostT > 0) boostT--;
    if (boostCd > 0) boostCd--;
    if (staticFlashT > 0) staticFlashT--;

    if (clearT > 0) {
      clearT++;
      if (clearT > 75) { sfx.grindStop(); onClear(); }
      return;
    }

    // Splat-Boost (B)!
    if (inp.hit('splat') && boostCd <= 0) {
      boostT = 26;
      boostCd = 44;
      sfx.boost();
      shakeT = 5;
      burst(110, py - 14, PAL.magenta, 12);
      popup(110, py - 34, 'SPLAT BOOST!', PAL.magenta);
      recordVarietyTrick('SPLAT-SPIN', addScore);
    }

    const curSpeed = boostT > 0 ? 6.2 : (inp.held('right') ? 4.3 : inp.held('left') ? 2.9 : speed);
    dist += curSpeed;
    const playerWorldX = dist + 110;

    // Ollie jump / drop-through
    if (inp.hit('ollie') && onRail) {
      vy = -7.2;
      onRail = false;
      sfx.grindStop();
      sfx.ollie();
      burst(110, py, PAL.cyan, 6);
      recordVarietyTrick('OLLIE', addScore);
    } else if (inp.hit('down') && onRail && py < TIERS[2]) {
      py += 10;
      vy = 2.0;
      onRail = false;
      sfx.grindStop();
      recordVarietyTrick('DROP-SLAM', addScore);
    }

    // Gravity & rail snapping
    const prevY = py;
    if (!onRail) {
      vy = Math.min(7.5, vy + 0.34);
      py += vy;
    } else {
      // Check if still supported by any rail
      const supported = rails.some((r) => playerWorldX >= r.x0 && playerWorldX <= r.x1 && Math.abs(py - r.y) < 4);
      if (!supported) { onRail = false; sfx.grindStop(); }
      else if (tick % 4 === 0) {
        addScore(3 * combo);
        burst(106, py, PAL.magenta, 2);
      }
    }

    if (!onRail && vy >= 0) {
      for (const r of rails) {
        if (playerWorldX >= r.x0 - 6 && playerWorldX <= r.x1 + 6 && prevY <= r.y + 6 && py >= r.y) {
          const changedLane = Math.abs(prevY - r.y) > 20;
          py = r.y; vy = 0; onRail = true;
          sfx.grindStart();
          if (changedLane) recordVarietyTrick('RAIL-SWAP', addScore);
          break;
        }
      }
    }

    // Fell into Void Sludge below?
    if (py > H - 22) {
      sfx.hurt(); sfx.grindStop();
      shakeT = 10;
      onLoseLife();
      // Auto-recover onto nearest rail ahead!
      const ahead = rails.find((r) => r.x1 > playerWorldX + 40) || rails[rails.length - 1];
      py = ahead.y - 24; vy = 0; invuln = 75; combo = 1;
    }

    // Collect tokens
    for (const tk of tokens) {
      if (tk.taken) continue;
      if (Math.abs(playerWorldX - tk.x) < 18 && Math.abs((py - 14) - tk.y) < 20) {
        tk.taken = true;
        sfx.token();
        addToken();
        addScore(100 * combo);
        burst(110, py - 14, PAL.lime, 4);
      }
    }

    // Obstacles (Void Barriers & Void Skaters)
    for (const o of obstacles) {
      if (!o.alive) continue;
      if (Math.abs(playerWorldX - o.x) < 20 && Math.abs((py - 14) - (o.y - 14)) < 22) {
        if (boostT > 0 || (vy > 0 && py < o.y - 8)) {
          o.alive = false;
          sfx.splatHit();
          shakeT = 7;
          combo = Math.min(8, combo + 1);
          const pts = 300 * combo;
          addScore(pts);
          burst(110, py - 14, PAL.lime, 16);
          popup(110, py - 32, 'SMASH! +' + pts, PAL.lime);
        } else if (invuln <= 0) {
          o.alive = false;
          invuln = 70; combo = 1;
          sfx.hurt(); shakeT = 10;
          onLoseLife();
          burst(110, py - 14, PAL.magenta, 12);
        }
      }
    }

    // Sewer Chasm crumble beat (Stage 2-3)
    if (isSewer && !chasmWarned && dist > 4300) {
      chasmWarned = true;
      shakeT = 14;
      sfx.chasmCrumble();
      popup(W / 2, 94, 'KRAAK! JUMP THE CHASM!', PAL.yellow);
    }

    // Reach Goal!
    if (dist >= GOAL_DIST) {
      clearT = 1;
      sfx.grindStop();
      sfx.win();
      addScore(1500);
      popup(W / 2, 110, clearBanner, PAL.lime);
      burst(W / 2, 140, PAL.magenta, 24);
      burst(W / 2, 140, PAL.lime, 24);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx - (onRail ? 1.5 : 0.8); p.y += p.vy; p.vy += 0.12; p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.6; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function draw(ctx, art, i1, i2, i3, i4) {
    ctx.save();
    if (shakeT > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));

    // 1. Background (Storm-Drain Sewer Tunnel for 2-3 OR Void-Drained Parallax for 1-4)
    if (isOrbit && i4) {
      for (const l of i4.orbitBg) {
        if (!l || !l.img) continue;
        const ox = -((dist * l.factor) % W + W) % W;
        ctx.drawImage(l.img, Math.round(ox), 0);
        ctx.drawImage(l.img, Math.round(ox + W), 0);
      }
    } else if (isCamp && i3) {
      for (const l of i3.campBg) {
        if (!l || !l.img) continue;
        const ox = -((dist * l.factor) % W + W) % W;
        ctx.drawImage(l.img, Math.round(ox), 0);
        ctx.drawImage(l.img, Math.round(ox + W), 0);
      }
      // Wooden trestle vertical supports scrolling by
      const px = -((Math.round(dist * 0.6)) % 96 + 96) % 96;
      for (let x = px - 96; x < W + 96; x += 96) {
        for (let y = 124; y < H - 32; y += 16) i3.drawCampTile(ctx, 11, 1, x, y);
      }
    } else if (isSewer) {
      ctx.fillStyle = '#090614';
      ctx.fillRect(0, 0, W, H);
      const px = -((Math.round(dist * 0.45)) % 96 + 96) % 96;
      for (let x = px - 96; x < W + 96; x += 96) {
        ctx.fillStyle = '#18122c';
        ctx.fillRect(x, 0, 18, H);
        if (i2) {
          for (let bx = x; bx < x + 96; bx += 16) i2.drawCityTile(ctx, (bx >> 4) % 4, 1, bx, 28);
          i2.drawCityProp(ctx, 4, 2, 2, 2, x + 36, 76, 1);
        }
      }
      if (i2) {
        i2.drawSludgeMonster(ctx, 'lunge', tick * 0.16, 52 + Math.sin(tick * 0.12) * 5, py + 2, false);
      }
    } else {
      for (const l of i1.voidBg) {
        if (!l || !l.img) continue;
        const ox = -((dist * l.factor) % W + W) % W;
        ctx.drawImage(l.img, Math.round(ox), 0);
        ctx.drawImage(l.img, Math.round(ox + W), 0);
      }
      i1.drawDrVoid(ctx, 'hover_descend', tick * 0.12, 400 + Math.sin(tick * 0.05) * 14, 96 + Math.cos(tick * 0.06) * 8, true, 1);
    }

    // 2. Bubbling Void Sludge floor across bottom
    for (let sx = -(Math.floor(dist) % 16); sx < W + 16; sx += 16) {
      const surfIdx = ((Math.floor(tick / 8 + sx / 16) % 4) + 4) % 4;
      const surf = VOID_EXT_TILES.sludgeSurface[surfIdx];
      const deep = VOID_EXT_TILES.sludgeDeep[Math.floor(sx / 16) & 1];
      i1.drawVoidTile(ctx, surf[0], surf[1], sx, H - 32);
      i1.drawVoidTile(ctx, deep[0], deep[1], sx, H - 16);
    }

    // 3. Elevated Magenta Rails
    for (const r of rails) {
      const sx0 = Math.round(r.x0 - dist);
      const sx1 = Math.round(r.x1 - dist);
      if (sx1 < -16 || sx0 > W + 16) continue;
      if (isCamp && i3) {
        for (let rx = r.x0; rx < r.x1; rx += TS) {
          const tx = Math.round(rx - dist);
          if (tx < -TS || tx > W + TS) continue;
          const col = rx === r.x0 ? 8 : (rx + TS >= r.x1 ? 10 : 9);
          i3.drawCampTile(ctx, col, 1, tx, r.y - 4);
        }
        continue;
      }
      if (isOrbit) {
        const railCol = r.y === TIERS[0] ? PAL.cyan : (r.y === TIERS[1] ? PAL.orange : PAL.magenta);
        ctx.fillStyle = railCol;
        ctx.fillRect(Math.max(0, sx0), r.y - 2, Math.min(W, sx1) - Math.max(0, sx0), 4);
        ctx.fillStyle = PAL.white;
        ctx.fillRect(Math.max(0, sx0), r.y - 2, Math.min(W, sx1) - Math.max(0, sx0), 1);
        continue;
      }
      // Glowing magenta neon rail line + tileset_void_drained magenta rail tiles
      ctx.fillStyle = 'rgba(255,43,214,0.28)';
      ctx.fillRect(Math.max(0, sx0), r.y - 3, Math.min(W, sx1) - Math.max(0, sx0), 8);
      for (let rx = r.x0; rx < r.x1; rx += TS) {
        const tx = Math.round(rx - dist);
        if (tx < -TS || tx > W + TS) continue;
        const pair = rx === r.x0 ? VOID_EXT_TILES.railStart : (rx + TS >= r.x1 ? VOID_EXT_TILES.railEnd : VOID_EXT_TILES.railMid);
        i1.drawVoidTile(ctx, pair[0], pair[1], tx, r.y - 4);
      }
    }

    // 4. CHIPEE Overlook Ledge at finish!
    const finishSx = Math.round(GOAL_DIST + 150 - dist);
    if (finishSx < W + 140) {
      i1.drawLandmark(ctx, 'chipee_ledge', finishSx, TIERS[1]);
      drawTextShadow(ctx, goalLabel, finishSx - 48, TIERS[1] - 24, PAL.lime, 1);
    }

    // 5. Tokens
    for (const tk of tokens) {
      if (tk.taken) continue;
      const sx = tk.x - dist;
      if (sx < -16 || sx > W + 16) continue;
      drawFrame(ctx, art.sheets.items_fx, 'drip_token', sx - 8, tk.y - 8, false, tick / 10);
    }

    // 6. Obstacles
    for (const o of obstacles) {
      if (!o.alive) continue;
      const sx = o.x - dist;
      if (sx < -32 || sx > W + 32) continue;
      if (o.kind === 'void_skater') {
        if (isSewer && i2) i2.drawSludgeMonster(ctx, 'lunge', tick * 0.18, sx, o.y, true);
        else i1.drawVoidSkater(ctx, 'skate_charge', tick * 0.2, sx, o.y, true);
      } else if (isSewer && i2) {
        i2.drawCityTile(ctx, 4, 1, Math.round(sx - 8), Math.round(o.y - 32));
        i2.drawCityTile(ctx, 5, 1, Math.round(sx - 8), Math.round(o.y - 16));
        ctx.strokeStyle = PAL.orange; ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(sx - 8), Math.round(o.y - 32), 16, 32);
      } else {
        // Void Barrier (breakable with B boost!)
        ctx.fillStyle = '#1b0926';
        ctx.fillRect(Math.round(sx - 8), Math.round(o.y - 32), 16, 32);
        ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(sx - 8), Math.round(o.y - 32), 16, 32);
        drawTextShadow(ctx, 'B!', Math.round(sx - 5), Math.round(o.y - 20), PAL.yellow, 1);
      }
    }

    // 7. Player Skater at screen x = 110
    const skSheet = art.sheets[charId] || art.sheets.alien;
    if (boostT > 0) {
      ctx.fillStyle = 'rgba(255,43,214,0.35)';
      ctx.beginPath(); ctx.arc(110, py - 18, 22, 0, Math.PI * 2); ctx.fill();
    }
    if (invuln === 0 || Math.floor(invuln / 4) % 2 === 0) {
      drawFrame(ctx, skSheet, onRail ? 'grind' : (vy < 0 ? 'ollie' : 'fall'), 110 - skSheet.fw / 2, py - skSheet.fh, false, tick / 6);
    }

    // 8. Particles & Popups
    for (const p of particles) {
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
    }
    for (const { pop: pop, y: py_ } of layoutPopups(popups.map((q) => ({ ...q, x: q.x })))) {
      const px = clampRoundPopupX(pop.x, pop.text, py_);
      drawTextShadow(ctx, pop.text, Math.round(px - pop.text.length * 3), Math.round(py_), pop.color, 1);
    }

    if (isOrbit) {
      const round = !!globalThis.__SK8_ROUND;
      const my = round ? 82 : 34;
      const mx = round ? 136 : 120, mw = round ? 208 : 240;
      ctx.fillStyle = 'rgba(7,6,13,0.86)';
      ctx.fillRect(mx, my, mw, 16);
      ctx.strokeStyle = isVariety ? PAL.cyan : PAL.lime; ctx.lineWidth = 1;
      ctx.strokeRect(mx, my, mw, 16);
      const txt = isVariety
        ? ('TRICK VARIETY: ' + varietySet.size + '/4 UNIQUE')
        : 'ORBIT LOOP 11:59 - SHRED TO GATE!';
      drawTextShadow(ctx, txt, W / 2, my + 4, isVariety ? PAL.yellow : PAL.lime, '#07060d', 1, 'center');
      if (staticFlashT > 0) {
        ctx.fillStyle = 'rgba(92,255,59,0.22)';
        for (let gy = 0; gy < H; gy += 6) ctx.fillRect(0, gy, W, 2);
      }
    }

    // 9. Progress Bar
    const pct = Math.min(1, dist / GOAL_DIST);
    if (globalThis.__SK8_ROUND) {
      // Compact panel raised into the circular safe zone
      ctx.fillStyle = 'rgba(7,6,13,0.86)';
      ctx.fillRect(124, 232, 232, 28);
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
      ctx.strokeRect(124, 232, 232, 28);
      drawTextShadow(ctx, `${goalLabel} ${Math.round(pct * 1200)}M / 1200M`, 134, 236, PAL.magenta, 1);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(262, 238, 84, 5);
      ctx.fillStyle = PAL.magenta;
      ctx.fillRect(262, 238, Math.round(84 * pct), 5);
      drawTextShadow(ctx, 'SPACE:OLLIE / DOWN:DROP / B:BOOST', W / 2, 248, PAL.cyan, '#07060d', 1, 'center');
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(7,6,13,0.86)';
    ctx.fillRect(10, H - 28, W - 20, 20);
    ctx.fillStyle = '#241a3c';
    ctx.fillRect(16, H - 15, 220, 5);
    ctx.fillStyle = PAL.magenta;
    ctx.fillRect(16, H - 15, Math.round(220 * pct), 5);
    drawTextShadow(ctx, `${goalLabel} ${Math.round(pct * 1200)}M / 1200M`, 16, H - 25, PAL.magenta, 1);
    drawTextShadow(ctx, 'SPACE:OLLIE / DOWN:DROP / B:BOOST', 246, H - 21, PAL.cyan, 1);

    ctx.restore();
  }

  return { update, draw, getCombo: () => combo, getProgress: () => Math.min(1, dist / GOAL_DIST) };
}
