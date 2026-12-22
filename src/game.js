// SK8 SPL@ - Issue 001 Campaign Engine (Modular for Issues 001–004)
// Fixed 60 Hz logic, 480x320 landscape + 466x466 round AMOLED safe-zone presentation.
import { loadSprites, drawFrame, PAL } from './sprites.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawText, drawTextShadow, textWidth } from './font.js';
import { CAMPAIGN_ISSUES, ROSTER } from './issues/registry.js';
import { loadIssue1Assets } from './issues/issue1_assets.js';
import { buildStage1_1, buildStage1_3 } from './issues/issue1_data.js';
import { createPlatformer } from './modes/platformer.js';
import { createHalfpipe } from './modes/halfpipe.js';
import { createCoaster } from './modes/coaster.js';
import { createCutscene } from './cutscenes.js';

const W = 480, H = 320, ROUND = 466;
const screen = document.getElementById('game');
const sctx = screen.getContext('2d');
const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
sctx.imageSmoothingEnabled = false;

let roundMode = false;
globalThis.__SK8_ROUND = false;

/* ----------------------------------------------------------------- INPUT */
const keys = {};
const pressed = {};
const touch = {};
const touchPressed = {};
const clickQueue = [];

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'ollie', KeyW: 'ollie', Space: 'ollie', KeyZ: 'ollie',
  KeyX: 'splat', ShiftLeft: 'splat', ShiftRight: 'splat', KeyK: 'splat',
  Enter: 'start',
  KeyP: 'pause', Escape: 'pause',
  Tab: 'select', Backspace: 'select',
  KeyR: 'restart', KeyM: 'mute',
  KeyL: 'issues', KeyG: 'gallery',
};

window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.code === 'KeyV') { e.preventDefault(); if (!e.repeat) toggleScreenMode(); return; }
  if (/^Digit[1-4]$/.test(e.code)) { if (!e.repeat) pressed['digit' + e.code.slice(5)] = true; }
  const a = KEYMAP[e.code];
  if (!a) return;
  e.preventDefault();
  if (e.repeat) return;
  keys[a] = true; pressed[a] = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') { keys.up = true; pressed.up = true; }
});

window.addEventListener('keyup', (e) => {
  const a = KEYMAP[e.code];
  if (!a) return;
  keys[a] = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
});

window.addEventListener('pointerdown', unlockAudio);

// Canvas click mapping into 480x320 coordinates
screen.addEventListener('pointerdown', (e) => {
  const r = screen.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width;
  const ny = (e.clientY - r.top) / r.height;
  if (roundMode) {
    // Round present(): canvas is scaled by ROUND/H and centred (ox negative), so invert that.
    const sc = ROUND / H, dw = Math.round(W * sc), ox = Math.round((ROUND - dw) / 2);
    clickQueue.push({ x: (nx * ROUND - ox) / sc, y: (ny * ROUND) / sc });
  } else {
    clickQueue.push({ x: nx * W, y: ny * H });
  }
});

