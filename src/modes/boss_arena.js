// MODE_BOSS_ARENA — Stage 2-4: The Deep End vs. The Grind Reaper (World 01 Boss)
// 3-Phase Boss Showdown faithful to Issue 002 (pp. 9–22):
//   Phase 1 & 2: Dodge Rail Dash, Grind Sweep & Sludge Surge; Ground-Slam (Down in air) the 3 glowing cracked rail anchors!
//   Phase 3: Reaper stumbles off-rail — stomp/hit to knock scythe, then ride the lit Magenta Launch Rail into the Fragment Beam (SPLAAAT!)
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';

const W = 480, H = 320;
const FLOOR_Y = 232;
const RAIL_Y = 224;

export function createBossArena(charId, onClear, onLoseLife) {
  let tick = 0;
  let shakeT = 0;
  let clearT = 0;
  let combo = 1;

  // Player state (starts inside Round 466 safe zone too)
  const P = {
    x: 152, y: FLOOR_Y, vx: 0, vy: 0, dir: 1,
    onGround: true, slamming: false, invuln: 0, throwCd: 0, state: 'idle',
  };

  // 3 Cracked Rusty Rail Anchors across the Deep End bowl floor (all inside x 156..324)
  const anchors = [
    { x: 156, intact: true, hitFlash: 0 },
    { x: 240, intact: true, hitFlash: 0 },
    { x: 324, intact: true, hitFlash: 0 },
  ];

  // Boss: The Grind Reaper
  const B = {
    x: 320, y: FLOOR_Y, vx: -1.6, dir: -1,
    hp: 12, maxHp: 12,
    phase: 1,          // 1 = Initial / Rail Attacks, 2 = Rail Anchor Break, 3 = Stunned / Launch Rail Finisher
    aiState: 'idle',   // idle | telegraph_dash | dash | sweep | sludge | stunned | scythe_gone | melting
    aiT: 60,
    flashT: 0,
    scytheKnocked: false,
    absorbHintT: 0,
  };

  let launchRailLit = false;
  let beamT = 0;
  const shots = [];
  const hazards = [];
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
    popups.push({ x, y, text, color, life: 52 });
  }

  function hurtPlayer() {
    if (P.invuln > 0 || clearT > 0) return;
    P.invuln = 85;
    P.vy = -4.2;
    P.vx = (P.x < B.x ? -2.4 : 2.4);
    combo = 1;
    shakeT = 10;
    sfx.hurt();
    burst(P.x, P.y - 16, PAL.magenta, 12);
    popup(P.x, P.y - 36, 'OUCH!', PAL.magenta);
    onLoseLife();
  }

  function breakAnchor(idx, addScore) {
    const a = anchors[idx];
    if (!a || !a.intact) return;
    a.intact = false;
    a.hitFlash = 24;
    B.hp = Math.max(3, B.hp - 3);
    B.flashT = 22;
    shakeT = 14;
    combo = Math.min(8, combo + 1);
    sfx.railShatter();
    burst(a.x, FLOOR_Y - 6, PAL.orange, 20);
    burst(a.x, FLOOR_Y - 12, PAL.yellow, 12);
    for (let i = popups.length - 1; i >= 0; i--) {
      if (popups[i].text.includes('RAIL BROKEN')) popups.splice(i, 1);
    }
    const labelX = Math.max(96, Math.min(W - 96, a.x));
    popup(labelX, FLOOR_Y - 64, 'THOOOM! RAIL BROKEN!', PAL.yellow);
    addScore(500 * combo);

    const remaining = anchors.filter((an) => an.intact).length;
    if (remaining === 2) {
      B.phase = 2;
      popup(W / 2, 118, '2 RAILS LEFT! KEEP SLAMMING!', PAL.cyan);
    } else if (remaining === 1) {
      B.phase = 2;
      popup(W / 2, 118, '1 RAIL LEFT!', PAL.orange);
    } else {
      B.phase = 3;
      B.aiState = 'stunned';
      B.aiT = 9999;
      B.vx = 0;
      hazards.length = 0;
      sfx.reaperRoar();
      popup(W / 2, 118, 'RAILS SHATTERED! STOMP REAPER!', PAL.lime);
    }
  }

  function triggerFinisher(addScore) {
    if (clearT > 0) return;
    B.hp = 0;
    B.aiState = 'melting';
    beamT = 1;
    clearT = 1;
    shakeT = 20;
    sfx.worldRestoreChime();
    sfx.sludgeMelt();
    addScore(2500);
    burst(B.x, B.y - 28, PAL.magenta, 32);
    burst(B.x, B.y - 28, PAL.cyan, 24);
    popup(W / 2, 116, 'SPLAAAT! REAPER MELTED!', PAL.magenta);
  }

  function update(inp, addScore) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (P.invuln > 0) P.invuln--;
    if (P.throwCd > 0) P.throwCd--;
    if (B.flashT > 0) B.flashT--;
    if (B.absorbHintT > 0) B.absorbHintT--;

    if (clearT > 0) {
      clearT++;
      if (beamT > 0) beamT++;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.12; pt.life--;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].y -= 0.45; popups[i].life--;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
      if (clearT > 95) {
        sfx.grindStop();
        onClear();
      }
      return;
    }

    // --- Player Movement ---
    const moveAcc = P.onGround ? 0.42 : 0.28;
    const maxSpd = charId === 'dead_shift' ? 3.5 : 3.1;
    if (inp.held('left')) { P.vx -= moveAcc; P.dir = -1; }
    else if (inp.held('right')) { P.vx += moveAcc; P.dir = 1; }
    else P.vx *= P.onGround ? 0.78 : 0.92;
    P.vx = Math.max(-maxSpd, Math.min(maxSpd, P.vx));

    // Ollie
    if (inp.hit('ollie') && P.onGround) {
      P.vy = charId === 'dead_shift' ? -7.8 : -7.3;
      P.onGround = false;
      P.slamming = false;
      sfx.ollie();
    }

    // Ground Slam (press Down while airborne, OR press Down directly over an intact anchor)
    if (inp.hit('down')) {
      if (!P.onGround && !P.slamming) {
        P.slamming = true;
        P.vy = 8.8;
        P.vx *= 0.25;
        sfx.stomp();
      } else if (P.onGround) {
        const nearIdx = anchors.findIndex((a) => a.intact && Math.abs(P.x - a.x) < 26);
        if (nearIdx >= 0) {
          P.vy = -4.2;
          P.onGround = false;
          P.slamming = true;
          sfx.ollie();
        }
      }
    }

    // Splat shot (B)
    if (inp.hit('splat') && P.throwCd <= 0) {
      P.throwCd = 18;
      shots.push({ x: P.x + P.dir * 14, y: P.y - 16, vx: P.dir * 5.6, life: 52 });
      sfx.splatThrow();
    }

    // Physics
    P.vy += P.slamming ? 0.55 : 0.34;
    P.x += P.vx;
    P.y += P.vy;

    const minX = globalThis.__SK8_ROUND ? 116 : 86;
    const maxX = globalThis.__SK8_ROUND ? 364 : 394;
    if (P.x < minX) { P.x = minX; P.vx = Math.max(0, P.vx); }
    if (P.x > maxX) { P.x = maxX; P.vx = Math.min(0, P.vx); }

    if (P.y >= FLOOR_Y) {
      const wasSlam = P.slamming;
      P.y = FLOOR_Y;
      P.vy = 0;
      P.onGround = true;
      P.slamming = false;
      if (wasSlam) {
        shakeT = Math.max(shakeT, 8);
        sfx.land();
        burst(P.x, FLOOR_Y, PAL.cyan, 10);
        for (let i = 0; i < anchors.length; i++) {
          if (anchors[i].intact && Math.abs(P.x - anchors[i].x) < 34) {
            breakAnchor(i, addScore);
            break;
          }
        }
      }
    }

    // Player anim state
    if (P.slamming) P.state = 'fall';
    else if (!P.onGround) P.state = P.vy < 0 ? 'ollie' : 'fall';
    else if (P.throwCd > 8) P.state = 'throw';
    else if (Math.abs(P.vx) > 0.35) P.state = 'skate';
    else P.state = 'idle';

    // --- Boss AI (The Grind Reaper) ---
    B.aiT--;
    if (B.phase <= 2) {
      if (B.aiState === 'idle') {
        B.dir = P.x < B.x ? -1 : 1;
        B.x += B.dir * 0.7;
        if (B.aiT <= 0) {
          const r = (tick >> 4) % 3;
          if (r === 0) {
            B.aiState = 'telegraph_dash';
            B.aiT = 34;
            B.dir = P.x < B.x ? -1 : 1;
            sfx.metalScrape();
          } else if (r === 1) {
            B.aiState = 'sweep';
            B.aiT = 44;
            B.dir = P.x < B.x ? -1 : 1;
            sfx.metalScrape();
          } else {
            B.aiState = 'sludge';
            B.aiT = 46;
            sfx.sludgeSpawn();
            for (const svx of [-2.0, 2.0]) {
              hazards.push({ x: B.x, y: B.y - 30, vx: svx + (P.x < B.x ? -0.4 : 0.4), vy: -4.8, life: 130 });
            }
          }
        }
      } else if (B.aiState === 'telegraph_dash') {
        if (B.aiT <= 0) {
          B.aiState = 'dash';
          B.aiT = 38;
          B.vx = B.dir * (B.phase === 2 ? 4.8 : 4.1);
          sfx.boost();
        }
      } else if (B.aiState === 'dash') {
        B.x += B.vx;
        if (tick % 3 === 0) burst(B.x - B.dir * 16, FLOOR_Y - 4, PAL.orange, 2);
        if (B.aiT <= 0 || B.x < 126 || B.x > 354) {
          B.vx = 0;
          B.aiState = 'idle';
          B.aiT = B.phase === 2 ? 44 : 58;
        }
      } else if (B.aiState === 'sweep') {
        B.x += B.dir * 1.4;
        if (B.aiT <= 0) {
          B.aiState = 'idle';
          B.aiT = 50;
        }
      } else if (B.aiState === 'sludge') {
        if (B.aiT <= 0) {
          B.aiState = 'idle';
          B.aiT = 52;
        }
      }
      B.x = Math.max(126, Math.min(354, B.x));
    } else {
      B.x += (240 - B.x) * 0.04;
      B.dir = P.x < B.x ? -1 : 1;
    }

    // --- Shots ---
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.x += s.vx; s.life--;
      if (Math.abs(s.x - B.x) < 26 && Math.abs(s.y - (B.y - 26)) < 28) {
        shots.splice(i, 1);
        if (B.phase <= 2) {
          B.flashT = 10;
          B.absorbHintT = 110;
          sfx.sludgeSpawn();
          burst(B.x, B.y - 26, PAL.magenta, 8);
          popup(B.x, B.y - 54, 'HE ATE IT! SLAM RAILS!', PAL.magenta);
        } else if (!B.scytheKnocked) {
          B.scytheKnocked = true;
          B.hp = Math.max(2, B.hp - 1);
          launchRailLit = true;
          B.aiState = 'scythe_gone';
          B.flashT = 20;
          shakeT = 12;
          sfx.splatHit();
          burst(B.x, B.y - 24, PAL.lime, 18);
          popup(B.x, B.y - 56, 'SCYTHE KNOCKED! HIT LAUNCH RAIL!', PAL.lime);
          addScore(600);
        }
        continue;
      }
      if (s.life <= 0 || s.x < 40 || s.x > W - 40) shots.splice(i, 1);
    }

    // --- Sludge Hazards ---
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.x += h.vx; h.y += h.vy; h.vy += 0.22; h.life--;
      if (h.y > FLOOR_Y - 4) { h.y = FLOOR_Y - 4; h.vy = 0; h.vx *= 0.85; }
      if (Math.abs(P.x - h.x) < 14 && Math.abs((P.y - 14) - h.y) < 16) {
        hazards.splice(i, 1);
        hurtPlayer();
        continue;
      }
      if (h.life <= 0) hazards.splice(i, 1);
    }

    // --- Player vs Reaper Collision ---
    const dx = Math.abs(P.x - B.x);
    const dy = (B.y - 24) - (P.y - 14);
    const sweepBonus = B.aiState === 'sweep' ? 14 : 0;
    if (dx < 24 + sweepBonus && Math.abs(dy) < 28) {
      if (B.phase === 3) {
        if (!B.scytheKnocked) {
          B.scytheKnocked = true;
          B.hp = Math.max(2, B.hp - 1);
          launchRailLit = true;
          B.aiState = 'scythe_gone';
          B.flashT = 22;
          P.vy = -6.8;
          shakeT = 12;
          sfx.stomp();
          burst(B.x, B.y - 24, PAL.lime, 18);
          popup(B.x, B.y - 56, 'SCYTHE KNOCKED! HIT LAUNCH RAIL!', PAL.lime);
          addScore(600);
        } else if (P.vy > 0 && P.y < FLOOR_Y - 8) {
          triggerFinisher(addScore);
        }
      } else if (P.vy > 0 && P.y - P.vy <= B.y - 24) {
        P.vy = -6.2;
        sfx.stomp();
        popup(B.x, B.y - 54, 'SLAM THE CRACKED RAILS!', PAL.yellow);
      } else {
        hurtPlayer();
      }
    }

    // --- Magenta Launch Rail Finisher ---
    if (launchRailLit) {
      if (P.x >= 146 && P.x <= 212 && P.y >= FLOOR_Y - 34) {
        triggerFinisher(addScore);
      }
    }

    // Particles & Popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.14; pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.45; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function draw(ctx, art, i1, i2) {
    ctx.save();
    if (shakeT > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));

    // 1. Deep End Underground Bowl Backdrop
    ctx.fillStyle = '#090614';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#151028';
    for (let x = 24; x < W; x += 64) ctx.fillRect(x, 0, 14, FLOOR_Y);

    // Wall CRT Monitor (Dr. Void cameo)
    ctx.fillStyle = '#251e3e';
    ctx.fillRect(344, 128, 30, 22);
    ctx.fillStyle = '#100820';
    ctx.fillRect(347, 131, 24, 16);
    ctx.fillStyle = (tick >> 4) % 2 ? PAL.magenta : PAL.cyan;
    ctx.fillRect(355, 137, 3, 3);
    ctx.fillRect(361, 137, 3, 3);

    // 2. Chained Magenta Prism Fragment suspended above bowl centre
    const fragY = 128 + Math.sin(tick * 0.08) * 3;
    if (clearT === 0) {
      ctx.strokeStyle = '#665b80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(184, 72); ctx.lineTo(240, fragY);
      ctx.moveTo(296, 72); ctx.lineTo(240, fragY);
      ctx.stroke();
    }
    ctx.fillStyle = launchRailLit ? 'rgba(255,43,214,0.38)' : 'rgba(255,43,214,0.20)';
    ctx.beginPath();
    ctx.arc(240, fragY, launchRailLit ? 22 + Math.sin(tick * 0.25) * 4 : 15, 0, Math.PI * 2);
    ctx.fill();
    if (i2) i2.drawCityProp(ctx, 8, 2, 2, 2, 224, fragY - 16, 1);
    else i1.drawFragment(ctx, 2, 240, fragY, 2);

    // Magenta Crown Graffiti on bowl wall
    if (i2) i2.drawCityProp(ctx, 4, 2, 2, 2, 128, FLOOR_Y - 46, 1);

    // 3. Bowl Coping, Quarter-Pipes & Concrete Floor
    ctx.fillStyle = '#1d1633';
    ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    if (i2) {
      for (let x = 0; x < W; x += 16) {
        i2.drawCityTile(ctx, 8 + ((x >> 4) % 4), 1, x, FLOOR_Y);
        for (let y = FLOOR_Y + 16; y < H; y += 16) {
          i2.drawCityTile(ctx, 4, 0, x, y);
        }
      }
      i2.drawCityProp(ctx, 0, 2, 2, 2, 76, FLOOR_Y - 32, 1);
      i2.drawCityProp(ctx, 2, 2, 2, 2, 372, FLOOR_Y - 32, 1);
    } else {
      ctx.fillStyle = '#4c4668';
      ctx.fillRect(0, FLOOR_Y, W, 4);
    }

    // 4. Rusty Grind Rails & 3 Cracked Anchor Pads
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (!a.intact) continue;
      for (let rx = a.x - 32; rx <= a.x + 16; rx += 16) {
        const col = rx === a.x - 32 ? 12 : rx === a.x + 16 ? 15 : 13;
        if (i2) i2.drawCityTile(ctx, col, 0, rx, RAIL_Y);
      }
      if (i2) i2.drawCityTile(ctx, 14, 0, a.x - 8, RAIL_Y);
      const glow = 0.45 + 0.45 * Math.sin(tick * 0.2 + i);
      ctx.strokeStyle = 'rgba(255,210,48,' + glow.toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(a.x - 10, RAIL_Y - 2, 20, 12);
      drawTextShadow(ctx, 'SLAM', a.x, RAIL_Y - 12, PAL.yellow, '#07060d', 1, 'center');
    }

    // 5. Phase 3 Lit Magenta Launch Rail!
    if (launchRailLit && clearT === 0) {
      if (i2) {
        i2.drawCityTile(ctx, 12, 1, 148, FLOOR_Y - 16);
        i2.drawCityTile(ctx, 13, 1, 164, FLOOR_Y - 16);
        i2.drawCityTile(ctx, 14, 1, 180, FLOOR_Y - 24);
        i2.drawCityTile(ctx, 15, 1, 196, FLOOR_Y - 32);
      } else {
        ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(148, FLOOR_Y - 4); ctx.lineTo(208, FLOOR_Y - 28); ctx.stroke();
      }
      drawTextShadow(ctx, 'GRIND >>', 178, FLOOR_Y - 40, PAL.magenta, '#07060d', 1, 'center');
    }

    // 6. Magenta Fragment Finisher Beam (SPLAAAT!)
    if (beamT > 0) {
      ctx.strokeStyle = PAL.magenta;
      ctx.lineWidth = Math.max(4, 18 - beamT * 0.2);
      ctx.beginPath();
      ctx.moveTo(240, fragY);
      ctx.lineTo(B.x, B.y - 26);
      ctx.stroke();
      ctx.strokeStyle = PAL.white;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(240, fragY);
      ctx.lineTo(B.x, B.y - 26);
      ctx.stroke();
    }

    // 7. Boss: The Grind Reaper
    if (B.aiState === 'telegraph_dash') {
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(B.x, B.y - 26);
      ctx.lineTo(B.x + B.dir * 68, B.y - 26);
      ctx.stroke();
      drawTextShadow(ctx, 'DASH!', B.x, B.y - 68, PAL.orange, '#07060d', 1, 'center');
    }
    const reaperAnim =
      B.aiState === 'melting' ? 'defeated' :
      B.aiState === 'stunned' || B.aiState === 'scythe_gone' ? 'stunned' :
      B.aiState === 'dash' || B.aiState === 'telegraph_dash' ? 'rail_dash' :
      B.aiState === 'sweep' ? 'scythe_sweep' :
      B.aiState === 'sludge' ? 'sludge_surge' : 'idle';
    if (B.flashT === 0 || Math.floor(B.flashT / 2) % 2 === 0) {
      if (i2) i2.drawReaper(ctx, reaperAnim, tick * 0.16, B.x, B.y, B.dir < 0, 1);
    }

    // 8. Sludge Hazards & Player Shots
    for (const h of hazards) {
      ctx.fillStyle = '#1b0d2e';
      ctx.beginPath(); ctx.arc(Math.round(h.x), Math.round(h.y), 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.magenta;
      ctx.beginPath(); ctx.arc(Math.round(h.x), Math.round(h.y) - 2, 4, 0, Math.PI * 2); ctx.fill();
    }
    for (const s of shots) {
      drawFrame(ctx, art.sheets.items_fx, 'splat_drop', s.x - 8, s.y - 8, false, tick / 6);
    }

    // 9. Player Skater
    const skSheet = art.sheets[charId] || art.sheets.alien;
    if (P.invuln === 0 || Math.floor(P.invuln / 4) % 2 === 0) {
      drawFrame(ctx, skSheet, P.state, P.x - skSheet.fw / 2, P.y - skSheet.fh, P.dir < 0, tick / 8);
    }

    // 10. Particles & Popups
    for (const pt of particles) {
      ctx.fillStyle = pt.c;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 3);
    }
    for (const { pop: pop, y: py_ } of layoutPopups(popups)) {
      drawTextShadow(ctx, pop.text, Math.round(pop.x), Math.round(py_), pop.color, '#07060d', 1, 'center');
    }

    // 11. Boss HP Bar & Phase Objective Banner (Round 466x466 + Landscape safe!)
    const hpPct = Math.max(0, B.hp / B.maxHp);
    const intactCount = anchors.filter((a) => a.intact).length;
    const hintText =
      B.phase <= 2 ? 'SLAM ' + intactCount + ' CRACKED RAIL' + (intactCount === 1 ? '' : 'S') + ' (JUMP + DOWN)' :
      !B.scytheKnocked ? 'STOMP OR SPLAT STUNNED REAPER!' :
      'GRIND THE MAGENTA LAUNCH RAIL!';

    if (globalThis.__SK8_ROUND) {
      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(136, 82, 208, 17);
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
      ctx.strokeRect(136, 82, 208, 17);
      drawTextShadow(ctx, 'GRIND REAPER', 142, 87, PAL.magenta, 1);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(222, 87, 114, 7);
      ctx.fillStyle = B.phase === 3 ? PAL.lime : PAL.magenta;
      ctx.fillRect(222, 87, Math.round(114 * hpPct), 7);

      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(122, 238, 236, 20);
      ctx.strokeStyle = PAL.cyan; ctx.lineWidth = 1;
      ctx.strokeRect(122, 238, 236, 20);
      drawTextShadow(ctx, hintText, W / 2, 244, PAL.yellow, '#07060d', 1, 'center');
    } else {
      ctx.fillStyle = 'rgba(7,6,13,0.88)';
      ctx.fillRect(108, 34, 264, 22);
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
      ctx.strokeRect(108, 34, 264, 22);
      drawTextShadow(ctx, 'BOSS: THE GRIND REAPER', 116, 39, PAL.magenta, 1);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(116, 48, 248, 5);
      ctx.fillStyle = B.phase === 3 ? PAL.lime : PAL.magenta;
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
      name: 'THE GRIND REAPER',
      hp: B.hp,
      maxHp: B.maxHp,
      phase: B.phase,
      aiState: B.aiState,
      anchorsIntact: anchors.filter((a) => a.intact).length,
      scytheKnocked: B.scytheKnocked,
      launchRailLit,
      cleared: clearT > 0,
    }),
    debugBreakAnchor: (idx, addScore = () => {}) => breakAnchor(idx, addScore),
    debugTriggerFinisher: (addScore = () => {}) => {
      anchors.forEach((a) => { a.intact = false; });
      B.phase = 3;
      B.scytheKnocked = true;
      launchRailLit = true;
      triggerFinisher(addScore);
    },
  };
}
