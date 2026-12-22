// MODE_BOSS_ARENA — Stage 3-4: Great Pine Clearing vs. Timber Terror (World 02 Boss)
// Canon 3-Phase Boss Showdown (Level 3, pp. 13–23):
//   Phase 1 & 2 (3 Cycles): Dodge Log Toss & Root Slam; bait Overhead Axe Chop so the blade sticks in the
//     central stump (THUNK!), then bounce on the Bouncy Neon Mushroom / mossy branch ledge to strike the glowing Tangerine chest core!
//   Phase 3 (Finisher — Three Knocks): Tap Action (SPLAT / OLLIE / ENTER / CLICK) 3 times on the chest core
//     (KNOCK. KNOCK. KNOCK.), ejecting the black Void Sap blob, then Splat-blast it (SPLAAAT!) to restore Old Timber!
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';

const W = 480, H = 320;
const FLOOR_Y = 232;
const MUSHROOM_X = 182;
const BRANCH_X0 = 152, BRANCH_X1 = 238, BRANCH_Y = 176;

export function createTimberBossArena(charId, onClear, onLoseLife) {
  let tick = 0;
  let shakeT = 0;
  let clearT = 0;
  let combo = 1;
  let mushroomBoingT = 0;

  const P = {
    x: 148, y: FLOOR_Y, vx: 0, vy: 0, dir: 1,
    onGround: true, invuln: 0, throwCd: 0, state: 'idle',
  };

  const B = {
    x: 322, y: FLOOR_Y,
    hp: 9, maxHp: 9,
    phase: 1,            // 1, 2 = Combat Cycles; 3 = Three Knocks + Sap Finisher
    aiState: 'idle',     // idle | log_toss | root_slam | axe_telegraph | axe_pinned | knocks_ready | sap_ejected | restored
    aiT: 70,
    flashT: 0,
    knocks: 0,           // 0..3 for Three Knocks finisher
    cycleCount: 0,
  };

  let sapBlob = null;    // { x, y, vx, vy, hp }
  const shots = [];
  const hazards = [];    // rolling logs & root spikes
  const particles = [];
  const popups = [];

  function burst(x, y, c, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.0 + Math.random() * 3.0;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, c, life: 20 + Math.random() * 14 });
    }
  }

  function popup(x, y, text, color = PAL.yellow) {
    popups.push({ x, y, text, color, life: 54 });
  }

  function hurtPlayer() {
    if (P.invuln > 0 || clearT > 0) return;
    P.invuln = 85;
    P.vy = -4.2;
    P.vx = P.x < B.x ? -2.4 : 2.4;
    combo = 1;
    shakeT = 10;
    sfx.hurt();
    onLoseLife();
  }

  function hitBossCore(dmg, addScore) {
    if (B.phase === 3) return;
    B.hp = Math.max(1, B.hp - dmg);
    B.flashT = 16;
    shakeT = 9;
    combo = Math.min(8, combo + 1);
    addScore(350 * combo);
    burst(B.x - 6, B.y - 54, PAL.orange, 18);
    sfx.stomp();
    if (B.hp <= 4 && B.phase === 1) {
      B.phase = 2;
      popup(B.x, B.y - 102, 'PHASE 2! TIMBER RAGE!', PAL.orange);
    }
    if (B.hp <= 1) {
      B.phase = 3;
      B.aiState = 'knocks_ready';
      B.aiT = 9999;
      hazards.length = 0;
      popup(W / 2, 118, 'THREE KNOCKS! TAP SPLAT / OLLIE x3!', PAL.yellow);
      sfx.treeCrash();
    } else {
      popup(B.x, B.y - 98, 'CHEST CORE HIT! +' + (350 * combo), PAL.lime);
      B.aiState = 'idle';
      B.aiT = 55;
    }
  }

  function doKnock(addScore) {
    if (B.aiState !== 'knocks_ready') return;
    B.knocks++;
    B.flashT = 12;
    shakeT = 8;
    sfx.threeKnocks();
    burst(B.x - 6, B.y - 52, PAL.orange, 16);
    addScore(400);
    const msgs = ['KNOCK! (1/3)', 'KNOCK! KNOCK! (2/3)', 'KNOCK! KNOCK! KNOCK! IM HOME!'];
    popup(W / 2, 124, msgs[Math.min(2, B.knocks - 1)], PAL.yellow);
    if (B.knocks >= 3) {
      B.aiState = 'sap_ejected';
      sapBlob = { x: B.x - 36, y: B.y - 44, vx: -1.8, vy: -3.2, hp: 1 };
      sfx.sludgeSpawn();
      popup(W / 2, 146, 'VOID SAP EJECTED! SPLAT IT!', PAL.magenta);
    }
  }

  function triggerRestore(addScore) {
    if (clearT > 0) return;
    B.hp = 0;
    B.aiState = 'restored';
    sapBlob = null;
    clearT = 1;
    shakeT = 14;
    addScore(2000);
    sfx.forestRestoreChime();
    burst(B.x, B.y - 52, PAL.orange, 32);
    burst(W / 2, 140, PAL.lime, 24);
    popup(W / 2, 110, 'SPLAAAT! OLD TIMBER RESTORED! +2000', PAL.lime);
  }

  function update(inp, addScore) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (B.flashT > 0) B.flashT--;
    if (P.invuln > 0) P.invuln--;
    if (P.throwCd > 0) P.throwCd--;
    if (mushroomBoingT > 0) mushroomBoingT--;

    if (clearT > 0) {
      clearT++;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]; pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.1; pt.life--;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      if (clearT > 105) onClear();
      return;
    }

    // Player movement (kept inside Round 466 safe zone x=116..364)
    const accel = 0.55, maxV = 3.6;
    if (inp.held('left')) { P.vx = Math.max(-maxV, P.vx - accel); P.dir = -1; }
    else if (inp.held('right')) { P.vx = Math.min(maxV, P.vx + accel); P.dir = 1; }
    else P.vx *= 0.80;

    if ((inp.hit('ollie') || inp.hit('up')) && P.onGround) {
      P.vy = -7.6;
      P.onGround = false;
      sfx.ollie();
    }

    // Three Knocks finisher trigger
    if (B.aiState === 'knocks_ready' && (inp.hit('splat') || inp.hit('ollie') || inp.hit('start'))) {
      doKnock(addScore);
    }

    // Splat shot
    if (inp.hit('splat') && P.throwCd <= 0 && B.aiState !== 'knocks_ready') {
      P.throwCd = 16;
      shots.push({ x: P.x + P.dir * 14, y: P.y - 22, vx: P.dir * 6.4, life: 52 });
      sfx.splat();
    }

    const prevY = P.y;
    P.vy = Math.min(9.2, P.vy + 0.40);
    P.x = Math.max(116, Math.min(364, P.x + P.vx));
    P.y += P.vy;
    P.onGround = false;

    // Mossy branch elevated platform (one-way)
    if (P.vy >= 0 && P.x >= BRANCH_X0 && P.x <= BRANCH_X1 && prevY <= BRANCH_Y + 6 && P.y >= BRANCH_Y) {
      P.y = BRANCH_Y;
      P.vy = 0;
      P.onGround = true;
    }

    // Floor collision
    if (P.y >= FLOOR_Y) {
      P.y = FLOOR_Y;
      P.vy = 0;
      P.onGround = true;
    }

    // Bouncy Neon Mushroom spring launch!
    if (Math.abs(P.x - MUSHROOM_X) < 18 && P.y >= FLOOR_Y - 14 && P.vy >= 0) {
      P.vy = -9.6;
      P.onGround = false;
      mushroomBoingT = 18;
      sfx.mushroomBoing();
      burst(MUSHROOM_X, FLOOR_Y - 12, PAL.magenta, 8);
    }

    P.state = !P.onGround ? (P.vy < 0 ? 'ollie' : 'fall') : (Math.abs(P.vx) > 0.4 ? 'skate' : 'idle');

    // Boss AI
    B.aiT--;
    if (B.phase < 3) {
      if (B.aiState === 'idle' && B.aiT <= 0) {
        const seq = ['log_toss', 'root_slam', 'axe_telegraph'];
        B.aiState = seq[B.cycleCount % seq.length];
        B.cycleCount++;
        if (B.aiState === 'log_toss') {
          B.aiT = 56;
          hazards.push({ kind: 'log', x: B.x - 30, y: FLOOR_Y - 14, vx: B.phase === 2 ? -3.4 : -2.6, life: 130 });
          sfx.logRumble();
        } else if (B.aiState === 'root_slam') {
          B.aiT = 58;
          shakeT = 8;
          sfx.treeCrash();
          hazards.push({ kind: 'spike', x: Math.max(130, Math.min(270, P.x)), y: FLOOR_Y, t: 0, maxT: 54 });
        } else if (B.aiState === 'axe_telegraph') {
          B.aiT = 36;
          popup(B.x - 10, B.y - 102, 'AXE CHOP!', PAL.orange);
        }
      } else if (B.aiState === 'axe_telegraph' && B.aiT <= 0) {
        B.aiState = 'axe_pinned';
        B.aiT = 155;
        shakeT = 12;
        sfx.axeThwock();
        popup(B.x - 16, B.y - 102, 'AXE STUCK! HIT CHEST CORE!', PAL.yellow);
      } else if ((B.aiState === 'log_toss' || B.aiState === 'root_slam' || B.aiState === 'axe_pinned') && B.aiT <= 0) {
        B.aiState = 'idle';
        B.aiT = B.phase === 2 ? 36 : 48;
      }
    }

    // Update ejected Void Sap blob (Phase 3 finisher)
    if (sapBlob) {
      sapBlob.vy += 0.25;
      sapBlob.x = Math.max(142, Math.min(286, sapBlob.x + sapBlob.vx));
      sapBlob.y += sapBlob.vy;
      if (sapBlob.y >= FLOOR_Y - 10) {
        sapBlob.y = FLOOR_Y - 10;
        sapBlob.vy = -3.8;
        sapBlob.vx = (Math.random() < 0.5 ? -1.4 : 1.4);
      }
      // Player stomp or close Splat blasts it!
      if (Math.hypot(P.x - sapBlob.x, (P.y - 16) - sapBlob.y) < 26) {
        triggerRestore(addScore);
        return;
      }
    }

    // Update shots
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.x += s.vx; s.life--;
      if (sapBlob && Math.hypot(s.x - sapBlob.x, s.y - sapBlob.y) < 22) {
        shots.splice(i, 1);
        triggerRestore(addScore);
        return;
      }
      // Hit Timber Terror's exposed chest core when axe is pinned (or elevated shot!)
      if (B.phase < 3 && Math.abs(s.x - (B.x - 8)) < 32 && Math.abs(s.y - (B.y - 52)) < 32) {
        shots.splice(i, 1);
        if (B.aiState === 'axe_pinned') {
          hitBossCore(2, addScore);
        } else {
          B.flashT = 6;
          addScore(40);
          burst(s.x, s.y, PAL.orange, 6);
          popup(B.x - 10, B.y - 84, 'WAIT FOR AXE STUCK!', PAL.cyan);
        }
        continue;
      }
      if (s.life <= 0 || s.x < 90 || s.x > W - 90) shots.splice(i, 1);
    }

    // Player aerial stomp onto Timber Terror's chest core while axe is pinned
    if (B.aiState === 'axe_pinned' && P.vy > 0 && Math.abs(P.x - (B.x - 10)) < 34 && Math.abs(P.y - (B.y - 54)) < 26) {
      P.vy = -6.8;
      P.vx = -3.0;
      hitBossCore(3, addScore);
    }

    // Update hazards
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      if (h.kind === 'log') {
        h.x += h.vx; h.life--;
        if (Math.hypot(P.x - h.x, (P.y - 14) - h.y) < 20) hurtPlayer();
        if (h.life <= 0 || h.x < 80) hazards.splice(i, 1);
      } else if (h.kind === 'spike') {
        h.t++;
        if (h.t > 20 && h.t < 44 && Math.abs(P.x - h.x) < 18 && P.y > FLOOR_Y - 24) hurtPlayer();
        if (h.t >= h.maxT) hazards.splice(i, 1);
      }
    }

    // Particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i]; pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.12; pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.6; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function draw(ctx, art, i1, i2, i3) {
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);

    // Camp Weird aurora & pine parallax
    if (i3 && i3.campBg) {
      for (const l of i3.campBg) {
        if (!l || !l.img) continue;
        ctx.drawImage(l.img, 0, 0);
      }
    } else {
      ctx.fillStyle = PAL.void;
      ctx.fillRect(0, 0, W, H);
    }

    // Great Pine Clearing mossy floor
    for (let x = 0; x < W; x += 16) {
      if (i3) {
        i3.drawCampTile(ctx, 1, 0, x, FLOOR_Y);
        for (let y = FLOOR_Y + 16; y < H; y += 16) i3.drawCampTile(ctx, 3, 0, x, y);
      } else {
        ctx.fillStyle = '#3b2416';
        ctx.fillRect(x, FLOOR_Y, 16, H - FLOOR_Y);
      }
    }

    // Elevated mossy branch platform (for hitting chest core!)
    for (let x = BRANCH_X0; x < BRANCH_X1; x += 16) {
      if (i3) i3.drawCampTile(ctx, 1, 2, x, BRANCH_Y);
      else { ctx.fillStyle = PAL.lime; ctx.fillRect(x, BRANCH_Y, 16, 6); }
    }

    // Bouncy Neon Mushroom
    if (i3) i3.drawBouncyMushroom(ctx, mushroomBoingT > 0, MUSHROOM_X, FLOOR_Y);

    // Central tree stump where Timber Terror's axe gets pinned
    ctx.fillStyle = '#4a2b18';
    ctx.fillRect(262, FLOOR_Y - 14, 24, 14);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(264, FLOOR_Y - 14, 20, 4);

    // Hazards (Rolling Logs & Root Slam Spikes)
    for (const h of hazards) {
      if (h.kind === 'log') {
        if (i3) i3.drawRollingLog(ctx, tick * 0.28, h.x, h.y, 1);
        else { ctx.fillStyle = '#8b5a2b'; ctx.beginPath(); ctx.arc(h.x, h.y, 14, 0, Math.PI * 2); ctx.fill(); }
      } else if (h.kind === 'spike') {
        if (h.t <= 20) {
          ctx.fillStyle = 'rgba(255,122,24,0.5)';
          ctx.fillRect(h.x - 14, FLOOR_Y - 4, 28, 4);
        } else {
          ctx.fillStyle = '#4a2b18';
          ctx.beginPath();
          ctx.moveTo(h.x - 14, FLOOR_Y);
          ctx.lineTo(h.x, FLOOR_Y - 28);
          ctx.lineTo(h.x + 14, FLOOR_Y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = PAL.orange; ctx.lineWidth = 2; ctx.stroke();
        }
      }
    }

    // Timber Terror Boss (96x96!)
    let bAnim = 'idle';
    if (B.aiState === 'axe_telegraph') bAnim = 'axe_chop';
    else if (B.aiState === 'axe_pinned') bAnim = 'axe_pinned';
    else if (B.aiState === 'knocks_ready' || B.aiState === 'sap_ejected') bAnim = 'stunned';
    else if (B.aiState === 'root_slam') bAnim = 'root_slam';
    else if (B.aiState === 'log_toss') bAnim = 'log_toss';
    else if (B.aiState === 'restored') bAnim = 'restored';

    if (B.flashT === 0 || Math.floor(B.flashT / 2) % 2 === 0) {
      if (i3) i3.drawTimberTerror(ctx, bAnim, tick * 0.14, B.x, B.y, false, 1);
    }

    // Pulsing Tangerine Chest Core beacon when vulnerable or in Three Knocks finisher
    if (B.aiState === 'axe_pinned' || B.aiState === 'knocks_ready') {
      const pulse = 1 + Math.sin(tick * 0.25) * 0.3;
      ctx.fillStyle = 'rgba(255,122,24,0.45)';
      ctx.beginPath(); ctx.arc(B.x - 6, B.y - 52, 12 * pulse, 0, Math.PI * 2); ctx.fill();
      if (i3) i3.drawCampLandmark(ctx, 'tangerine_frag_f0', B.x - 14, B.y - 60, 1);
    }

    // Ejected black Void Sap blob
    if (sapBlob) {
      ctx.fillStyle = '#07060d';
      ctx.beginPath(); ctx.arc(sapBlob.x, sapBlob.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 2; ctx.stroke();
      drawTextShadow(ctx, 'SPLAT!', sapBlob.x, sapBlob.y - 22, PAL.magenta, '#07060d', 1, 'center');
    }

    // Splat shots
    for (const s of shots) {
      ctx.fillStyle = PAL.lime;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Player skater
    const blink = P.invuln > 0 && Math.floor(tick / 4) % 2 === 0;
    if (!blink) {
      const sh = art.sheets[charId] || art.sheets.alien;
      drawFrame(ctx, sh, P.state, P.x - 24, P.y - 44, P.dir < 0, tick / 6);
    }

    // Particles & popups
    for (const pt of particles) {
      ctx.fillStyle = pt.c;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 3);
    }
    for (const { pop: p, y: py_ } of layoutPopups(popups)) {
      drawTextShadow(ctx, p.text, Math.round(p.x), Math.round(py_), p.color, '#07060d', 1, 'center');
    }

    // Boss HP Bar & Dynamic Hint (Round 466 safe-zone aware)
    const hpPct = Math.max(0, B.hp / B.maxHp);
    let hintText = globalThis.__SK8_ROUND ? 'BOUNCE MUSHROOM WHEN AXE STICKS!' : 'DODGE LOGS! BOUNCE MUSHROOM WHEN AXE STICKS!';
    if (B.aiState === 'axe_pinned') hintText = 'AXE PINNED! BOUNCE & SPLAT CHEST CORE!';
    else if (B.aiState === 'knocks_ready') hintText = 'THREE KNOCKS (' + B.knocks + '/3)! TAP SPLAT / OLLIE!';
    else if (B.aiState === 'sap_ejected') hintText = 'SPLAT THE EJECTED VOID SAP BLOB!';
    else if (B.aiState === 'restored') hintText = 'OLD TIMBER RESTORED! FRAGMENT 2/8!';

    if (globalThis.__SK8_ROUND) {
      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(136, 82, 208, 17);
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 1;
      ctx.strokeRect(136, 82, 208, 17);
      drawTextShadow(ctx, 'TIMBER TERROR', 142, 87, PAL.orange, 1);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(228, 87, 108, 7);
      ctx.fillStyle = B.phase === 3 ? PAL.lime : PAL.orange;
      ctx.fillRect(228, 87, Math.round(108 * hpPct), 7);

      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(118, 238, 244, 20);
      ctx.strokeStyle = PAL.cyan; ctx.lineWidth = 1;
      ctx.strokeRect(118, 238, 244, 20);
      drawTextShadow(ctx, hintText, W / 2, 244, PAL.yellow, '#07060d', 1, 'center');
    } else {
      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(108, 34, 264, 22);
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 1;
      ctx.strokeRect(108, 34, 264, 22);
      drawTextShadow(ctx, 'BOSS: TIMBER TERROR', 116, 39, PAL.orange, 1);
      if (B.phase === 3) drawTextShadow(ctx, 'KNOCKS ' + B.knocks + '/3', 296, 39, PAL.yellow, 1);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(116, 48, 248, 5);
      ctx.fillStyle = B.phase === 3 ? PAL.lime : PAL.orange;
      ctx.fillRect(116, 48, Math.round(248 * hpPct), 5);

      ctx.fillStyle = 'rgba(7,6,13,0.86)';
      ctx.fillRect(10, H - 24, W - 20, 18);
      ctx.strokeStyle = PAL.cyan; ctx.lineWidth = 1;
      ctx.strokeRect(10, H - 24, W - 20, 18);
      drawTextShadow(ctx, hintText, W / 2, H - 19, PAL.yellow, '#07060d', 1, 'center');
    }

    ctx.restore();
  }

  return {
    update,
    draw,
    getCombo: () => combo,
    getProgress: () => 1 - B.hp / B.maxHp,
    getBossState: () => ({
      name: 'TIMBER TERROR',
      hp: B.hp,
      maxHp: B.maxHp,
      phase: B.phase,
      aiState: B.aiState,
      knocks: B.knocks,
      cleared: clearT > 0,
    }),
    debugTriggerFinisher: (addScore = () => {}) => {
      B.phase = 3;
      B.knocks = 3;
      triggerRestore(addScore);
    },
  };
}