// Handheld bezel buttons
for (const el of document.querySelectorAll('[data-btn]')) {
  const b = el.dataset.btn;
  const down = (e) => {
    e.preventDefault(); unlockAudio();
    el.classList.add('pressed');
    if (b === 'mute') { toggleMute(); return; }
    if (b === 'bezel') { bezelManual = true; document.body.classList.toggle('bezel-on'); fitViewport(); return; }
    if (b === 'screen') { toggleScreenMode(); return; }
    if (!touch[b]) touchPressed[b] = true;
    touch[b] = true;
    if (b === 'up') { touch.ollie = true; touchPressed.ollie = true; }
  };
  const up = () => {
    el.classList.remove('pressed');
    touch[b] = false;
    if (b === 'up') touch.ollie = false;
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}

const bezelBtn = document.getElementById('bezelToggle');
if (bezelBtn) bezelBtn.addEventListener('click', () => { bezelManual = true; document.body.classList.toggle('bezel-on'); fitViewport(); });

// Gamepad polling
const prevGp = {};
function pollGamepad() {
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = gps && gps[0];
  if (!gp) return;
  const map = {
    left: gp.axes[0] < -0.4 || gp.buttons[14]?.pressed,
    right: gp.axes[0] > 0.4 || gp.buttons[15]?.pressed,
    down: gp.axes[1] > 0.4 || gp.buttons[13]?.pressed,
    ollie: gp.buttons[0]?.pressed || gp.buttons[12]?.pressed,
    splat: gp.buttons[1]?.pressed || gp.buttons[2]?.pressed,
    start: gp.buttons[9]?.pressed,
  };
  for (const [k, v] of Object.entries(map)) {
    if (v && !prevGp[k]) pressed[k] = true;
    keys[k] = !!v || keys[k];
    if (!v && prevGp[k]) keys[k] = false;
    prevGp[k] = !!v;
  }
}

const inp = {
  held: (a) => !!(keys[a] || touch[a]),
  hit: (a) => !!(pressed[a] || touchPressed[a]),
};

function clearPressed() {
  for (const k in pressed) pressed[k] = false;
  for (const k in touchPressed) touchPressed[k] = false;
  clickQueue.length = 0;
}

/* ----------------------------------------------------------- SCREEN FIT */
function toggleScreenMode() {
  roundMode = !roundMode;
  globalThis.__SK8_ROUND = roundMode;
  document.body.classList.toggle('round-mode', roundMode);
  screen.width = roundMode ? ROUND : W;
  screen.height = roundMode ? ROUND : H;
  sctx.imageSmoothingEnabled = false;
  const label = roundMode ? 'SCREEN: ROUND 466' : 'SCREEN: 480x320';
  const s1 = document.getElementById('screenToggle');
  const s2 = document.getElementById('screenToggleMini');
  if (s1) s1.textContent = label;
  if (s2) s2.textContent = label;
  fitViewport();
}

// Small handheld viewports (e.g. 480x320): start with the bezel OFF so the game renders near 1:1.
// Once the player toggles the bezel manually, their choice is respected.
let bezelManual = false;
function autoBezelForViewport() {
  if (bezelManual) return;
  const small = window.innerWidth <= 640 || window.innerHeight <= 380;
  document.body.classList.toggle('bezel-on', !small);
}

function fitViewport() {
  autoBezelForViewport();
  const stage = document.getElementById('stage');
  if (!stage) return;
  const bezelOn = document.body.classList.contains('bezel-on');
  const bw = bezelOn ? (roundMode ? 780 : 750) : (roundMode ? ROUND : W);
  const bh = bezelOn ? (roundMode ? 620 : 410) : (roundMode ? ROUND : H);
  const scale = Math.min((window.innerWidth - 16) / bw, (window.innerHeight - 16) / bh);
  stage.style.transform = `scale(${Math.max(0.4, scale).toFixed(3)})`;
}
window.addEventListener('resize', fitViewport);

/* ------------------------------------------------------------ GAME STATE */
let PHY, ART, I1;
const state = {
  scene: 'title', // title | issues | gallery | cutscene | play | pause | gameover | complete
  charIdx: 0,     // 0 = Chipee (default), 1 = Dead Shift, 2 = Squatch
  stageIdx: 0,    // 0='1-1', 1='1-2', 2='1-3', 3='1-4'
  galleryIdx: 0,
  galleryReturn: 'issues', // screen to return to when leaving the Art Pack Gallery
  score: 0,
  tokens: 0,
  lives: 3,
  fragments: 0,
  tick: 0,
};

let activeMode = null;
let activeCutscene = null;

function currentChar() { return ROSTER[state.charIdx] || ROSTER[0]; }

function addScore(pts) { state.score += Math.round(pts); }
function addToken() { state.tokens++; }
function loseLife() {
  state.lives--;
  if (state.lives <= 0) {
    sfx.grindStop();
    sfx.over();
    state.scene = 'gameover';
  }
}

function startStage(idx, withIntro = false) {
  sfx.grindStop();
  state.stageIdx = idx;
  if (state.lives <= 0) state.lives = 3;

  if (withIntro && idx === 0) {
    state.scene = 'cutscene';
    activeCutscene = createCutscene('intro', () => startStage(0, false));
    return;
  }

  const chId = currentChar().id;
  if (idx === 0) {
    activeMode = createPlatformer(buildStage1_1(), chId, PHY, () => startStage(1), loseLife);
  } else if (idx === 1) {
    activeMode = createHalfpipe(chId, () => {
      state.scene = 'cutscene';
      activeCutscene = createCutscene('shatter', () => startStage(2));
    });
  } else if (idx === 2) {
    activeMode = createPlatformer(buildStage1_3(), chId, PHY, () => startStage(3), loseLife);
  } else if (idx === 3) {
    activeMode = createCoaster(chId, () => {
      state.scene = 'cutscene';
      activeCutscene = createCutscene('vow', () => {
        state.scene = 'complete';
      });
    }, loseLife);
  }
  state.scene = 'play';
}

function startCampaign() {
  state.score = 0; state.tokens = 0; state.lives = 3; state.fragments = 0;
  startStage(0, true);
}

/* --------------------------------------------------------------- UPDATE */
function update() {
  state.tick++;
  pollGamepad();

  if (inp.hit('mute')) toggleMute();

  if (state.scene === 'title') {
    if (inp.hit('left')) { state.charIdx = (state.charIdx + ROSTER.length - 1) % ROSTER.length; sfx.ui(); }
    if (inp.hit('right')) { state.charIdx = (state.charIdx + 1) % ROSTER.length; sfx.ui(); }
    if (inp.hit('issues')) { state.scene = 'issues'; sfx.ui(); }
    if (inp.hit('gallery')) { state.galleryReturn = 'title'; state.scene = 'gallery'; sfx.ui(); }
    if (inp.hit('start') || inp.hit('ollie')) { sfx.ui(); startCampaign(); }
    for (const c of clickQueue) {
      if (c.y >= 170 && c.y <= 232) {
        if (c.x < 185) state.charIdx = 0;
        else if (c.x < 295) state.charIdx = 1;
        else state.charIdx = 2;
        sfx.ui();
      } else if (roundMode) {
        if (c.x >= 150 && c.x <= 330) {
          if (c.y >= 236 && c.y < 254) { sfx.ui(); startCampaign(); }
          else if (c.y >= 254 && c.y < 272) { sfx.ui(); state.scene = 'issues'; }
          else if (c.y >= 272 && c.y <= 290) { sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery'; }
        }
      } else if (c.y >= 246 && c.y <= 284) {
        if (c.x < 210) { sfx.ui(); startCampaign(); }
        else if (c.x < 350) { sfx.ui(); state.scene = 'issues'; }
        else { sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery'; }
      }
    }
  } else if (state.scene === 'issues') {
    if (inp.hit('pause') || inp.hit('select')) { state.scene = 'title'; sfx.ui(); }
    if (inp.hit('gallery')) { state.galleryReturn = 'issues'; state.scene = 'gallery'; sfx.ui(); }
    if (inp.hit('left')) { state.stageIdx = (state.stageIdx + 3) % 4; sfx.ui(); }
    if (inp.hit('right')) { state.stageIdx = (state.stageIdx + 1) % 4; sfx.ui(); }
    if (inp.hit('digit1')) { state.lives = 3; startStage(0, false); }
    if (inp.hit('digit2')) { state.lives = 3; startStage(1, false); }
    if (inp.hit('digit3')) { state.lives = 3; startStage(2, false); }
    if (inp.hit('digit4')) { state.lives = 3; startStage(3, false); }
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false); }
    for (const c of clickQueue) {
      if (roundMode) {
        const G = ROUND_ISSUE_CARDS;
        for (let i = 0; i < 4; i++) {
          const sx = G.x0 + (i % 2) * (G.w + G.gap), sy = G.y0 + Math.floor(i / 2) * (G.h + G.rowGap);
          if (c.x >= sx && c.x <= sx + G.w && c.y >= sy && c.y <= sy + G.h) { sfx.ui(); state.lives = 3; startStage(i, false); }
        }
      // Stage jump cards at y=74..132
      } else if (c.y >= 72 && c.y <= 136) {
        const idx = Math.floor((c.x - 16) / 112);
        if (idx >= 0 && idx < 4) { sfx.ui(); state.lives = 3; startStage(idx, false); }
      } else if (c.y >= 286) {
        if (c.x < 240) { sfx.ui(); state.scene = 'title'; }
        else { sfx.ui(); state.galleryReturn = 'issues'; state.scene = 'gallery'; }
      }
    }
  } else if (state.scene === 'gallery') {
    const count = 6;
    if (inp.hit('left')) { state.galleryIdx = (state.galleryIdx + count - 1) % count; sfx.ui(); }
    if (inp.hit('right') || inp.hit('ollie')) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
    if (inp.hit('pause') || inp.hit('select') || inp.hit('start')) { state.scene = state.galleryReturn === 'title' ? 'title' : 'issues'; sfx.ui(); }
    if (clickQueue.length) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
  } else if (state.scene === 'cutscene') {
    if (activeCutscene) activeCutscene.update(inp);
    if (clickQueue.length && activeCutscene) { pressed.start = true; activeCutscene.update(inp); }
  } else if (state.scene === 'play') {
    if (inp.hit('pause')) { sfx.grindStop(); state.scene = 'pause'; sfx.ui(); return; }
    if (inp.hit('restart')) { startStage(state.stageIdx, false); return; }
    if (inp.hit('issues')) { sfx.grindStop(); state.scene = 'issues'; sfx.ui(); return; }
    if (activeMode) activeMode.update(inp, addScore, addToken);
  } else if (state.scene === 'pause') {
    if (inp.hit('pause') || inp.hit('start') || inp.hit('ollie')) { state.scene = 'play'; sfx.ui(); }
    if (inp.hit('restart')) { startStage(state.stageIdx, false); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
  } else if (state.scene === 'gameover') {
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
  } else if (state.scene === 'complete') {
    if (inp.hit('start') || inp.hit('ollie') || inp.hit('issues')) { state.scene = 'issues'; sfx.ui(); }
  }
}

/* --------------------------------------------------------------- RENDER */
function drawTitle() {
  // Animated Festival parallax background
  const bg = ART.bgSets.alien || [];
  for (const l of bg) {
    if (!l || !l.img) continue;
    const ox = -((state.tick * 0.45 * l.factor) % W + W) % W;
    ctx.drawImage(l.img, Math.round(ox), 0);
    ctx.drawImage(l.img, Math.round(ox + W), 0);
  }
  ctx.fillStyle = 'rgba(7,6,13,0.58)';
  ctx.fillRect(0, 0, W, H);

  // Official SK8 SPL@ Logo
  if (ART.logo) {
    ctx.drawImage(ART.logo, Math.round((W - ART.logo.width) / 2), 14);
  } else {
    drawTextShadow(ctx, 'SK8 SPL@', 190, 26, PAL.lime, 2);
  }

  // Issue 001 Subtitle + Fragment Ledger Pill
  drawTextShadow(ctx, 'ISSUE 001 - THE SHATTERING OF THE PRISM CORE', roundMode ? Math.round(W / 2) : 78, 86, PAL.cyan, '#07060d', 1, roundMode ? 'center' : 'left');
  ctx.fillStyle = 'rgba(7,6,13,0.88)';
  ctx.fillRect(140, 102, 200, 18);
  ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
  ctx.strokeRect(140, 102, 200, 18);
  drawTextShadow(ctx, 'PRISM FRAGMENT LEDGER: 0 / 8', 152, 107, PAL.yellow, 1);

  // Prism Core + orbiting fragments
  I1.drawPrismCore(ctx, state.tick * 0.14, 52, 134, 1);
  I1.drawDrVoid(ctx, 'cape_idle', state.tick * 0.1, W - 50, 140, true, 1);

  // Skater Roster Selector (Chipee default, Dead Shift, Squatch)
  drawTextShadow(ctx, 'SELECT SKATER (LEFT / RIGHT)', 152, 136, PAL.white, 1);
  ROSTER.forEach((ch, idx) => {
    // Round mode: narrower cards pulled inward so the outer cards stay inside the circle
    const cw = roundMode ? 88 : 106;
    const bx = roundMode ? 104 + idx * 94 : 66 + idx * 124, by = 152;
    const chh = roundMode ? 66 : 74;
    const sel = idx === state.charIdx;
    ctx.fillStyle = sel ? 'rgba(34,20,66,0.95)' : 'rgba(12,8,24,0.82)';
    ctx.fillRect(bx, by, cw, chh);
    ctx.strokeStyle = sel ? ch.accent : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(bx, by, cw, chh);
    const sh = ART.sheets[ch.id];
    drawFrame(ctx, sh, sel ? 'skate' : 'idle', bx + Math.round(cw / 2) - 24, by + 4, false, state.tick / 8);
    drawTextShadow(ctx, ch.name, bx + Math.round((cw - textWidth(ch.name)) / 2), by + (roundMode ? 54 : 56), sel ? ch.accent : PAL.white, 1);
  });
  const activeCh = currentChar();
  // Round mode: role line sits between the cards and the stacked buttons (no overlap)
  drawTextShadow(ctx, activeCh.role, Math.round((W - textWidth(activeCh.role)) / 2), roundMode ? 223 : 234, activeCh.accent, 1);

  // Action Buttons
  const drawBtn = (x, y, w, label, color) => {
    ctx.fillStyle = 'rgba(7,6,13,0.92)';
    ctx.fillRect(x, y, w, 26);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 26);
    drawTextShadow(ctx, label, x + Math.round((w - textWidth(label)) / 2), y + 9, color, 1);
  };
  if (roundMode) {
    // Stacked, narrow buttons kept inside the circle (safe x ~100..380 at these rows)
    const rb = (y, label, color) => {
      ctx.fillStyle = 'rgba(7,6,13,0.92)';
      ctx.fillRect(150, y, 180, 16);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.strokeRect(150, y, 180, 16);
      drawTextShadow(ctx, label, Math.round(W / 2), y + 5, color, '#07060d', 1, 'center');
    };
    // Buttons start at 236 so the tagline (y 223..230) has clear air above the first border
    rb(236, 'ENTER: PLAY ISSUE 1', PAL.lime);
    rb(254, 'L: STAGE SELECT', PAL.cyan);
    rb(272, 'G: ART PACK', PAL.magenta);
    drawTextShadow(ctx, `V: ROUND - M: ${isMuted() ? 'MUTED' : 'AUDIO ON'}`, Math.round(W / 2), 293, '#8f7fd0', '#07060d', 1, 'center');
    return;
  }
  drawBtn(26, 254, 172, 'ENTER: PLAY ISSUE 1', PAL.lime);
  drawBtn(208, 254, 134, 'L: STAGE SELECT', PAL.cyan);
  drawBtn(352, 254, 102, 'G: ART PACK', PAL.magenta);

  drawTextShadow(ctx, `16/16 ISSUE 1 ASSETS LOADED - V: ROUND MODE - M: ${isMuted() ? 'MUTED' : 'AUDIO ON'}`, 36, 294, '#8f7fd0', 1);
}

// Round AMOLED Issue Select: compact, centred layout inside the circular safe zone.
const ROUND_ISSUE_CARDS = { x0: 112, w: 124, gap: 8, y0: 70, h: 48, rowGap: 4 };
function drawRoundIssues() {
  const cx = Math.round(W / 2);
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'ISSUE SELECT', cx, 38, PAL.lime, '#07060d', 1, 'center');
  drawTextShadow(ctx, `FRAGMENTS: ${state.fragments}/8`, cx, 52, PAL.yellow, '#07060d', 1, 'center');

  const G = ROUND_ISSUE_CARDS;
  const stages = CAMPAIGN_ISSUES[0].stages;
  stages.forEach((st, i) => {
    const sx = G.x0 + (i % 2) * (G.w + G.gap);
    const sy = G.y0 + Math.floor(i / 2) * (G.h + G.rowGap);
    const sel = i === state.stageIdx;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0d091c';
    ctx.fillRect(sx, sy, G.w, G.h);
    ctx.strokeStyle = sel ? PAL.yellow : (st.drained ? PAL.magenta : PAL.cyan);
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(sx, sy, G.w, G.h);
    const mx = sx + Math.round(G.w / 2);
    const shortMode = st.mode.replace('MODE_', '').replace(/_/g, ' ');
    const shortLabel = ['FESTIVAL', 'TRICK JAM', 'VOID PLAZA', 'RAIL ESCAPE'][i];
    drawTextShadow(ctx, `${st.id}  KEY ${i + 1}`, mx, sy + 5, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    drawTextShadow(ctx, shortMode, mx, sy + 19, st.drained ? PAL.magenta : PAL.cyan, '#07060d', 1, 'center');
    drawTextShadow(ctx, shortLabel, mx, sy + 33, PAL.white, '#07060d', 1, 'center');
  });

  // Issues 002-004: narrow centred rows
  const rw = 230, rx = cx - Math.round(rw / 2);
  CAMPAIGN_ISSUES.slice(1).forEach((iss, i) => {
    const iy = 178 + i * 22;
    ctx.fillStyle = '#0e0a1a';
    ctx.fillRect(rx, iy, rw, 19);
    ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
    ctx.strokeRect(rx, iy, rw, 19);
    const short = iss.title.split(' - ').pop();
    drawTextShadow(ctx, `${iss.code.replace('ISSUE ', '')} ${short}`, rx + 6, iy + 6, iss.accent, 1);
    drawTextShadow(ctx, 'COMING NEXT', rx + rw - 6 - textWidth('COMING NEXT'), iy + 6, '#7a6aa0', 1);
  });

  drawTextShadow(ctx, 'ENTER: JUMP - G: GALLERY - ESC: TITLE', cx, 252, PAL.cyan, '#07060d', 1, 'center');
}

function drawIssues() {
  if (roundMode) { drawRoundIssues(); return; }
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'SK8 SPL@ - CAMPAIGN ISSUE SELECT', 120, 12, PAL.lime, 1);
  drawTextShadow(ctx, 'FRAGMENT LEDGER: 0 / 8', 176, 26, PAL.yellow, 1);

  // Issue 001 Card (Unlocked + Playable with 4 direct stage jumps!)
  ctx.fillStyle = '#140e2a';
  ctx.fillRect(14, 42, W - 28, 108);
  ctx.strokeStyle = PAL.lime; ctx.lineWidth = 2;
  ctx.strokeRect(14, 42, W - 28, 108);
  drawTextShadow(ctx, 'ISSUE 001: SHATTERING OF PRISM CORE', 24, 50, PAL.lime, 1);
  drawTextShadow(ctx, 'PLAYABLE (0/8)', 352, 50, PAL.yellow, 1);

  const stages = CAMPAIGN_ISSUES[0].stages;
  stages.forEach((st, i) => {
    const sx = 22 + i * 110, sy = 68;
    const sel = i === state.stageIdx;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0d091c';
    ctx.fillRect(sx, sy, 104, 68);
    ctx.strokeStyle = sel ? PAL.yellow : (st.drained ? PAL.magenta : PAL.cyan);
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(sx, sy, 104, 68);
    drawTextShadow(ctx, st.id, sx + 8, sy + 8, sel ? PAL.yellow : PAL.white, 1);
    const shortMode = st.mode.replace('MODE_', '').replace(/_/g, ' ');
    drawTextShadow(ctx, shortMode, sx + 8, sy + 22, st.drained ? PAL.magenta : PAL.cyan, 1);
    const shortLabel = ['FESTIVAL', 'TRICK JAM', 'VOID PLAZA', 'RAIL ESCAPE'][i];
    drawTextShadow(ctx, shortLabel, sx + 8, sy + 38, PAL.white, 1);
    drawTextShadow(ctx, `KEY ${i + 1}`, sx + 8, sy + 54, PAL.lime, 1);
  });

  // Issues 002, 003, 004 - Coming Next Roadmap Cards
  CAMPAIGN_ISSUES.slice(1).forEach((iss, i) => {
    const iy = 160 + i * 40;
    ctx.fillStyle = '#0e0a1a';
    ctx.fillRect(14, iy, W - 28, 34);
    ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
    ctx.strokeRect(14, iy, W - 28, 34);
    drawTextShadow(ctx, `${iss.code}: ${iss.title}`, 24, iy + 7, iss.accent, 1);
    drawTextShadow(ctx, `${iss.world} - ${iss.fragmentLabel}`, 24, iy + 20, '#8f7fd0', 1);
    drawTextShadow(ctx, 'COMING NEXT', W - 102, iy + 13, '#7a6aa0', 1);
  });

  drawTextShadow(ctx, 'ENTER/CLICK: JUMP TO STAGE - G: COMIC GALLERY - ESC: TITLE', 32, 294, PAL.cyan, 1);
}

