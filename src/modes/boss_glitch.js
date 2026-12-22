// MODE_BOSS_ARENA — Stage 4-4: Clocktower Stadium vs. Captain Glitch
// Canon 3-phase showdown:
//   Phase 1: Lag Dash + 3 Holographic Clones — land 3 UNIQUE moves (SPLAT, STOMP, AIR-SPLAT)
//            without repeating back-to-back (repeats trigger UNDO! rewind).
//   Phase 2: Clones desync -> Red Arcade Joystick Console drops to the deck.
//            Stomp or Ground-Slam (DOWN in air) to jam RESET!
//   Phase 3: Glowing gold Minute-Hand Launch Rail opens -> grind to 12:00! DING!
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';

const W = 480, H = 320;
const FLOOR_Y = 264;
const LEFT_WALL = 36, RIGHT_WALL = W - 36;

export function createGlitchBossArena(charId, onClear, onLoseLife) {
  let tick = 0, shakeT = 0, combo = 1, clearT = 0;
  let introT = 65;
  let rainbowWave = 0;
  const particles = [], popups = [], splats = [];

  const P = {
    x: 100, y: FLOOR_Y, vx: 0, vy: 0,
    onGround: true, facing: 1, invuln: 0, slam: false, splatCd: 0,
  };

  // Phase 1 = unique tricks vs clones, Phase 2 = slam red joystick, Phase 3 = minute-hand 12:00 rail, Phase 4 = restored
  const B = {
    x: 340, y: FLOOR_Y - 12, vx: -1.4,
    phase: 1,
    anim: 'idle',
    state: 'hover', // hover | telegraph | lag_dash | undo | stunned | restored
    stateT: 85,
    facing: -1,
    undoT: 0,
    lastMove: null,
    uniqueMoves: [], // tracks distinct moves from ['SPLAT', 'STOMP', 'AIR-SPLAT']
  };

  const clones = [
    { x: 180, y: FLOOR_Y - 14, alive: true, phaseOff: 0 },
    { x: 260, y: FLOOR_Y - 14, alive: true, phaseOff: 2.1 },
  ];

  const joystick = {
    active: false,
    x: 240,
    y: FLOOR_Y,
    slammed: false,
  };

  const minuteRail = {
    active: false,
    grinding: false,
    progress: 0, // 0..1 -> 11:59 to 12:00
    x0: 150, y0: FLOOR_Y - 12,
    x1: 240, y1: 118,
  };

  function burst(x, y, c, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 3.0;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, c, life: 18 + Math.random() * 14 });
    }
  }

  function popup(x, y, text, color = PAL.yellow) {
    const cx = Math.max(88, Math.min(W - 88, x));
    popups.push({ x: cx, y, text, color, life: 56 });
  }

  function registerBossHit(moveKind, addScore) {
    if (B.phase !== 1) return;
    if (B.lastMove === moveKind && B.uniqueMoves.length > 0 && B.uniqueMoves.length < 3) {
      // Same move repeated back-to-back -> UNDO! rewind
      B.state = 'undo';
      B.stateT = 36;
      B.anim = 'undo';
      B.undoT = 24;
      sfx.undoRewind();
      shakeT = 8;
      P.vx = P.x < B.x ? -4.2 : 4.2;
      P.vy = -3.5;
      P.onGround = false;
      burst(B.x, B.y - 24, PAL.lime, 14);
      popup(W / 2, 112, 'UNDO! TRY A NEW MOVE!', PAL.lime);
      return;
    }

    B.lastMove = moveKind;
    if (!B.uniqueMoves.includes(moveKind)) {
      B.uniqueMoves.push(moveKind);
    }
    combo = Math.min(8, combo + 1);
    shakeT = 10;
    sfx.splatHit();
    burst(B.x, B.y - 22, PAL.cyan, 16);
    burst(B.x, B.y - 22, PAL.magenta, 10);
    addScore(600 * combo);
    popup(B.x, B.y - 46, moveKind + '! (' + B.uniqueMoves.length + '/3)', PAL.cyan);

    if (B.uniqueMoves.length >= 3) {
      // Enter Phase 2: clones desync, joystick drops!
      B.phase = 2;
      B.state = 'stunned';
      B.stateT = 999;
      B.anim = 'stunned';
      clones.forEach((cl) => { cl.alive = false; burst(cl.x, cl.y - 18, PAL.magenta, 12); });
      joystick.active = true;
      joystick.slammed = false;
      sfx.crtBuzz();
      shakeT = 14;
      popup(W / 2, 96, 'CLONES DESYNCED! SLAM THE JOYSTICK!', PAL.yellow);
    } else {
      // Respawn clones for next variety hit
      clones[0].alive = true; clones[0].x = 120 + Math.random() * 80;
      clones[1].alive = true; clones[1].x = 280 + Math.random() * 80;
      B.x = P.x < W / 2 ? 350 : 130;
    }
  }

  function slamJoystick(addScore) {
    if (!joystick.active || joystick.slammed) return;
    joystick.slammed = true;
    B.phase = 3;
    minuteRail.active = true;
    shakeT = 16;
    combo = Math.min(8, combo + 1);
    sfx.railShatter();
    burst(joystick.x, joystick.y - 14, PAL.orange, 22);
    burst(joystick.x, joystick.y - 14, PAL.yellow, 14);
    addScore(1000 * combo);
    popup(W / 2, 96, 'THOOOM! RESET JAMMED!', PAL.yellow);
    popup(W / 2, 110, 'GRIND THE GOLD MINUTE HAND TO 12:00!', PAL.lime);
  }

  function triggerMidnightFinisher(addScore) {
    if (clearT > 0) return;
    minuteRail.active = true;
    minuteRail.grinding = false;
    minuteRail.progress = 1;
    joystick.active = true;
    joystick.slammed = true;
    B.phase = 4;
    B.state = 'restored';
    B.anim = 'restored';
    clearT = 1;
    rainbowWave = 1;
    shakeT = 18;
    sfx.grindStop();
    sfx.clockDing();
    setTimeout(() => sfx.orbitRestoreChime(), 220);
    burst(W / 2, 124, PAL.lime, 30);
    burst(W / 2, 124, PAL.cyan, 24);
    burst(W / 2, 124, PAL.magenta, 24);
    addScore(3500);
    popup(W / 2, 94, '12:00! DING! ORBIT RESTORED!', PAL.lime);
    popup(W / 2, 108, 'ACID-LIME FRAGMENT 3/8 RECOVERED!', PAL.yellow);
  }

  function hurtPlayer() {
    if (P.invuln > 0 || clearT > 0) return;
    P.invuln = 65;
    P.vy = -5.0;
    P.vx = P.x < B.x ? -3.4 : 3.4;
    P.onGround = false;
    combo = 1;
    shakeT = 10;
    sfx.hurt();
    burst(P.x, P.y - 16, PAL.magenta, 12);
    onLoseLife();
  }

  function update(inp, addScore) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (P.invuln > 0) P.invuln--;
    if (P.splatCd > 0) P.splatCd--;
    if (B.undoT > 0) B.undoT--;
    if (introT > 0) introT--;

    if (clearT > 0) {
      clearT++;
      rainbowWave = Math.min(260, rainbowWave + 5.5);
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.08; pt.life--;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].y -= 0.25; popups[i].life--;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
      if (clearT > 95) { sfx.grindStop(); onClear(); }
      return;
    }

    // Phase 3: Grinding the gold minute hand straight to 12:00!
    if (minuteRail.grinding) {
      minuteRail.progress = Math.min(1, minuteRail.progress + 0.025);
      const t = minuteRail.progress;
      P.x = minuteRail.x0 + (minuteRail.x1 - minuteRail.x0) * t;
      P.y = minuteRail.y0 + (minuteRail.y1 - minuteRail.y0) * t;
      if (tick % 3 === 0) burst(P.x, P.y, PAL.yellow, 3);
      if (minuteRail.progress >= 1) {
        triggerMidnightFinisher(addScore);
      }
      return;
    }

    // Player movement (low-gravity cosmic orbit feel)
    const dir = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0);
    if (dir !== 0) { P.facing = dir; P.vx = dir * 3.3; }
    else { P.vx *= 0.78; if (Math.abs(P.vx) < 0.1) P.vx = 0; }

    if (inp.hit('ollie') && P.onGround) {
      P.vy = -7.6;
      P.onGround = false;
      P.slam = false;
      sfx.ollie();
      burst(P.x, P.y, PAL.cyan, 6);
    }

    // Ground-Slam (DOWN in mid-air)
    if (!P.onGround && inp.hit('down') && !P.slam) {
      P.slam = true;
      P.vy = 8.4;
      sfx.boost();
    }

    // SPLAT shot (X / B) — counts as 'SPLAT' on ground or 'AIR-SPLAT' while airborne!
    if (inp.hit('splat') && P.splatCd <= 0) {
      P.splatCd = 16;
      sfx.splatThrow();
      const moveTag = P.onGround ? 'SPLAT' : 'AIR-SPLAT';
      splats.push({
        x: P.x + P.facing * 14,
        y: P.y - 18,
        vx: P.facing * 6.4,
        vy: -0.4,
        moveTag,
        life: 52,
      });
      burst(P.x + P.facing * 12, P.y - 18, moveTag === 'AIR-SPLAT' ? PAL.cyan : PAL.lime, 5);
    }

    P.vy = Math.min(8.6, P.vy + 0.30);
    P.x = Math.max(LEFT_WALL, Math.min(RIGHT_WALL, P.x + P.vx));
    P.y += P.vy;
    if (P.y >= FLOOR_Y) {
      P.y = FLOOR_Y;
      const wasSlam = P.slam;
      P.vy = 0;
      P.onGround = true;
      P.slam = false;
      if (wasSlam) {
        shakeT = 7;
        burst(P.x, FLOOR_Y, PAL.yellow, 8);
        if (joystick.active && !joystick.slammed && Math.abs(P.x - joystick.x) < 42) {
          slamJoystick(addScore);
        }
      }
    }

    // Update Splat shots
    for (let i = splats.length - 1; i >= 0; i--) {
      const s = splats[i];
      s.x += s.vx; s.y += s.vy; s.life--;
      if (s.life <= 0 || s.x < 0 || s.x > W) { splats.splice(i, 1); continue; }
      // Check fake clones first
      let hit = false;
      for (const cl of clones) {
        if (cl.alive && Math.abs(s.x - cl.x) < 22 && Math.abs(s.y - (cl.y - 20)) < 24) {
          cl.alive = false;
          hit = true;
          sfx.splatHit();
          burst(cl.x, cl.y - 18, PAL.magenta, 10);
          popup(cl.x, cl.y - 36, 'FAKE CLONE!', PAL.magenta);
          addScore(150);
          break;
        }
      }
      if (hit) { splats.splice(i, 1); continue; }
      // Check real Captain Glitch
      if (B.phase === 1 && B.state !== 'undo' && Math.abs(s.x - B.x) < 24 && Math.abs(s.y - (B.y - 22)) < 26) {
        splats.splice(i, 1);
        registerBossHit(s.moveTag, addScore);
      }
    }

    // Boss AI in Phase 1
    if (B.phase === 1) {
      B.stateT--;
      if (B.state === 'hover') {
        B.anim = 'idle';
        B.x += B.vx;
        B.y = FLOOR_Y - 14 + Math.sin(tick * 0.08) * 6;
        if (B.x < 76 || B.x > W - 76) B.vx = -B.vx;
        B.facing = P.x < B.x ? -1 : 1;
        // Real Glitch drips acid-lime sludge so player can tell him apart from clones!
        if (tick % 10 === 0) burst(B.x, B.y - 4, PAL.lime, 1);
        if (B.stateT <= 0) {
          B.state = 'telegraph';
          B.stateT = 28;
          sfx.crtBuzz();
          popup(B.x, B.y - 44, 'LAG DASH!', PAL.magenta);
        }
      } else if (B.state === 'telegraph') {
        B.anim = 'lag_dash';
        B.facing = P.x < B.x ? -1 : 1;
        if (B.stateT <= 0) {
          B.state = 'lag_dash';
          B.stateT = 34;
          B.vx = B.facing * 5.2;
          sfx.glitchReset();
        }
      } else if (B.state === 'lag_dash') {
        B.anim = 'lag_dash';
        B.x = Math.max(64, Math.min(W - 64, B.x + B.vx));
        if (tick % 3 === 0) burst(B.x, B.y - 16, PAL.cyan, 2);
        if (B.stateT <= 0) {
          B.state = 'hover';
          B.stateT = 80;
          B.vx = B.facing * 1.4;
        }
      } else if (B.state === 'undo') {
        B.anim = 'undo';
        if (B.stateT <= 0) { B.state = 'hover'; B.stateT = 65; }
      }

      // Update floating clones
      for (const cl of clones) {
        if (!cl.alive) continue;
        cl.x += Math.sin(tick * 0.04 + cl.phaseOff) * 1.4;
        cl.x = Math.max(64, Math.min(W - 64, cl.x));
        cl.y = FLOOR_Y - 14 + Math.cos(tick * 0.07 + cl.phaseOff) * 6;
      }

      // Stomp vs hurt check on Captain Glitch
      if (B.state !== 'undo' && Math.abs(P.x - B.x) < 24 && Math.abs(P.y - B.y) < 30) {
        if (!P.onGround && P.vy > 0 && P.y < B.y - 6) {
          P.vy = -6.8;
          registerBossHit('STOMP', addScore);
        } else if (B.state === 'lag_dash') {
          hurtPlayer();
        }
      }
    } else if (B.phase === 2 && joystick.active && !joystick.slammed) {
      // Stomp or touch joystick from above
      if (!P.onGround && P.vy > 0 && Math.abs(P.x - joystick.x) < 28 && P.y >= joystick.y - 34) {
        P.vy = -6.2;
        slamJoystick(addScore);
      }
    } else if (B.phase === 3 && minuteRail.active) {
      // Jump onto the gold minute-hand launch rail to trigger the 12:00 grind!
      if (Math.abs(P.x - minuteRail.x0) < 36 && P.y <= FLOOR_Y - 4) {
        minuteRail.grinding = true;
        minuteRail.progress = 0;
        sfx.grindStart();
        sfx.starZip();
      }
    }

    // Particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.12; pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.35; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function draw(ctx, ART, I1, I2, I3, I4) {
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);

    // 1. Deep Cosmic Orbit 3-layer parallax
    if (I4 && I4.orbitBg) {
      for (const l of I4.orbitBg) {
        if (!l || !l.img) continue;
        const ox = -((tick * 0.25 * l.factor) % W + W) % W;
        ctx.drawImage(l.img, Math.round(ox), 0);
        ctx.drawImage(l.img, Math.round(ox + W), 0);
      }
    } else {
      ctx.fillStyle = PAL.void;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Giant 11:59 / 12:00 Clocktower Face centered behind the arena
    if (I4) I4.drawClocktower(ctx, W / 2, 132, 1);
    // Digital clock readout overlay (11:59 -> 12:00!)
    const isMidnight = B.phase === 4 || clearT > 0;
    ctx.fillStyle = '#07060d';
    ctx.fillRect(W / 2 - 22, 152, 44, 14);
    ctx.strokeStyle = isMidnight ? PAL.lime : PAL.magenta;
    ctx.lineWidth = 1;
    ctx.strokeRect(W / 2 - 22, 152, 44, 14);
    drawTextShadow(ctx, isMidnight ? '12:00!' : '11:59', W / 2, 155, isMidnight ? PAL.lime : PAL.yellow, '#07060d', 1, 'center');

    // Rainbow restoration wave when 12:00 strikes!
    if (rainbowWave > 0) {
      const cols = [PAL.lime, PAL.cyan, PAL.magenta, PAL.yellow];
      cols.forEach((c, i) => {
        ctx.strokeStyle = c;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(W / 2, 132, Math.max(4, rainbowWave - i * 12), 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    // 3. Cosmic Stadium Deck Floor
    for (let tx = 0; tx < W; tx += 16) {
      if (I4) {
        I4.drawOrbitTile(ctx, (tx >> 4) % 4, 0, tx, FLOOR_Y);
        I4.drawOrbitTile(ctx, (tx >> 4) % 4, 1, tx, FLOOR_Y + 16);
        I4.drawOrbitTile(ctx, (tx >> 4) % 4, 1, tx, FLOOR_Y + 32);
        I4.drawOrbitTile(ctx, (tx >> 4) % 4, 1, tx, FLOOR_Y + 48);
      } else {
        ctx.fillStyle = '#181038';
        ctx.fillRect(tx, FLOOR_Y, 16, H - FLOOR_Y);
      }
    }
    ctx.fillStyle = isMidnight ? PAL.lime : PAL.cyan;
    ctx.fillRect(0, FLOOR_Y, W, 2);

    // 4. Phase 2 Red Arcade Joystick Console
    if (joystick.active && I4) {
      I4.drawJoystick(ctx, joystick.slammed ? 1 : 0, joystick.x, joystick.y, 1);
      if (!joystick.slammed && Math.floor(tick / 14) % 2 === 0) {
        drawTextShadow(ctx, 'STOMP / SLAM!', joystick.x, joystick.y - 42, PAL.yellow, '#07060d', 1, 'center');
      }
    }

    // 5. Phase 3 Gold Minute-Hand Launch Rail
    if (minuteRail.active && clearT === 0) {
      ctx.strokeStyle = PAL.yellow;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(minuteRail.x0, minuteRail.y0);
      ctx.lineTo(minuteRail.x1, minuteRail.y1);
      ctx.stroke();
      ctx.strokeStyle = PAL.lime;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(minuteRail.x0, minuteRail.y0 - 2);
      ctx.lineTo(minuteRail.x1, minuteRail.y1 - 2);
      ctx.stroke();
      if (Math.floor(tick / 12) % 2 === 0) {
        drawTextShadow(ctx, 'JUMP HERE -> 12:00!', minuteRail.x0, minuteRail.y0 - 20, PAL.lime, '#07060d', 1, 'center');
      }
    }

    // 6. Clones & Captain Glitch
    if (I4) {
      for (const cl of clones) {
        if (!cl.alive || B.phase !== 1) continue;
        I4.drawCaptainGlitch(ctx, 'clone', tick * 0.16, cl.x, cl.y, cl.x > P.x, 1, 0.52);
      }
      const scale = B.state === 'undo' ? 1.12 : 1;
      I4.drawCaptainGlitch(ctx, B.anim, tick * 0.14, B.x, B.y, B.facing < 0, scale, 1);
    }

    // 7. Splat shots
    for (const s of splats) {
      ctx.fillStyle = s.moveTag === 'AIR-SPLAT' ? PAL.cyan : PAL.lime;
      ctx.fillRect(Math.round(s.x - 4), Math.round(s.y - 3), 8, 6);
      ctx.fillStyle = PAL.white;
      ctx.fillRect(Math.round(s.x - 2), Math.round(s.y - 1), 4, 2);
    }

    // 8. Player skater
    const sh = ART.sheets[charId] || ART.sheets.alien;
    if (P.invuln % 6 < 4) {
      const animName = minuteRail.grinding ? 'grind' : (!P.onGround ? (P.vy < 0 ? 'ollie' : 'fall') : (Math.abs(P.vx) > 0.3 ? 'skate' : 'idle'));
      drawFrame(ctx, sh, animName, P.x - sh.fw / 2, P.y - sh.fh, P.facing < 0, tick / 6);
    }

    // 9. Particles & Popups
    for (const pt of particles) {
      ctx.fillStyle = pt.c;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 3);
    }
    const laid = layoutPopups(popups, { minY: globalThis.__SK8_ROUND ? 84 : 52, maxY: 236 });
    for (const { pop, y } of laid) {
      drawTextShadow(ctx, pop.text, Math.round(pop.x), Math.round(y), pop.color, '#07060d', 1, 'center');
    }

    // 10. Boss Phase / Variety HUD bar
    const round = !!globalThis.__SK8_ROUND;
    const hudY = round ? 82 : 34;
    const bx = round ? 136 : 120, bw = round ? 208 : 240;
    ctx.fillStyle = 'rgba(7,6,13,0.86)';
    ctx.fillRect(bx, hudY, bw, 16);
    ctx.strokeStyle = isMidnight ? PAL.lime : PAL.cyan;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, hudY, bw, 16);
    let statusTxt = 'CAPTAIN GLITCH - UNIQUE MOVES: ' + B.uniqueMoves.length + '/3';
    if (round) statusTxt = 'GLITCH MOVES: ' + B.uniqueMoves.length + '/3';
    if (B.phase === 2) statusTxt = round ? 'SLAM RED JOYSTICK!' : 'PHASE 2: STOMP OR SLAM THE RED JOYSTICK!';
    if (B.phase === 3) statusTxt = round ? 'GRIND MINUTE HAND!' : 'PHASE 3: GRIND GOLD MINUTE HAND TO 12:00!';
    if (B.phase === 4) statusTxt = '12:00! CAPTAIN GLITCH RESTORED!';
    drawTextShadow(ctx, statusTxt, W / 2, hudY + 4, isMidnight ? PAL.lime : PAL.yellow, '#07060d', 1, 'center');

    if (introT > 0 && B.phase === 1) {
      drawTextShadow(ctx, 'MIX SPLAT, STOMP & AIR-SPLAT!', W / 2, hudY + 22, PAL.cyan, '#07060d', 1, 'center');
    }

    ctx.restore();
  }

  return {
    update,
    draw,
    getCombo: () => combo,
    getBossState: () => ({
      boss: 'captain_glitch',
      phase: B.phase,
      state: B.state,
      uniqueMoves: B.uniqueMoves.slice(),
      uniqueCount: B.uniqueMoves.length,
      joystickActive: joystick.active,
      joystickSlammed: joystick.slammed,
      minuteRailActive: minuteRail.active,
      minuteProgress: Number(minuteRail.progress.toFixed(2)),
      cleared: clearT > 0,
    }),
    debugBreakAnchor: (idx, addScore = () => {}) => {
      const moves = ['SPLAT', 'STOMP', 'AIR-SPLAT'];
      if (B.phase === 1) {
        const next = moves.find((m) => !B.uniqueMoves.includes(m)) || moves[Number(idx) % 3];
        registerBossHit(next, addScore);
      } else if (B.phase === 2) {
        slamJoystick(addScore);
      }
    },
    debugTriggerFinisher: (addScore = () => {}) => {
      if (B.phase === 1) {
        B.uniqueMoves = ['SPLAT', 'STOMP', 'AIR-SPLAT'];
        B.phase = 2;
        clones.forEach((c) => { c.alive = false; });
        joystick.active = true;
      }
      if (B.phase === 2) slamJoystick(addScore);
      triggerMidnightFinisher(addScore);
    },
  };
}
