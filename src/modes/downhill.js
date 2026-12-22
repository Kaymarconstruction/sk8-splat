// MODE_DOWNHILL — Stage 3-2: "The Log Run" Sloped Pine Mountain Descent (Level 3, p. 6)
import { drawFrame, PAL } from '../sprites.js';
import { drawTextShadow } from '../font.js';
import { sfx } from '../audio.js';
import { layoutPopups } from '../popups.js';

const W = 480, H = 320;
const COURSE_LEN = 2600;
const PLAYER_X = 118;

function slopeYAt(sx) {
  return Math.round(142 + sx * 0.24);
}

export function createDownhill(charId, onClear, onLoseLife) {
  let dist = 0;
  let speed = 3.8;
  let tick = 0;
  let combo = 1;
  let invuln = 0;
  let clearT = 0;
  let shakeT = 0;

  const P = { yOff: 0, vy: 0, onGround: true, grinding: false, ducking: false, state: 'skate' };

  const rails = [];
  const logs = [];
  const branches = [];
  const tokens = [];
  const particles = [];
  const popups = [];

  for (let d = 220; d < COURSE_LEN - 200; d += 170) {
    const kind = Math.floor(d / 170) % 4;
    if (kind === 0) {
      logs.push({ d: d + 40, hit: false, spinOffset: d * 0.1 });
      for (let i = 0; i < 4; i++) tokens.push({ d: d + 10 + i * 24, yOff: -42 - Math.sin((i / 3) * Math.PI) * 18, taken: false });
    } else if (kind === 1) {
      const len = 135;
      rails.push({ d, len, yOff: -34 });
      for (let i = 0; i < 5; i++) tokens.push({ d: d + 16 + i * 24, yOff: -50, taken: false });
    } else if (kind === 2) {
      branches.push({ d, hit: false });
      for (let i = 0; i < 3; i++) tokens.push({ d: d - 10 + i * 22, yOff: -10, taken: false });
      logs.push({ d: d + 115, hit: false, spinOffset: 2 });
    } else {
      logs.push({ d, hit: false, spinOffset: 0 });
      rails.push({ d: d + 75, len: 105, yOff: -30 });
      for (let i = 0; i < 4; i++) tokens.push({ d: d + 85 + i * 24, yOff: -46, taken: false });
    }
  }

  function burst(x, y, c, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 2.5;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, c, life: 16 + Math.random() * 12 });
    }
  }

  function popup(x, y, text, color = PAL.yellow) {
    popups.push({ x, y, text, color, life: 42 });
  }

  function hurt() {
    if (invuln > 0 || clearT > 0) return;
    invuln = 75;
    combo = 1;
    speed = Math.max(3.0, speed - 1.2);
    shakeT = 10;
    sfx.hurt();
    sfx.grindStop();
    onLoseLife();
  }

  function update(inp, addScore, addToken) {
    tick++;
    if (shakeT > 0) shakeT--;
    if (invuln > 0) invuln--;

    if (clearT > 0) {
      clearT++;
      dist += 2.2;
      if (clearT > 85) { sfx.grindStop(); onClear(); }
      return;
    }

    const targetSpd = inp.held('right') ? 5.2 : inp.held('left') ? 3.2 : 4.2;
    speed += (targetSpd - speed) * 0.08;
    if (P.grinding) speed = Math.min(5.6, speed + 0.05);
    dist += speed;

    P.ducking = P.onGround && !P.grinding && inp.held('down');

    if ((inp.hit('ollie') || inp.hit('up')) && (P.onGround || P.grinding)) {
      P.vy = -7.6;
      P.onGround = false;
      P.grinding = false;
      P.ducking = false;
      sfx.grindStop();
      sfx.ollie();
      burst(PLAYER_X, slopeYAt(PLAYER_X) + P.yOff, PAL.lime, 6);
    }

    const prevYOff = P.yOff;
    P.vy = Math.min(9, P.vy + 0.42);
    P.yOff += P.vy;
    P.grinding = false;
    P.onGround = false;

    for (const r of rails) {
      if (dist >= r.d && dist <= r.d + r.len) {
        if (P.vy >= 0 && prevYOff <= r.yOff + 8 && P.yOff >= r.yOff - 2) {
          P.yOff = r.yOff;
          P.vy = 0;
          P.grinding = true;
          P.onGround = true;
          if (tick % 4 === 0) {
            addScore(10 * combo);
            burst(PLAYER_X - 4, slopeYAt(PLAYER_X) + P.yOff, PAL.cyan, 2);
          }
          break;
        }
      }
    }

    if (!P.grinding && P.yOff >= 0) {
      P.yOff = 0;
      P.vy = 0;
      P.onGround = true;
    }

    if (P.grinding) sfx.grindStart();
    else sfx.grindStop();

    P.state = P.grinding ? 'grind' : (!P.onGround ? (P.vy < 0 ? 'ollie' : 'fall') : (P.ducking ? 'crouch' : 'skate'));

    for (const tk of tokens) {
      if (tk.taken) continue;
      if (Math.abs(tk.d - dist) < 18 && Math.abs(tk.yOff - (P.yOff - 14)) < 22) {
        tk.taken = true;
        addToken();
        addScore(35 * combo);
        sfx.token();
        burst(PLAYER_X, slopeYAt(PLAYER_X) + P.yOff - 14, PAL.yellow, 5);
      }
    }

    for (const lg of logs) {
      const rel = lg.d - dist;
      if (rel > -26 && rel < 26 && !lg.hit) {
        if (P.yOff > -22) {
          lg.hit = true;
          hurt();
          burst(PLAYER_X + rel, slopeYAt(PLAYER_X + rel) - 14, PAL.orange, 12);
        } else if (rel < 0 && !lg.cleared) {
          lg.cleared = true;
          combo = Math.min(8, combo + 1);
          addScore(150 * combo);
          popup(PLAYER_X, slopeYAt(PLAYER_X) + P.yOff - 32, 'LOG OLLIE! +' + (150 * combo), PAL.lime);
          sfx.trick();
        }
      }
    }

    for (const br of branches) {
      const rel = br.d - dist;
      if (rel > -20 && rel < 20 && !br.hit) {
        if (!P.ducking && P.yOff > -36) {
          br.hit = true;
          hurt();
        } else if (P.ducking && !br.cleared) {
          br.cleared = true;
          combo = Math.min(8, combo + 1);
          addScore(120 * combo);
          popup(PLAYER_X, slopeYAt(PLAYER_X) - 36, 'CLEAN DUCK! +' + (120 * combo), PAL.cyan);
          sfx.trick();
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.12; pt.life--;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 0.7; popups[i].life--;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    if (dist >= COURSE_LEN) {
      clearT = 1;
      addScore(600);
      sfx.win();
      popup(W / 2, 110, 'LOG RUN CLEARED! +600', PAL.lime);
    }
  }

  function draw(ctx, art, i1, i2, i3) {
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);

    if (i3 && i3.campBg) {
      for (const l of i3.campBg) {
        if (!l || !l.img) continue;
        const ox = -((dist * l.factor) % W + W) % W;
        ctx.drawImage(l.img, Math.round(ox), 0);
        ctx.drawImage(l.img, Math.round(ox + W), 0);
      }
    } else {
      ctx.fillStyle = PAL.void;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.moveTo(0, slopeYAt(0));
    ctx.lineTo(W, slopeYAt(W));
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    if (i3) {
      const scrollOff = Math.floor(dist) % 32;
      for (let sx = -scrollOff; sx < W + 32; sx += 32) {
        const sy = slopeYAt(sx);
        ctx.fillStyle = '#573620';
        ctx.fillRect(sx, sy + 6, 26, 10);
        ctx.fillRect(sx + 10, sy + 22, 20, 10);
        i3.drawCampTile(ctx, 3, 2, sx + 8, sy + 4);
      }
    }

    ctx.strokeStyle = PAL.lime;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, slopeYAt(0));
    ctx.lineTo(W, slopeYAt(W));
    ctx.stroke();

    for (const r of rails) {
      const sx0 = PLAYER_X + (r.d - dist);
      const sx1 = sx0 + r.len;
      if (sx1 < -20 || sx0 > W + 20) continue;
      const sy0 = slopeYAt(sx0) + r.yOff;
      const sy1 = slopeYAt(sx1) + r.yOff;
      ctx.strokeStyle = '#4a2b18';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(sx0, sy0 + 3); ctx.lineTo(sx1, sy1 + 3); ctx.stroke();
      ctx.strokeStyle = PAL.cyan;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1); ctx.stroke();
    }

    for (const tk of tokens) {
      if (tk.taken) continue;
      const sx = PLAYER_X + (tk.d - dist);
      if (sx < -16 || sx > W + 16) continue;
      const sy = slopeYAt(sx) + tk.yOff;
      ctx.fillStyle = PAL.yellow;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.white;
      ctx.fillRect(sx - 1, sy - 2, 2, 2);
    }

    for (const br of branches) {
      const sx = PLAYER_X + (br.d - dist);
      if (sx < -40 || sx > W + 40) continue;
      const sy = slopeYAt(sx);
      ctx.fillStyle = '#3b2416';
      ctx.fillRect(sx - 18, sy - 38, 36, 12);
      ctx.fillStyle = '#1b5e20';
      ctx.fillRect(sx - 22, sy - 42, 44, 10);
      drawTextShadow(ctx, 'DUCK', sx, sy - 54, PAL.yellow, '#07060d', 1, 'center');
    }

    for (const lg of logs) {
      const sx = PLAYER_X + (lg.d - dist);
      if (sx < -32 || sx > W + 32) continue;
      const sy = slopeYAt(sx) - 14;
      if (i3) {
        i3.drawRollingLog(ctx, tick * 0.25 + lg.spinOffset, sx, sy, 1);
      } else {
        ctx.fillStyle = '#8b5a2b';
        ctx.beginPath(); ctx.arc(sx, sy, 14, 0, Math.PI * 2); ctx.fill();
      }
    }

    const py = slopeYAt(PLAYER_X) + P.yOff;
    const blink = invuln > 0 && Math.floor(tick / 4) % 2 === 0;
    if (!blink) {
      const sh = art.sheets[charId] || art.sheets.alien;
      const duckOff = P.ducking ? 6 : 0;
      drawFrame(ctx, sh, P.state, PLAYER_X - 24, py - 44 + duckOff, false, tick / 6);
    }

    for (const pt of particles) {
      ctx.fillStyle = pt.c;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 3, 3);
    }
    for (const { pop: p, y: py_ } of layoutPopups(popups)) {
      drawTextShadow(ctx, p.text, Math.round(p.x), Math.round(py_), p.color, '#07060d', 1, 'center');
    }

    const pct = Math.max(0, Math.min(1, dist / COURSE_LEN));
    if (globalThis.__SK8_ROUND) {
      ctx.fillStyle = 'rgba(7,6,13,0.85)';
      ctx.fillRect(126, 238, 228, 22);
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 1;
      ctx.strokeRect(126, 238, 228, 22);
      drawTextShadow(ctx, 'LOG RUN ' + Math.round(pct * 100) + '% - UP:OLLIE DN:DUCK', W / 2, 244, PAL.yellow, '#07060d', 1, 'center');
    } else {
      ctx.fillStyle = 'rgba(7,6,13,0.85)';
      ctx.fillRect(12, H - 26, W - 24, 18);
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 1;
      ctx.strokeRect(12, H - 26, W - 24, 18);
      ctx.fillStyle = '#241a3c';
      ctx.fillRect(154, H - 21, 180, 8);
      ctx.fillStyle = PAL.lime;
      ctx.fillRect(154, H - 21, Math.round(180 * pct), 8);
      drawTextShadow(ctx, 'THE LOG RUN', 20, H - 21, PAL.orange, 1);
      drawTextShadow(ctx, 'UP:OLLIE  DN:DUCK', 344, H - 21, PAL.cyan, 1);
    }

    ctx.restore();
  }

  return {
    update,
    draw,
    getCombo: () => combo,
    getProgress: () => Math.min(1, dist / COURSE_LEN),
  };
}