function drawGallery() {
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  const items = [
    { file: 'scene_01_prologue_festival.png', label: 'SCENE 01 - MIDNIGHT SPLAT FESTIVAL PROLOGUE' },
    { file: 'scene_02_dr_void_shatter.png', label: 'SCENE 02 - DR. VOID SHATTERS THE PRISM CORE' },
    { file: 'scene_03_aftermath_gameplay.png', label: 'SCENE 03 - VOID-DRAINED FESTIVAL AFTERMATH' },
    { file: 'scene_04_rooftop_vow.png', label: 'SCENE 04 - CHIPEE OVERLOOK ROOFTOP VOW' },
    { file: 'issue1_level1_story_scenes_2x.png', label: 'GAD STORY SCENES SHEET (ALL 4 COMIC BEATS)' },
    { file: 'issue1_level1_sheets_2x.png', label: 'GAD SPRITE + TILESET AUDIT SHEET (16/16 PASS)' },
  ];
  const cur = items[state.galleryIdx % items.length];
  const img = I1.images[cur.file];
  if (img) {
    const scale = Math.min((W - 24) / img.width, (H - 58) / img.height);
    const dw = Math.round(img.width * scale), dh = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round((W - dw) / 2), Math.round(28 + (H - 58 - dh) / 2), dw, dh);
  }
  drawTextShadow(ctx, `(${state.galleryIdx + 1}/6) ${cur.label}`, 14, 10, PAL.lime, 1);
  drawTextShadow(ctx, 'LEFT/RIGHT/CLICK: NEXT - ENTER/ESC: BACK', 100, H - 18, PAL.yellow, 1);
}

