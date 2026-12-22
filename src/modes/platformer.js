// MODE_PLATFORMER — Classic 60Hz Mario-style skate-platformer for Issue 1 (Stages 1-1 & 1-3)
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';
import { VOID_EXT_TILES } from '../issues/issue1_assets.js';

const W = 480, H = 320, TS = 16;

// Tile helpers
const isSolid = (t) => t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || t === 6;
const isOneWay = (t) => t === 7;
const isRail = (t) => t === 11 || t === 12 || t === 13 || t === 14;
const isRamp = (t) => t === 8;
const isHazard = (t) => t === 9 || t === 10;

export function createPlatformer(levelData, charId, phy, onStageClear, onLoseLife) {
  const L = levelData;
  const chPhy = phy.characters[charId] || phy.characters.alien;
  const P = {
    x: L.spawn.x, y: L.spawn.y,
    vx: 0, vy: 0,
    w: 16, h: 28,
    dir: 1,
    onGround: false, onRail: false,
    coyote: 0, jumpBuf: 0, holdJump: 0,
    invuln: 0, throwCd: 0,
    grindT: 0, combo: 1, comboT: 0,
    state: 'idle',
    respawnX: L.spawn.x, respawnY: L.spawn.y,
  };
  const shots = [];
  const particles = [];
  const popups = [];
  let glitchResetDone = false, glitchFlashT = 0;
  const decals = []; // splat decals painted onto drained tiles!
  let camX = 0, shakeT = 0, tick = 0, clearT = 0;
  let quoteBox = null; // { text, speaker, t }

  function spawnParticles(x, y, color, count = 8, speed = 2.6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * speed;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, c: color, life: 18 + Math.random() * 14 });
    }
  }

  function addPopup(x, y, text, color = PAL.yellow) {
    popups.push({ x, y, text, color, life: 45 });
  }

  function tileAt(tx, ty) {
    if (tx < 0 || tx >= L.w || ty < 0 || ty >= L.h) return ty >= L.h ? 0 : 0;
    return L.grid[ty][tx];
  }

  function bumpBlock(tx, ty, scoreCb) {
    const t = tileAt(tx, ty);
    if (t === 4) {
      L.grid[ty][tx] = 5;
      sfx.mega();
      scoreCb(250 * P.combo);
      addPopup(tx * TS + 8, ty * TS - 6, '+' + (250 * P.combo), PAL.yellow);
      spawnParticles(tx * TS + 8, ty * TS, PAL.yellow, 10);
    } else if (t === 3) {
      L.grid[ty][tx] = 0;
      sfx.brick();
      scoreCb(100);
      spawnParticles(tx * TS + 8, ty * TS + 8, L.drained ? PAL.magenta : PAL.lime, 12);
    }
  }

  function paintDecal(x, y) {
    if (!L.drained) return;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (tx >= 0 && tx < L.w && ty >= 0 && ty < L.h) {
      const colors = [VOID_EXT_TILES.splatLime, VOID_EXT_TILES.splatCyan, VOID_EXT_TILES.splatMagenta, VOID_EXT_TILES.splatOrange];
      const pick = colors[decals.length % colors.length];
      decals.push({ tx, ty, tile: pick });
      if (decals.length > 60) decals.shift();
    }
  }

  function hurtPlayer() {
    if (P.invuln > 0) return;
    sfx.hurt();
    sfx.grindStop();
    shakeT = 12;
    P.invuln = 90;
    P.combo = 1; P.comboT = 0;
    P.vx = -P.dir * 2.2;
    P.vy = -4.2;
    spawnParticles(P.x, P.y - 14, PAL.magenta, 12);
    onLoseLife();
  }

  function respawnAtCheckpoint() {
    sfx.hurt();
    sfx.grindStop();
    P.x = P.respawnX; P.y = P.respawnY;
    P.vx = 0; P.vy = 0; P.invuln = 70; P.onRail = false;
    P.combo = 1; P.comboT = 0;
    onLoseLife();
  }

  function update(inp, addScore, addToken) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (glitchFlashT > 0) glitchFlashT--;
    if (P.invuln > 0) P.invuln--;
    if (P.throwCd > 0) P.throwCd--;
    if (P.comboT > 0) { P.comboT--; if (P.comboT === 0) P.combo = 1; }
    if (quoteBox) { quoteBox.t--; if (quoteBox.t <= 0) quoteBox = null; }

    if (clearT > 0) {
      clearT++;
      P.vx *= 0.92;
      if (clearT > 55) onStageClear();
      return;
    }

    const maxSpd = chPhy.maxSpeed;
    const accel = (P.onGround ? phy.skate.pushAccel : phy.skate.airAccel * chPhy.airControl) * chPhy.accelScale;

    if (inp.held('left')) {
      P.dir = -1;
      P.vx -= P.vx > 0 && P.onGround ? phy.skate.brakeDecel : accel;
    } else if (inp.held('right')) {
      P.dir = 1;
      P.vx += P.vx < 0 && P.onGround ? phy.skate.brakeDecel : accel;
    } else if (P.onGround && !P.onRail) {
      const fr = inp.held('down') ? phy.skate.crouchFriction : phy.skate.groundFriction;
      if (Math.abs(P.vx) <= fr) P.vx = 0;
      else P.vx -= Math.sign(P.vx) * fr;
    }

    if (P.onRail) {
      if (Math.abs(P.vx) < phy.grind.minSpeed) P.vx = P.dir * phy.grind.minSpeed;
      P.vx *= phy.grind.speedKeep;
      P.grindT++;
      if (P.grindT % 4 === 0) {
        addScore(4 * P.combo);
        spawnParticles(P.x, P.y, L.drained ? PAL.magenta : PAL.yellow, 2, 1.8);
      }
      if (P.grindT % 35 === 0) {
        P.combo = Math.min(8, P.combo + 1);
        P.comboT = 150;
      }
    }
    P.vx = Math.max(-maxSpd * 1.3, Math.min(maxSpd * 1.3, P.vx));

    // Jump buffer & coyote time
    if (inp.hit('ollie')) P.jumpBuf = phy.ollie.bufferFrames;
    else if (P.jumpBuf > 0) P.jumpBuf--;
    if (P.onGround || P.onRail) P.coyote = phy.ollie.coyoteFrames;
    else if (P.coyote > 0) P.coyote--;

    // Drop through one-way or rail
    const dropDown = inp.held('down') && inp.hit('ollie') && (P.onRail || isOneWay(tileAt(Math.floor(P.x / TS), Math.floor((P.y + 2) / TS))));
    if (dropDown) {
      P.y += 5;
      P.onGround = false; P.onRail = false; P.coyote = 0; P.jumpBuf = 0;
      sfx.grindStop();
    } else if (P.jumpBuf > 0 && P.coyote > 0) {
      const spdBoost = Math.abs(P.vx) / maxSpd * phy.ollie.speedBoost;
      const railBoost = P.onRail ? phy.grind.ollieBoost : 0;
      P.vy = (phy.ollie.velocity * chPhy.ollieScale) - spdBoost + railBoost;
      P.onGround = false; P.onRail = false; P.coyote = 0; P.jumpBuf = 0;
      P.holdJump = phy.ollie.holdMaxFrames;
      sfx.grindStop();
      sfx.ollie();
      spawnParticles(P.x, P.y, PAL.cyan, 5, 1.6);
    }

    if (P.holdJump > 0) {
      if (inp.held('ollie') && P.vy < 0) P.holdJump--;
      else {
        if (P.vy < phy.ollie.releaseCutSpeed) P.vy = phy.ollie.releaseCutSpeed;
        P.holdJump = 0;
      }
    }

    // Splat throw
    if (inp.hit('splat') && P.throwCd <= 0 && shots.length < 4) {
      P.throwCd = Math.round(phy.splatThrow.cooldownFrames * chPhy.throwCooldownScale);
      sfx.splatThrow();
      shots.push({
        x: P.x + P.dir * 10, y: P.y - 16,
        vx: P.dir * (phy.splatThrow.speedX + Math.abs(P.vx) * 0.4),
        vy: -1.4, life: 130,
      });
    }

    // Gravity
    const gravBase = L.lowGravity ? phy.gravity * 0.8 : phy.gravity;
    const grav = P.holdJump > 0 ? gravBase * phy.ollie.holdGravityScale : gravBase;
    if (!P.onRail) P.vy = Math.min(phy.maxFallSpeed, P.vy + grav);

    // Move X
    P.x += P.vx;
    if (P.x < 10) { P.x = 10; P.vx = 0; }
    if (P.x > L.w * TS - 10) P.x = L.w * TS - 10;
    const hw = P.w / 2;
    const topTile = Math.floor((P.y - P.h + 2) / TS);
    const botTile = Math.floor((P.y - 2) / TS);
    if (P.vx > 0) {
      const rx = Math.floor((P.x + hw) / TS);
      for (let ty = topTile; ty <= botTile; ty++) {
        if (isSolid(tileAt(rx, ty))) { P.x = rx * TS - hw - 0.01; P.vx = 0; break; }
      }
    } else if (P.vx < 0) {
      const lx = Math.floor((P.x - hw) / TS);
      for (let ty = topTile; ty <= botTile; ty++) {
        if (isSolid(tileAt(lx, ty))) { P.x = (lx + 1) * TS + hw + 0.01; P.vx = 0; break; }
      }
    }

    // Move Y
    const prevY = P.y;
    const wasGround = P.onGround;
    const wasRail = P.onRail;
    P.y += P.vy;
    P.onGround = false;
    P.onRail = false;

    const lx = Math.floor((P.x - hw + 2) / TS);
    const rx = Math.floor((P.x + hw - 2) / TS);

    if (P.vy >= 0) {
      const fy = Math.floor(P.y / TS);
      // Check ramp launch
      const cx = Math.floor(P.x / TS);
      if (isRamp(tileAt(cx, fy)) || isRamp(tileAt(cx, fy - 1))) {
        const rampTy = isRamp(tileAt(cx, fy)) ? fy : fy - 1;
        const localX = Math.max(0, Math.min(TS, P.x - cx * TS));
        const surfaceY = (rampTy + 1) * TS - localX;
        if (P.y >= surfaceY - 3) {
          P.y = surfaceY;
          if (P.vx > 1.8) {
            P.vy = Math.max(phy.ramp.maxLaunch, -5.8 - P.vx * 0.65);
            sfx.ollie();
            spawnParticles(P.x, P.y, PAL.lime, 6, 2.2);
          } else {
            P.vy = 0; P.onGround = true;
          }
        }
      }

      // Check rails
      if (!P.onGround) {
        for (let tx = lx; tx <= rx; tx++) {
          const t = tileAt(tx, fy);
          if (isRail(t)) {
            const railTop = fy * TS + 5;
            if (prevY <= railTop + 6 && P.y >= railTop) {
              P.y = railTop; P.vy = 0; P.onGround = true; P.onRail = true;
              if (!wasRail) { sfx.grindStart(); P.grindT = 0; P.comboT = 150; }
              break;
            }
          }
        }
      }

      // Check solid or one-way floor
      if (!P.onGround) {
        for (let tx = lx; tx <= rx; tx++) {
          const t = tileAt(tx, fy);
          if (isSolid(t) || (isOneWay(t) && prevY <= fy * TS + 4)) {
            P.y = fy * TS; P.vy = 0; P.onGround = true;
            if (!wasGround) sfx.land();
            break;
          }
        }
      }
    } else {
      // Moving up — bump ceiling
      const hy = Math.floor((P.y - P.h) / TS);
      for (let tx = lx; tx <= rx; tx++) {
        if (isSolid(tileAt(tx, hy))) {
          P.y = (hy + 1) * TS + P.h;
          P.vy = 0.5;
          bumpBlock(tx, hy, addScore);
          break;
        }
      }
    }

    if (wasRail && !P.onRail) sfx.grindStop();

    // Check hazards / pits
    const feetTile = tileAt(Math.floor(P.x / TS), Math.floor((P.y - 2) / TS));
    if (isHazard(feetTile) || P.y > H + 36) {
      respawnAtCheckpoint();
      return;
    }

    // Collect tokens
    for (const tk of L.tokens) {
      if (tk.taken) continue;
      if (Math.abs(P.x - tk.x) < 15 && Math.abs((P.y - 14) - tk.y) < 18) {
        tk.taken = true;
        sfx.token();
        addToken();
        addScore(100 * P.combo);
        P.comboT = 150;
        spawnParticles(tk.x, tk.y, PAL.lime, 5, 1.5);
      }
    }

    // Interactive Bouncy Neon Mushrooms (Level 3 Camp Weird)
    if (L.props) {
      for (const pr of L.props) {
        if (pr.kind !== 'bouncy_mushroom' && pr.kind !== 'hover_pad') continue;
        if (pr.boingT > 0) pr.boingT--;
        if (Math.abs(P.x - pr.x) < 18 && P.y >= pr.y - 20 && P.y <= pr.y + 8 && P.vy >= 0) {
          P.vy = -10.2;
          P.onGround = false;
          pr.boingT = 18;
          sfx.mushroomBoing();
          addScore(100);
          burst(pr.x, pr.y - 12, PAL.magenta, 8);
          popup(pr.x, pr.y - 26, 'BOING! +100', PAL.lime);
        }
      }
    }

    // Checkpoints
    for (const cp of L.checkpoints) {
      if (!cp.reached && Math.abs(P.x - cp.x) < 28) {
        cp.reached = true;
        P.respawnX = cp.x; P.respawnY = cp.y - 16;
        sfx.checkpoint();
        addScore(500);
        addPopup(cp.x, cp.y - 44, 'CHECKPOINT!', PAL.cyan);
        spawnParticles(cp.x, cp.y - 20, PAL.cyan, 16, 2.8);
        if (cp.quote) quoteBox = { text: cp.quote, speaker: cp.speaker, t: 180 };
      }
    }

    // Update Splat shots
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.24; s.life--;
      const stx = Math.floor(s.x / TS), sty = Math.floor(s.y / TS);
      if (isSolid(tileAt(stx, sty))) {
        if (s.vy > 0 && !isSolid(tileAt(stx, Math.floor((s.y - s.vy) / TS)))) {
          s.y = sty * TS - 1; s.vy = -Math.abs(s.vy) * 0.68;
          paintDecal(s.x, sty * TS);
        } else {
          sfx.splatHit();
          spawnParticles(s.x, s.y, PAL.lime, 6, 1.8);
          shots.splice(i, 1);
          continue;
        }
      }
      if (s.life <= 0 || s.y > H + 16) shots.splice(i, 1);
    }

    // Update Enemies
    for (const e of L.enemies) {
      if (!e.alive) {
        if (e.splatT > 0) e.splatT--;
        continue;
      }
      if (e.spawnT && e.spawnT > 0) { e.spawnT--; continue; }
      e.x += e.vx;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
      if (e.x > e.maxX) { e.x = e.maxX; e.vx = -Math.abs(e.vx); }

      // Shot hit?
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        if (Math.abs(s.x - e.x) < 16 && Math.abs(s.y - (e.y - 12)) < 16) {
          e.alive = false; e.splatT = 26;
          shots.splice(i, 1);
          sfx.splatHit();
          shakeT = 5;
          P.combo = Math.min(8, P.combo + 1); P.comboT = 150;
          const pts = 200 * P.combo;
          addScore(pts);
          addPopup(e.x, e.y - 24, '+' + pts + ' SPLAT!', PAL.lime);
          spawnParticles(e.x, e.y - 12, PAL.lime, 14, 2.8);
          paintDecal(e.x, e.y);
          break;
        }
      }
      if (!e.alive) continue;

      // Player collision
      const dx = Math.abs(P.x - e.x);
      const dy = (e.y - 12) - (P.y - 14);
      if (dx < 16 && Math.abs(dy) < 18) {
        if (P.vy > 0 && P.y - P.vy <= e.y - 10) {
          // Stomp!
          e.alive = false; e.splatT = 26;
          P.vy = inp.held('ollie') ? phy.ollie.stompBounceHeld : phy.ollie.stompBounce;
          sfx.stomp();
          shakeT = 6;
          P.combo = Math.min(8, P.combo + 1); P.comboT = 150;
          const pts = 250 * P.combo;
          addScore(pts);
          addPopup(e.x, e.y - 24, '+' + pts + ' STOMP!', PAL.cyan);
          spawnParticles(e.x, e.y - 12, PAL.cyan, 12, 2.4);
          paintDecal(e.x, e.y);
        } else {
          hurtPlayer();
        }
      }
    }

    // Animation state
    if (P.onRail) P.state = 'grind';
    else if (!P.onGround) P.state = P.vy < 0 ? 'ollie' : 'fall';
    else if (P.throwCd > 8) P.state = 'throw';
    else if (Math.abs(P.vx) > 0.3) P.state = 'skate';
    else P.state = 'idle';

    // Goal check
    if (P.x >= L.goalX) {
      clearT = 1;
      sfx.grindStop();
      sfx.win();
      addScore(1000);
      addPopup(P.x, P.y - 36, 'STAGE CLEAR!', PAL.lime);
      spawnParticles(P.x, P.y - 16, PAL.yellow, 24, 3.2);
    }

    // Particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.14; pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.55; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    // Camera
    let targetCam = Math.max(0, Math.min(L.w * TS - W, P.x - 165));
    if (globalThis.__SK8_ROUND) {
      // Round screen crops ~80px off each side: start the camera left of the level so the
      // spawning skater sits inside the circle; ease the offset out as the camera scrolls.
      const lead = Math.max(0, P.x - 165);
      targetCam -= Math.round(84 * Math.max(0, 1 - lead / 220));
    }
    camX += (targetCam - camX) * 0.14;
  }

  function drawParallax(ctx, layers) {
    for (const l of layers) {
      if (!l || !l.img) continue;
      const ox = -((camX * l.factor) % W + W) % W;
      ctx.drawImage(l.img, Math.round(ox), 0);
      ctx.drawImage(l.img, Math.round(ox + W), 0);
    }
  }

  function draw(ctx, art, i1, i2, i3, i4) {
    ctx.save();
    if (shakeT > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));

    // 1. Background parallax (Vibrant Festival, Void-Drained, Midnight City, or Sewer Tunnel)
    if (L.theme === 'sewer_tunnel') {
      ctx.fillStyle = '#090612';
      ctx.fillRect(0, 0, W, H);
      const px = -((Math.round(camX * 0.35)) % 80 + 80) % 80;
      for (let x = px - 80; x < W + 80; x += 80) {
        ctx.fillStyle = '#161128';
        ctx.fillRect(x, 24, 18, H - 24);
        ctx.fillStyle = '#1f1838';
        ctx.fillRect(x + 18, 28, 62, 16);
      }
    } else if (L.theme === 'cosmic_orbit' && i4) {
      drawParallax(ctx, i4.orbitBg);
      const bx = W - 78, by = 82;
      ctx.fillStyle = 'rgba(92,255,59,0.25)';
      ctx.beginPath(); ctx.arc(bx, by, 16 + Math.sin(tick * 0.14) * 4, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 0, bx, by, 1);
    } else if (L.theme === 'camp_weird' && i3) {
      drawParallax(ctx, i3.campBg);
      const bx = W - 82, by = 88;
      ctx.fillStyle = 'rgba(255,122,24,0.28)';
      ctx.beginPath(); ctx.arc(bx, by, 12 + Math.sin(tick * 0.12) * 3, 0, Math.PI * 2); ctx.fill();
      i3.drawCampLandmark(ctx, 'tangerine_frag_f0', bx - 8, by - 8, 1);
    } else if (L.theme === 'midnight_city' && i2) {
      drawParallax(ctx, i2.cityBg);
      ctx.fillStyle = 'rgba(10,8,20,0.38)';
      ctx.fillRect(0, 0, W, H);
      // Distant Magenta Fragment beacon
      const bx = W - 88, by = 92;
      ctx.fillStyle = 'rgba(255,43,214,0.28)';
      ctx.beginPath(); ctx.arc(bx, by, 12 + Math.sin(tick * 0.12) * 3, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 2, bx, by, 1);
    } else if (L.drained) {
      drawParallax(ctx, i1.voidBg);
      // Looming Dr. Void in upper right background sky
      const dvX = W - 76 + Math.sin(tick * 0.03) * 14;
      const dvY = 92 + Math.cos(tick * 0.04) * 6;
      ctx.globalAlpha = 0.72;
      i1.drawDrVoid(ctx, 'cape_idle', tick * 0.1, dvX, dvY, true, 1);
      ctx.globalAlpha = 1;
    } else {
      const bg = art.bgSets[charId] || art.bgSets.alien || (art.bg ? art.bg.map((img, idx) => ({ img, factor: [0, 0.25, 0.5][idx] })) : []);
      drawParallax(ctx, bg);
    }

    const cx = Math.round(camX);

    // 2. Landmarks behind player
    for (const lm of L.landmarks) {
      const sx = lm.x - cx;
      if (sx < -160 || sx > W + 160) continue;
      if (lm.key === 'crowd') {
        i1.drawLandmark(ctx, (Math.floor(tick / 14) % 2) ? 'crowd_1' : 'crowd_0', sx, lm.y);
      } else {
        i1.drawLandmark(ctx, lm.key, sx, lm.y);
      }
    }

    // 2b. Level 2 & Level 3 World Props
    if (L.props) {
      for (const pr of L.props) {
        const sx = pr.x - cx;
        if (sx < -110 || sx > W + 110) continue;
        if (i2 && pr.kind === 'crown_tag') i2.drawCityProp(ctx, 4, 2, 2, 2, sx, pr.y, 1);
        else if (i2 && pr.kind === 'storm_grate') i2.drawCityProp(ctx, 6, 1, 2, 2, sx, pr.y, 1);
        else if (i3 && pr.kind === 'welcome_sign') i3.drawCampLandmark(ctx, 'welcome_sign', sx, pr.y, 1);
        else if (i3 && pr.kind === 'hollow_stump') i3.drawCampLandmark(ctx, 'hollow_stump', sx, pr.y, 1);
        else if (i3 && pr.kind === 'camp_tent') i3.drawCampLandmark(ctx, 'camp_tent', sx, pr.y, 1);
        else if (i3 && pr.kind === 'bouncy_mushroom') i3.drawBouncyMushroom(ctx, pr.boingT > 0, sx, pr.y);
        else if (i3 && pr.kind === 'shroom_kid') i3.drawShroomKid(ctx, tick * 0.1, sx, pr.y, false);
        else if (pr.kind === 'hover_pad') {
          const glow = pr.boingT > 0 ? PAL.yellow : PAL.cyan;
          ctx.fillStyle = '#181038'; ctx.fillRect(sx - 14, pr.y - 8, 28, 8);
          ctx.fillStyle = glow; ctx.fillRect(sx - 14, pr.y - 10, 28, 3);
          ctx.fillStyle = PAL.lime; ctx.fillRect(sx - 8, pr.y - 13, 16, 2);
        } else if (pr.kind === 'orbit_billboard') {
          ctx.fillStyle = '#0e0a24'; ctx.fillRect(sx, pr.y, 88, 34);
          ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 2; ctx.strokeRect(sx, pr.y, 88, 34);
          drawTextShadow(ctx, 'ORBIT RUSH', sx + 44, pr.y + 6, PAL.cyan, '#07060d', 1, 'center');
          drawTextShadow(ctx, 'CAPT. GLITCH', sx + 44, pr.y + 19, PAL.lime, '#07060d', 1, 'center');
        } else if (pr.kind === 'clock_1159') {
          ctx.fillStyle = '#07060d'; ctx.fillRect(sx, pr.y, 46, 18);
          ctx.strokeStyle = PAL.lime; ctx.lineWidth = 1; ctx.strokeRect(sx, pr.y, 46, 18);
          drawTextShadow(ctx, '11:59', sx + 23, pr.y + 5, PAL.lime, '#07060d', 1, 'center');
        }
      }
    }
    if (false && L.props && i2) {
      for (const pr of L.props) {
        const sx = pr.x - cx;
        if (sx < -48 || sx > W + 48) continue;
        if (pr.kind === 'crown_tag') i2.drawCityProp(ctx, 4, 2, 2, 2, sx, pr.y, 1);
        else if (pr.kind === 'storm_grate') i2.drawCityProp(ctx, 6, 1, 2, 2, sx, pr.y, 1);
      }
    }

    // 3. Tiles
    const x0 = Math.max(0, Math.floor(cx / TS) - 1);
    const x1 = Math.min(L.w - 1, Math.ceil((cx + W) / TS) + 1);
    const tilesSheet = art.sheets.tiles;
    for (let ty = 0; ty < L.h; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = L.grid[ty][tx];
        if (!t) continue;
        const sx = tx * TS - cx, sy = ty * TS;
        if (L.theme === 'cosmic_orbit' && i4 && (t === 1 || t === 2 || t === 3 || t === 6 || t === 7 || t === 10 || t === 11 || t === 12 || t === 13 || t === 14)) {
          if (t === 1) i4.drawOrbitTile(ctx, tx % 4, 0, sx, sy);
          else if (t === 2) i4.drawOrbitTile(ctx, tx % 4, 1, sx, sy);
          else if (t === 3) i4.drawOrbitTile(ctx, 4 + (tx % 2), 0, sx, sy);
          else if (t === 6) i4.drawOrbitTile(ctx, 6, 0, sx, sy);
          else if (t === 7) i4.drawOrbitTile(ctx, 8 + (tx % 3), 0, sx, sy);
          else if (t === 10) i4.drawOrbitTile(ctx, 12 + (Math.floor(tick / 6 + tx) % 2), 0, sx, sy);
          else if (t === 11 || t === 12 || t === 13) i4.drawOrbitTile(ctx, 8 + (t - 11), 1, sx, sy);
          else if (t === 14) i4.drawOrbitTile(ctx, 14, 0, sx, sy);
          continue;
        }
        if (L.theme === 'camp_weird' && i3 && (t === 1 || t === 2 || t === 3 || t === 6 || t === 7 || t === 10 || t === 11 || t === 12 || t === 13 || t === 14)) {
          if (t === 1) i3.drawCampTile(ctx, tx % 3, 0, sx, sy);
          else if (t === 2) i3.drawCampTile(ctx, 3, 0, sx, sy);
          else if (t === 3) i3.drawCampTile(ctx, 6 + (tx % 3), 0, sx, sy);
          else if (t === 6) i3.drawCampTile(ctx, 4, 0, sx, sy);
          else if (t === 7) i3.drawCampTile(ctx, tx % 3, 2, sx, sy);
          else if (t === 10) i3.drawCampTile(ctx, 11 + (tx % 3), 0, sx, sy);
          else if (t === 11) i3.drawCampTile(ctx, 8, 1, sx, sy);
          else if (t === 12 || t === 14) i3.drawCampTile(ctx, 9, 1, sx, sy);
          else if (t === 13) i3.drawCampTile(ctx, 10, 1, sx, sy);
        } else if ((L.theme === 'midnight_city' || L.theme === 'sewer_tunnel') && i2 && (t === 1 || t === 2 || t === 3 || t === 6 || t === 11 || t === 12 || t === 13 || t === 14)) {
          if (t === 1) i2.drawCityTile(ctx, tx % 2, 0, sx, sy);
          else if (t === 2) i2.drawCityTile(ctx, 4 + (tx % 2), 0, sx, sy);
          else if (t === 3) i2.drawCityTile(ctx, 4 + (tx % 2), 1, sx, sy);
          else if (t === 6) i2.drawCityTile(ctx, L.theme === 'sewer_tunnel' ? (tx % 3) : 0, 1, sx, sy);
          else if (t === 11) i2.drawCityTile(ctx, 12, 0, sx, sy);
          else if (t === 12) i2.drawCityTile(ctx, 13, 0, sx, sy);
          else if (t === 13) i2.drawCityTile(ctx, 15, 0, sx, sy);
          else if (t === 14) i2.drawCityTile(ctx, 13, 1, sx, sy);
        } else if (L.drained) {
          if (t === 10) {
            const isTop = ty === 0 || L.grid[ty - 1][tx] !== 10;
            const pair = isTop
              ? VOID_EXT_TILES.sludgeSurface[Math.floor(tick / 10 + tx) % 4]
              : VOID_EXT_TILES.sludgeDeep[tx % 2];
            i1.drawVoidTile(ctx, pair[0], pair[1], sx, sy);
          } else if (t === 14) {
            const left = L.grid[ty][tx - 1] === 14, right = L.grid[ty][tx + 1] === 14;
            const pair = !left ? VOID_EXT_TILES.railStart : !right ? VOID_EXT_TILES.railEnd : VOID_EXT_TILES.railMid;
            i1.drawVoidTile(ctx, pair[0], pair[1], sx, sy);
          } else {
            // Map tile id to standard tileset col/row in tileset_void_drained.png (cols 0..7 mirror tileset.png)
            const nameMap = {
              1: 'ground_top', 2: 'ground_fill', 3: 'breakable_brick', 4: 'drip_block',
              5: 'used_block', 6: 'hard_block', 7: 'neon_platform', 8: 'ramp_rise_right',
              9: 'spikes', 11: 'rail_post', 12: 'rail', 13: 'rail_end',
            };
            const fr = tilesSheet && tilesSheet.anims[nameMap[t]];
            const idx = fr ? fr[Math.floor(tick / 12) % fr.length] : 0;
            i1.drawVoidTile(ctx, idx % 8, Math.floor(idx / 8), sx, sy);
          }
        } else {
          const nameMap = {
            1: 'ground_top', 2: 'ground_fill', 3: 'breakable_brick', 4: 'drip_block',
            5: 'used_block', 6: 'hard_block', 7: 'neon_platform', 8: 'ramp_rise_right',
            9: 'spikes', 10: 'acid_top', 11: 'rail_post', 12: 'rail', 13: 'rail_end', 14: 'rail',
          };
          drawFrame(ctx, tilesSheet, nameMap[t] || 'ground_top', sx, sy, false, tick / 12);
        }
      }
    }

    // Restored neon splat decals on Void-Drained ground!
    for (const d of decals) {
      const sx = d.tx * TS - cx;
      if (sx < -16 || sx > W + 16) continue;
      i1.drawVoidTile(ctx, d.tile[0], d.tile[1], sx, d.ty * TS);
    }

    // 4. Prism Core / Goal Gate
    if (L.prismCorePos) {
      const gx = L.prismCorePos.x - cx;
      if (gx > -48 && gx < W + 48) {
        i1.drawPrismCore(ctx, tick * 0.12, gx, L.prismCorePos.y + Math.sin(tick * 0.08) * 3, 1);
        drawTextShadow(ctx, L.goalLabel, gx - 42, L.prismCorePos.y - 60, PAL.cyan, 1);
      }
    } else {
      const gx = L.goalX - cx;
      if (gx > -48 && gx < W + 48) {
        ctx.fillStyle = PAL.magenta;
        ctx.fillRect(gx - 2, 160, 4, 112);
        ctx.fillStyle = PAL.yellow;
        ctx.fillRect(gx + 2, 164, 34, 14);
        drawTextShadow(ctx, 'GO!', gx + 6, 168, PAL.void, 1);
        drawTextShadow(ctx, L.goalLabel, gx - 54, 144, PAL.magenta, 1);
      }
    }

    // 5. Drip Tokens
    for (const tk of L.tokens) {
      if (tk.taken) continue;
      const sx = tk.x - cx;
      if (sx < -16 || sx > W + 16) continue;
      const bob = Math.sin(tick * 0.12 + tk.x * 0.05) * 2;
      drawFrame(ctx, art.sheets.items_fx, 'drip_token', sx - 8, tk.y - 8 + bob, false, tick / 10);
    }

    // 6. Enemies
    for (const e of L.enemies) {
      const sx = e.x - cx;
      if (sx < -40 || sx > W + 40) continue;
      if (e.type === 'void_logger' && i3) {
        if (!e.alive) {
          if (e.splatT > 0) i3.drawVoidLogger(ctx, 'splat_hit', 0, sx, e.y, e.vx < 0);
        } else {
          i3.drawVoidLogger(ctx, 'patrol', tick * 0.16, sx, e.y, e.vx < 0);
        }
      } else if (e.type === 'void_sludge' && i2) {
        if (!e.alive) {
          if (e.splatT > 0) i2.drawSludgeMonster(ctx, 'splat_dissolve', 0, sx, e.y, e.vx < 0);
        } else {
          i2.drawSludgeMonster(ctx, 'patrol', tick * 0.14, sx, e.y, e.vx < 0);
        }
      } else if (e.type === 'void_skater') {
        if (!e.alive) {
          if (e.splatT > 0) i1.drawVoidSkater(ctx, 'splat_dissolve', 0, sx, e.y, e.vx < 0);
        } else if (e.spawnT > 0) {
          i1.drawVoidSkater(ctx, 'puddle_spawn', tick * 0.15, sx, e.y, e.vx < 0);
        } else {
          i1.drawVoidSkater(ctx, 'skate_charge', tick * 0.18, sx, e.y, e.vx < 0);
        }
      } else {
        if (!e.alive) {
          if (e.splatT > 0) drawFrame(ctx, art.sheets.enemies, 'cone_creep_splat', sx - 12, e.y - 24, e.vx < 0, 0);
        } else {
          drawFrame(ctx, art.sheets.enemies, 'cone_creep', sx - 12, e.y - 24, e.vx < 0, tick / 10);
        }
      }
    }

    // 7. Splat Shots
    for (const s of shots) {
      const sx = s.x - cx;
      drawFrame(ctx, art.sheets.items_fx, 'splat_drop', sx - 8, s.y - 8, false, tick / 6);
    }

    // 8. Player Skater
    const skSheet = art.sheets[charId] || art.sheets.alien;
    if (P.invuln === 0 || Math.floor(P.invuln / 4) % 2 === 0) {
      const sx = P.x - cx - skSheet.fw / 2;
      const sy = P.y - skSheet.fh;
      drawFrame(ctx, skSheet, P.state, sx, sy, P.dir < 0, tick / 8);
    }

    // 9. Particles & Popups
    for (const pt of particles) {
      ctx.fillStyle = pt.c;
      ctx.fillRect(Math.round(pt.x - cx), Math.round(pt.y), 3, 3);
    }
    for (const { pop: pop, y: py_ } of layoutPopups(popups.map((q) => ({ ...q, x: q.x - cx })))) {
      drawTextShadow(ctx, pop.text, Math.round(pop.x - cx - pop.text.length * 3), Math.round(py_), pop.color, 1);
    }

    // 10. Context tip banner
    for (const tip of L.tips || []) {
      if (Math.abs(P.x - tip.x) < 150 && tick < 900) {
        ctx.fillStyle = 'rgba(7,6,13,0.78)';
        if (globalThis.__SK8_ROUND) {
          // Raised + narrowed into the circular safe zone
          const tw = tip.text.length * 6 - 1;
          ctx.fillRect(Math.round((W - tw) / 2) - 8, 240, tw + 16, 16);
          drawTextShadow(ctx, tip.text, Math.round((W - tw) / 2), 245, PAL.cyan, 1);
        } else {
          ctx.fillRect(10, H - 24, W - 20, 16);
          drawTextShadow(ctx, tip.text, 18, H - 20, PAL.cyan, 1);
        }
        break;
      }
    }

    // 11. Checkpoint Comic Quote Bubble (e.g. Mush Snacks!)
    if (quoteBox) {
      ctx.fillStyle = 'rgba(7,6,13,0.92)';
      ctx.fillRect(96, 48, 288, 38);
      ctx.strokeStyle = PAL.yellow;
      ctx.lineWidth = 2;
      ctx.strokeRect(96, 48, 288, 38);
      i1.drawPortrait(ctx, quoteBox.speaker, 103, 55, 1);
      drawTextShadow(ctx, quoteBox.text, 136, 62, PAL.yellow, 1);
    }

    if (glitchFlashT > 0) {
      ctx.fillStyle = 'rgba(92,255,59,' + (glitchFlashT / 56).toFixed(2) + ')';
      for (let gy = 0; gy < H; gy += 6) ctx.fillRect(0, gy, W, 2);
    }
    ctx.restore();
  }

  return { update, draw, getCombo: () => P.combo, getProgress: () => Math.min(1, P.x / L.goalX) };
}