// Round AMOLED: the 480x320 frame is scaled to fill the 466 circle's height, so the outer
// ~80px on each side (and the extreme top/bottom rows) fall outside the visible circle.
// Draw a compact, centred HUD inside the circular safe zone instead.
function drawRoundHUD() {
  const st = CAMPAIGN_ISSUES[0].stages[state.stageIdx];
  const ch = currentChar();
  const modeLabel = st.mode.replace('MODE_', '').replace(/_/g, ' ');
  ctx.fillStyle = 'rgba(7,6,13,0.84)';
  ctx.fillRect(132, 34, 216, 45);
  ctx.strokeStyle = st.drained ? PAL.magenta : PAL.lime; ctx.lineWidth = 1;
  ctx.fillRect(132, 78, 216, 1);

  I1.drawPortrait(ctx, ch.portraitIdx, 138, 39, 1);
  drawTextShadow(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, 168, 40, PAL.white, 1);
  drawTextShadow(ctx, `LIVES ${state.lives}`, 168, 52, PAL.lime, 1);
  drawTextShadow(ctx, `STAGE ${st.id}`, 262, 40, st.drained ? PAL.magenta : PAL.cyan, 1);
  drawTextShadow(ctx, modeLabel, 262, 52, PAL.yellow, 1);

  // FRAG sits on its own row below the mode label (mode label y 52..59, FRAG y 68..75)
  const fragTxt = `FRAG ${state.fragments}/8`;
  const fw = textWidth(fragTxt) + 10;
  I1.drawFragment(ctx, 2, Math.round(W / 2 - fw / 2), 68, 1);
  drawTextShadow(ctx, fragTxt, Math.round(W / 2 - fw / 2) + 10, 68, PAL.magenta, 1);

  const combo = activeMode && activeMode.getCombo ? activeMode.getCombo() : 1;
  if (combo > 1) drawTextShadow(ctx, `x${combo}`, 318, 68, PAL.yellow, 1);
}

function drawHUD() {
  if (roundMode) { drawRoundHUD(); return; }
  const st = CAMPAIGN_ISSUES[0].stages[state.stageIdx];
  const ch = currentChar();
  ctx.fillStyle = 'rgba(7,6,13,0.82)';
  ctx.fillRect(0, 0, W, 28);
  ctx.fillStyle = st.drained ? PAL.magenta : PAL.lime;
  ctx.fillRect(0, 27, W, 1);

  I1.drawPortrait(ctx, ch.portraitIdx, 6, 2, 1);
  drawTextShadow(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, 36, 6, PAL.white, 1);
  drawTextShadow(ctx, `LIVES ${state.lives}`, 36, 17, PAL.lime, 1);

  drawTextShadow(ctx, `STAGE ${st.id}`, 178, 6, st.drained ? PAL.magenta : PAL.cyan, 1);
  drawTextShadow(ctx, st.mode.replace('MODE_', '').replace(/_/g, ' '), 178, 17, PAL.yellow, 1);

  const combo = activeMode && activeMode.getCombo ? activeMode.getCombo() : 1;
  if (combo > 1) {
    drawTextShadow(ctx, `COMBO x${combo}`, 288, 10, PAL.yellow, 1);
  }

  // Fragment Ledger (0 / 8 in Level 1)
  I1.drawFragment(ctx, 2, 382, 14, 1);
  drawTextShadow(ctx, `FRAG ${state.fragments}/8`, 392, 10, PAL.magenta, 1);
}

function drawOverlay(title, line1, line2, color = PAL.yellow) {
  ctx.fillStyle = 'rgba(7,6,13,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#140e2a';
  ctx.fillRect(74, 96, W - 148, 118);
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.strokeRect(74, 96, W - 148, 118);
  drawTextShadow(ctx, title, Math.round(W / 2), 114, color, '#07060d', 2, 'center');
  drawTextShadow(ctx, line1, Math.round((W - textWidth(line1)) / 2), 152, PAL.white, 1);
  drawTextShadow(ctx, line2, Math.round((W - textWidth(line2)) / 2), 174, PAL.cyan, 1);
}

function present() {
  if (!roundMode) {
    sctx.drawImage(canvas, 0, 0);
  } else {
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, ROUND, ROUND);
    sctx.save();
    sctx.beginPath();
    sctx.arc(ROUND / 2, ROUND / 2, ROUND / 2, 0, Math.PI * 2);
    sctx.clip();
    // Scale 480x320 cleanly into the 466x466 round AMOLED safe zone
    const scale = ROUND / H;
    const dw = Math.round(W * scale);
    const ox = Math.round((ROUND - dw) / 2);
    sctx.drawImage(canvas, ox, 0, dw, ROUND);
    sctx.restore();
  }
}

function render() {
  if (state.scene === 'title') drawTitle();
  else if (state.scene === 'issues') drawIssues();
  else if (state.scene === 'gallery') drawGallery();
  else if (state.scene === 'cutscene') { if (activeCutscene) activeCutscene.draw(ctx, I1); }
  else if (state.scene === 'play' || state.scene === 'pause' || state.scene === 'gameover') {
    if (activeMode) activeMode.draw(ctx, ART, I1);
    drawHUD();
    if (state.scene === 'pause') drawOverlay('PAUSED', 'ENTER: RESUME - R: RESTART STAGE', 'L: ISSUE + STAGE SELECT', PAL.cyan);
    if (state.scene === 'gameover') drawOverlay('WIPEOUT!', `FINAL SCORE: ${state.score}`, 'ENTER: RETRY STAGE - L: STAGE SELECT', PAL.magenta);
  } else if (state.scene === 'complete') {
    const sc = I1.images['scene_04_rooftop_vow.png'];
    if (sc) ctx.drawImage(sc, 0, 0);
    drawOverlay('ISSUE 001 CLEAR!', `SCORE: ${state.score} - FRAGMENTS: 0 / 8`, 'NEXT UP: ISSUE 002 - THE GRIND REAPER', PAL.lime);
    if (roundMode) {
      // The baked-in dialogue box on scene_04 (x 77..402, y 249..296) clips at the bottom of the
      // circle: hide it and redraw a compact caption higher up inside the circular safe area.
      ctx.fillStyle = '#07060d';
      ctx.fillRect(70, 240, 340, 80);
      ctx.fillStyle = '#0a0816';
      ctx.fillRect(140, 219, 200, 40);
      ctx.strokeStyle = PAL.lime; ctx.lineWidth = 1;
      ctx.strokeRect(140, 219, 200, 40);
      const cx = Math.round(W / 2);
      drawTextShadow(ctx, 'CHIPEE:', cx, 223, PAL.lime, '#07060d', 1, 'center');
      drawTextShadow(ctx, "LET'S BRING THE COLOUR BACK.", cx, 233, PAL.white, '#07060d', 1, 'center');
      drawTextShadow(ctx, 'LEVEL 2 - MIDNIGHT CITY', cx, 245, PAL.yellow, '#07060d', 1, 'center');
    }
  }
  present();
}

/* ------------------------------------------------------------------ BOOT */
async function boot() {
  fitViewport();
  const [phyRes, artRes, i1Res] = await Promise.all([
    fetch('./data/physics.json', { cache: 'no-cache' }).then((r) => r.json()),
    loadSprites(['./art/', '../art/', 'art/']),
    loadIssue1Assets('./art_issue1/'),
  ]);
  PHY = phyRes;
  ART = artRes;
  I1 = i1Res;

  // Read-only + playtest debug handle for automated verification + Game Testing bot
  window.__SK8_DEBUG = {
    getState: () => ({
      scene: state.scene,
      char: currentChar().id,
      stageIdx: state.stageIdx,
      stageId: CAMPAIGN_ISSUES[0].stages[state.stageIdx]?.id,
      score: state.score,
      lives: state.lives,
      fragments: state.fragments,
      issue1Loaded: I1.loadedCount,
      issue1Total: I1.totalCount,
      issue1Failed: I1.failed,
      roundMode,
    }),
    jumpStage: (idx) => { state.lives = 3; startStage(idx, false); },
    openIssues: () => { sfx.grindStop(); state.scene = 'issues'; },
    openGallery: (idx = 0) => { sfx.grindStop(); state.galleryIdx = idx; state.galleryReturn = state.scene === 'title' ? 'title' : (state.scene === 'gallery' ? state.galleryReturn : 'issues'); state.scene = 'gallery'; },
    playCutscene: (kind) => { sfx.grindStop(); state.scene = 'cutscene'; activeCutscene = createCutscene(kind, () => { state.scene = 'issues'; }); },
    toggleRound: () => toggleScreenMode(),
  };

  let acc = 0, last = performance.now();
  const STEP = 1000 / 60;
  function loop(now) {
    acc = Math.min(100, acc + (now - last));
    last = now;
    while (acc >= STEP) {
      update();
      clearPressed();
      acc -= STEP;
    }
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

boot().catch((err) => {
  console.error('SK8 SPL@ boot error:', err);
  ctx.fillStyle = '#07060d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ff2bd6';
  ctx.font = '14px monospace';
  ctx.fillText('BOOT ERROR: ' + err.message, 16, 40);
  present();
});
