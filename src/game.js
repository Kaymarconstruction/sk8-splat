// SK8 SPL@ - Campaign Engine (Issues 001 & 002 Playable; Modular for Issues 001–004)
// Fixed 60 Hz logic, 480x320 landscape + 466x466 round AMOLED safe-zone presentation.
import { loadSprites, drawFrame, PAL } from './sprites.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawTextShadow, textWidth } from './font.js';
import { CAMPAIGN_ISSUES, ROSTER } from './issues/registry.js';
import { loadIssue1Assets } from './issues/issue1_assets.js';
import { loadIssue2Assets } from './issues/issue2_assets.js';
import { buildStage1_1, buildStage1_3 } from './issues/issue1_data.js';
import { buildStage2_1, buildStage2_2 } from './issues/issue2_data.js';
import { createPlatformer } from './modes/platformer.js';
import { createHalfpipe } from './modes/halfpipe.js';
import { createCoaster } from './modes/coaster.js';
import { createBossArena } from './modes/boss_arena.js';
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

screen.addEventListener('pointerdown', (e) => {
  const r = screen.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width;
  const ny = (e.clientY - r.top) / r.height;
  if (roundMode) {
    const sc = ROUND / H, dw = Math.round(W * sc), ox = Math.round((ROUND - dw) / 2);
    clickQueue.push({ x: (nx * ROUND - ox) / sc, y: (ny * ROUND) / sc });
  } else {
    clickQueue.push({ x: nx * W, y: ny * H });
  }
});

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

const prevGp = {};
function pollGamepad() {
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = gps && gps[0];
  if (!gp) return;
  const map = {
    left: gp.axes[0] < -0.4 || gp.buttons[14]?.pressed,
    right: gp.axes[0] > 0.4 || gp.buttons[15]?.pressed,
    down: gp.axes[1] > 0.4 || gp.buttons[13]?.pressed,
    up: gp.axes[1] < -0.4 || gp.buttons[12]?.pressed,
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
let PHY, ART, I1, I2;
function loadSavedFragments() {
  try { return Math.max(0, Math.min(8, Number(localStorage.getItem('sk8_splat_fragments')) || 0)); }
  catch { return 0; }
}
function saveFragments(n) {
  try { localStorage.setItem('sk8_splat_fragments', String(n)); } catch {}
}

const state = {
  scene: 'title', // title | issues | gallery | cutscene | play | pause | gameover | complete
  charIdx: 0,     // 0 = Chipee (default), 1 = Dead Shift, 2 = Squatch
  issueIdx: 0,    // 0 = Issue 001, 1 = Issue 002
  stageIdx: 0,    // 0..3 within active issue
  galleryIdx: 0,
  galleryReturn: 'issues',
  score: 0,
  tokens: 0,
  lives: 3,
  fragments: loadSavedFragments(),
  tick: 0,
};

let activeMode = null;
let activeCutscene = null;

function currentChar() { return ROSTER[state.charIdx] || ROSTER[0]; }
function currentIssue() { return CAMPAIGN_ISSUES[state.issueIdx] || CAMPAIGN_ISSUES[0]; }
function currentStageMeta() {
  const iss = currentIssue();
  return iss.stages[state.stageIdx] || iss.stages[0];
}

function awardFragments(minCount) {
  if (state.fragments < minCount) {
    state.fragments = minCount;
    saveFragments(state.fragments);
  }
}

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

function startStage(idx, withIntro = false, issueIdx = state.issueIdx) {
  sfx.grindStop();
  state.issueIdx = Math.max(0, Math.min(1, issueIdx));
  state.stageIdx = Math.max(0, Math.min(3, idx));
  if (state.lives <= 0) state.lives = 3;

  const chId = currentChar().id;

  if (state.issueIdx === 0) {
    if (withIntro && idx === 0) {
      state.scene = 'cutscene';
      activeCutscene = createCutscene('intro', () => startStage(0, false, 0));
      return;
    }
    if (idx === 0) {
      activeMode = createPlatformer(buildStage1_1(), chId, PHY, () => startStage(1, false, 0), loseLife);
    } else if (idx === 1) {
      activeMode = createHalfpipe(chId, () => {
        state.scene = 'cutscene';
        activeCutscene = createCutscene('shatter', () => startStage(2, false, 0));
      });
    } else if (idx === 2) {
      activeMode = createPlatformer(buildStage1_3(), chId, PHY, () => startStage(3, false, 0), loseLife);
    } else if (idx === 3) {
      activeMode = createCoaster(chId, () => {
        state.scene = 'cutscene';
        activeCutscene = createCutscene('vow', () => {
          state.scene = 'complete';
        });
      }, loseLife);
    }
  } else if (state.issueIdx === 1) {
    if (withIntro && idx === 0) {
      state.scene = 'cutscene';
      activeCutscene = createCutscene('i2_intro', () => startStage(0, false, 1));
      return;
    }
    if (idx === 0) {
      activeMode = createPlatformer(buildStage2_1(), chId, PHY, () => startStage(1, false, 1), loseLife);
    } else if (idx === 1) {
      activeMode = createPlatformer(buildStage2_2(), chId, PHY, () => startStage(2, false, 1), loseLife);
    } else if (idx === 2) {
      activeMode = createCoaster(chId, () => {
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i2_boss_intro', () => startStage(3, false, 1));
      }, loseLife, {
        theme: 'sewer_chase',
        goalLabel: 'DEEP END',
        clearBanner: 'THE DEEP END REACHED!',
      });
    } else if (idx === 3) {
      activeMode = createBossArena(chId, () => {
        awardFragments(1);
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i2_restored', () => {
          state.scene = 'complete';
        });
      }, loseLife);
    }
  }
  state.scene = 'play';
}

function startCampaign(issueIdx = state.issueIdx) {
  state.score = 0; state.tokens = 0; state.lives = 3;
  startStage(0, true, issueIdx);
}

const GALLERY_ITEMS = [
  { pack: 1, file: 'scene_01_prologue_festival.png', label: 'ISSUE 1 - MIDNIGHT SPLAT FESTIVAL PROLOGUE' },
  { pack: 1, file: 'scene_02_dr_void_shatter.png', label: 'ISSUE 1 - DR. VOID SHATTERS THE PRISM CORE' },
  { pack: 1, file: 'scene_03_aftermath_gameplay.png', label: 'ISSUE 1 - VOID-DRAINED FESTIVAL AFTERMATH' },
  { pack: 1, file: 'scene_04_rooftop_vow.png', label: 'ISSUE 1 - CHIPEE OVERLOOK ROOFTOP VOW' },
  { pack: 1, file: 'issue1_level1_story_scenes_2x.png', label: 'ISSUE 1 - STORY SCENES SHEET (ALL 4 BEATS)' },
  { pack: 1, file: 'issue1_level1_sheets_2x.png', label: 'ISSUE 1 - SPRITE + TILESET AUDIT SHEET (16/16)' },
  { pack: 2, file: 'scene_l2_01_tunnel_chase.png', label: 'ISSUE 2 - STORM-DRAIN SEWER TUNNEL CHASE' },
  { pack: 2, file: 'scene_l2_02_reaper_boss.png', label: 'ISSUE 2 - THE DEEP END VS. GRIND REAPER' },
  { pack: 2, file: 'scene_l2_03_midnight_restored.png', label: 'ISSUE 2 - MIDNIGHT CITY NEON RESTORED (1/8)' },
  { pack: 2, file: 'issue2_level2_story_scenes_2x.png', label: 'ISSUE 2 - STORY SCENES SHEET (MIDNIGHT CITY)' },
  { pack: 2, file: 'issue2_level2_sheets_2x.png', label: 'ISSUE 2 - REAPER + TILESET AUDIT SHEET (11/11)' },
];

// Round AMOLED Issue Select: compact, centred layout inside the circular safe zone.
const ROUND_ISSUE_CARDS = { x0: 112, w: 124, gap: 8, y0: 68, h: 48, rowGap: 4 };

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
    if (inp.hit('start') || inp.hit('ollie')) { sfx.ui(); startCampaign(state.issueIdx); }
    for (const c of clickQueue) {
      if (c.y >= 152 && c.y <= 226) {
        if (c.x < 185) state.charIdx = 0;
        else if (c.x < 295) state.charIdx = 1;
        else state.charIdx = 2;
        sfx.ui();
      } else if (roundMode) {
        if (c.x >= 150 && c.x <= 330) {
          if (c.y >= 236 && c.y < 254) { sfx.ui(); startCampaign(state.issueIdx); }
          else if (c.y >= 254 && c.y < 272) { sfx.ui(); state.scene = 'issues'; }
          else if (c.y >= 272 && c.y <= 290) { sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery'; }
        }
      } else if (c.y >= 246 && c.y <= 284) {
        if (c.x < 210) { sfx.ui(); startCampaign(state.issueIdx); }
        else if (c.x < 350) { sfx.ui(); state.scene = 'issues'; }
        else { sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery'; }
      }
    }
  } else if (state.scene === 'issues') {
    if (inp.hit('pause') || inp.hit('select')) { state.scene = 'title'; sfx.ui(); }
    if (inp.hit('gallery')) { state.galleryReturn = 'issues'; state.scene = 'gallery'; sfx.ui(); }
    if (inp.hit('up') || inp.hit('down')) { state.issueIdx = state.issueIdx === 0 ? 1 : 0; sfx.ui(); }
    if (inp.hit('left')) { state.stageIdx = (state.stageIdx + 3) % 4; sfx.ui(); }
    if (inp.hit('right')) { state.stageIdx = (state.stageIdx + 1) % 4; sfx.ui(); }
    if (inp.hit('digit1')) { state.lives = 3; startStage(0, false, state.issueIdx); }
    if (inp.hit('digit2')) { state.lives = 3; startStage(1, false, state.issueIdx); }
    if (inp.hit('digit3')) { state.lives = 3; startStage(2, false, state.issueIdx); }
    if (inp.hit('digit4')) { state.lives = 3; startStage(3, false, state.issueIdx); }
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false, state.issueIdx); }
    for (const c of clickQueue) {
      if (roundMode) {
        // Issue 001 / 002 toggle pills at y=46..63
        if (c.y >= 44 && c.y <= 64) {
          if (c.x >= 126 && c.x <= 238) { state.issueIdx = 0; sfx.ui(); }
          else if (c.x >= 242 && c.x <= 354) { state.issueIdx = 1; sfx.ui(); }
          continue;
        }
        const G = ROUND_ISSUE_CARDS;
        for (let i = 0; i < 4; i++) {
          const sx = G.x0 + (i % 2) * (G.w + G.gap), sy = G.y0 + Math.floor(i / 2) * (G.h + G.rowGap);
          if (c.x >= sx && c.x <= sx + G.w && c.y >= sy && c.y <= sy + G.h) {
            sfx.ui(); state.lives = 3; startStage(i, false, state.issueIdx);
          }
        }
      } else {
        // Landscape Issue 001 / 002 tabs at y=40..64
        if (c.y >= 38 && c.y <= 65) {
          if (c.x >= 14 && c.x <= 236) { state.issueIdx = 0; sfx.ui(); }
          else if (c.x >= 244 && c.x <= 466) { state.issueIdx = 1; sfx.ui(); }
        } else if (c.y >= 88 && c.y <= 162) {
          const idx = Math.floor((c.x - 16) / 112);
          if (idx >= 0 && idx < 4) { sfx.ui(); state.lives = 3; startStage(idx, false, state.issueIdx); }
        } else if (c.y >= 286) {
          if (c.x < 240) { sfx.ui(); state.scene = 'title'; }
          else { sfx.ui(); state.galleryReturn = 'issues'; state.scene = 'gallery'; }
        }
      }
    }
  } else if (state.scene === 'gallery') {
    const count = GALLERY_ITEMS.length;
    if (inp.hit('left')) { state.galleryIdx = (state.galleryIdx + count - 1) % count; sfx.ui(); }
    if (inp.hit('right') || inp.hit('ollie')) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
    if (inp.hit('pause') || inp.hit('select') || inp.hit('start')) { state.scene = state.galleryReturn === 'title' ? 'title' : 'issues'; sfx.ui(); }
    if (clickQueue.length) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
  } else if (state.scene === 'cutscene') {
    if (activeCutscene) activeCutscene.update(inp);
    if (clickQueue.length && activeCutscene) { pressed.start = true; activeCutscene.update(inp); }
  } else if (state.scene === 'play') {
    if (inp.hit('pause')) { sfx.grindStop(); state.scene = 'pause'; sfx.ui(); return; }
    if (inp.hit('restart')) { startStage(state.stageIdx, false, state.issueIdx); return; }
    if (inp.hit('issues')) { sfx.grindStop(); state.scene = 'issues'; sfx.ui(); return; }
    if (activeMode) activeMode.update(inp, addScore, addToken);
  } else if (state.scene === 'pause') {
    if (inp.hit('pause') || inp.hit('start') || inp.hit('ollie')) { state.scene = 'play'; sfx.ui(); }
    if (inp.hit('restart')) { startStage(state.stageIdx, false, state.issueIdx); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
  } else if (state.scene === 'gameover') {
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false, state.issueIdx); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
  } else if (state.scene === 'complete') {
    if (inp.hit('start') || inp.hit('ollie') || inp.hit('issues')) {
      if (state.issueIdx === 0) state.issueIdx = 1;
      state.scene = 'issues';
      sfx.ui();
    }
  }
}

/* --------------------------------------------------------------- RENDER */
function drawTitle() {
  const bg = ART.bgSets.alien || [];
  for (const l of bg) {
    if (!l || !l.img) continue;
    const ox = -((state.tick * 0.45 * l.factor) % W + W) % W;
    ctx.drawImage(l.img, Math.round(ox), 0);
    ctx.drawImage(l.img, Math.round(ox + W), 0);
  }
  ctx.fillStyle = 'rgba(7,6,13,0.58)';
  ctx.fillRect(0, 0, W, H);

  if (ART.logo) {
    ctx.drawImage(ART.logo, Math.round((W - ART.logo.width) / 2), 14);
  } else {
    drawTextShadow(ctx, 'SK8 SPL@', 190, 26, PAL.lime, 2);
  }

  const subTxt = roundMode ? 'ISSUES 001 + 002 PLAYABLE' : 'ISSUES 001 + 002 - PRISM CORE + GRIND REAPER';
  drawTextShadow(ctx, subTxt, Math.round(W / 2), 86, PAL.cyan, '#07060d', 1, 'center');
  ctx.fillStyle = 'rgba(7,6,13,0.88)';
  ctx.fillRect(140, 102, 200, 18);
  ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
  ctx.strokeRect(140, 102, 200, 18);
  drawTextShadow(ctx, `PRISM FRAGMENT LEDGER: ${state.fragments} / 8`, Math.round(W / 2), 107, PAL.yellow, '#07060d', 1, 'center');

  I1.drawPrismCore(ctx, state.tick * 0.14, 52, 134, 1);
  if (I2) I2.drawReaper(ctx, 'idle', state.tick * 0.12, W - 50, 146, true, 1);
  else I1.drawDrVoid(ctx, 'cape_idle', state.tick * 0.1, W - 50, 140, true, 1);

  drawTextShadow(ctx, 'SELECT SKATER (LEFT / RIGHT)', Math.round(W / 2), 136, PAL.white, '#07060d', 1, 'center');
  ROSTER.forEach((ch, idx) => {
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
  drawTextShadow(ctx, activeCh.role, Math.round((W - textWidth(activeCh.role)) / 2), roundMode ? 223 : 234, activeCh.accent, 1);

  const drawBtn = (x, y, w, label, color) => {
    ctx.fillStyle = 'rgba(7,6,13,0.92)';
    ctx.fillRect(x, y, w, 26);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 26);
    drawTextShadow(ctx, label, x + Math.round((w - textWidth(label)) / 2), y + 9, color, 1);
  };
  if (roundMode) {
    const rb = (y, label, color) => {
      ctx.fillStyle = 'rgba(7,6,13,0.92)';
      ctx.fillRect(150, y, 180, 16);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.strokeRect(150, y, 180, 16);
      drawTextShadow(ctx, label, Math.round(W / 2), y + 5, color, '#07060d', 1, 'center');
    };
    rb(236, `ENTER: PLAY ISSUE ${state.issueIdx + 1}`, PAL.lime);
    rb(254, 'L: ISSUE + STAGE SELECT', PAL.cyan);
    rb(272, 'G: ART PACK', PAL.magenta);
    drawTextShadow(ctx, `V: ROUND - M: ${isMuted() ? 'MUTED' : 'AUDIO ON'}`, Math.round(W / 2), 293, '#8f7fd0', '#07060d', 1, 'center');
    return;
  }
  drawBtn(26, 254, 172, `ENTER: PLAY ISSUE ${state.issueIdx + 1}`, PAL.lime);
  drawBtn(208, 254, 134, 'L: ISSUE SELECT', PAL.cyan);
  drawBtn(352, 254, 102, 'G: ART PACK', PAL.magenta);

  const totalLoaded = I1.loadedCount + (I2 ? I2.loadedCount : 0);
  const totalCount = I1.totalCount + (I2 ? I2.totalCount : 0);
  drawTextShadow(ctx, `${totalLoaded}/${totalCount} ASSETS LOADED - V: ROUND MODE - M: ${isMuted() ? 'MUTED' : 'AUDIO ON'}`, Math.round(W / 2), 294, '#8f7fd0', '#07060d', 1, 'center');
}

function drawRoundIssues() {
  const cx = Math.round(W / 2);
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, `ISSUE SELECT - FRAG ${state.fragments}/8`, cx, 32, PAL.lime, '#07060d', 1, 'center');

  // Clickable Issue 001 / Issue 002 pills (inside x 134..346)
  [0, 1].forEach((idx) => {
    const iss = CAMPAIGN_ISSUES[idx];
    const sel = state.issueIdx === idx;
    const px = idx === 0 ? 134 : 244;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0e0a1a';
    ctx.fillRect(px, 46, 102, 16);
    ctx.strokeStyle = sel ? iss.accent : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(px, 46, 102, 16);
    drawTextShadow(ctx, iss.code, px + 51, 51, sel ? iss.accent : '#9e8fd8', '#07060d', 1, 'center');
  });

  const G = ROUND_ISSUE_CARDS;
  const iss = currentIssue();
  iss.stages.forEach((st, i) => {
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
    drawTextShadow(ctx, `${st.id}  KEY ${i + 1}`, mx, sy + 5, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    drawTextShadow(ctx, shortMode, mx, sy + 19, st.drained ? PAL.magenta : PAL.cyan, '#07060d', 1, 'center');
    drawTextShadow(ctx, st.shortLabel, mx, sy + 33, PAL.white, '#07060d', 1, 'center');
  });

  // Issues 003-004: narrow centred Coming Next rows
  const rw = 226, rx = cx - Math.round(rw / 2);
  CAMPAIGN_ISSUES.slice(2).forEach((up, i) => {
    const iy = 178 + i * 22;
    ctx.fillStyle = '#0e0a1a';
    ctx.fillRect(rx, iy, rw, 19);
    ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
    ctx.strokeRect(rx, iy, rw, 19);
    const short = up.title.split(' - ').pop();
    drawTextShadow(ctx, `${up.code.replace('ISSUE ', '')} ${short}`, rx + 6, iy + 6, up.accent, 1);
    drawTextShadow(ctx, 'COMING NEXT', rx + rw - 6 - textWidth('COMING NEXT'), iy + 6, '#7a6aa0', 1);
  });

  drawTextShadow(ctx, 'UP/DN: ISSUE - 1-4: STAGE', cx, 232, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'ENTER: PLAY - G: ART - ESC: TITLE', cx, 246, PAL.cyan, '#07060d', 1, 'center');
}

function drawIssues() {
  if (roundMode) { drawRoundIssues(); return; }
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'SK8 SPL@ - CAMPAIGN ISSUE SELECT', Math.round(W / 2), 10, PAL.lime, '#07060d', 1, 'center');
  drawTextShadow(ctx, `FRAGMENT LEDGER: ${state.fragments} / 8`, Math.round(W / 2), 23, PAL.yellow, '#07060d', 1, 'center');

  // Issue 001 & Issue 002 Selectable Tabs
  [0, 1].forEach((idx) => {
    const iss = CAMPAIGN_ISSUES[idx];
    const sel = state.issueIdx === idx;
    const tx = idx === 0 ? 14 : 246;
    ctx.fillStyle = sel ? '#241545' : '#0e0a1a';
    ctx.fillRect(tx, 39, 220, 24);
    ctx.strokeStyle = sel ? iss.accent : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(tx, 39, 220, 24);
    drawTextShadow(ctx, `${iss.code}: ${idx === 0 ? 'PRISM CORE' : 'GRIND REAPER'}`, tx + 10, 47, sel ? iss.accent : '#9e8fd8', 1);
    drawTextShadow(ctx, idx === 0 ? '0/8' : '1/8', tx + 190, 47, PAL.yellow, 1);
  });

  // Active Playable Issue Card (4 direct stage jumps!)
  const iss = currentIssue();
  ctx.fillStyle = '#140e2a';
  ctx.fillRect(14, 70, W - 28, 102);
  ctx.strokeStyle = iss.accent; ctx.lineWidth = 2;
  ctx.strokeRect(14, 70, W - 28, 102);
  drawTextShadow(ctx, `${iss.code}: ${iss.title}`, 24, 78, iss.accent, 1);
  drawTextShadow(ctx, iss.fragmentLabel, W - 24 - textWidth(iss.fragmentLabel), 78, PAL.yellow, 1);

  iss.stages.forEach((st, i) => {
    const sx = 22 + i * 110, sy = 94;
    const sel = i === state.stageIdx;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0d091c';
    ctx.fillRect(sx, sy, 104, 68);
    ctx.strokeStyle = sel ? PAL.yellow : (st.drained ? PAL.magenta : PAL.cyan);
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(sx, sy, 104, 68);
    drawTextShadow(ctx, st.id, sx + 8, sy + 8, sel ? PAL.yellow : PAL.white, 1);
    const shortMode = st.mode.replace('MODE_', '').replace(/_/g, ' ');
    drawTextShadow(ctx, shortMode, sx + 8, sy + 22, st.drained ? PAL.magenta : PAL.cyan, 1);
    drawTextShadow(ctx, st.shortLabel, sx + 8, sy + 38, PAL.white, 1);
    drawTextShadow(ctx, `KEY ${i + 1}`, sx + 8, sy + 54, PAL.lime, 1);
  });

  // Issues 003, 004 - Coming Next Roadmap Cards
  CAMPAIGN_ISSUES.slice(2).forEach((up, i) => {
    const iy = 184 + i * 42;
    ctx.fillStyle = '#0e0a1a';
    ctx.fillRect(14, iy, W - 28, 34);
    ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
    ctx.strokeRect(14, iy, W - 28, 34);
    drawTextShadow(ctx, `${up.code}: ${up.title}`, 24, iy + 7, up.accent, 1);
    drawTextShadow(ctx, `${up.world} - ${up.fragmentLabel}`, 24, iy + 20, '#8f7fd0', 1);
    drawTextShadow(ctx, 'COMING NEXT', W - 102, iy + 13, '#7a6aa0', 1);
  });

  drawTextShadow(ctx, 'UP/DN: ISSUE - 1-4/CLICK: STAGE - G: GALLERY - ESC: TITLE', Math.round(W / 2), 294, PAL.cyan, '#07060d', 1, 'center');
}

function drawGallery() {
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  const cur = GALLERY_ITEMS[state.galleryIdx % GALLERY_ITEMS.length];
  const img = cur.pack === 2 ? (I2 && I2.images[cur.file]) : I1.images[cur.file];
  if (img) {
    const scale = Math.min((W - 24) / img.width, (H - 58) / img.height);
    const dw = Math.round(img.width * scale), dh = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round((W - dw) / 2), Math.round(28 + (H - 58 - dh) / 2), dw, dh);
  }
  drawTextShadow(ctx, `(${state.galleryIdx + 1}/${GALLERY_ITEMS.length}) ${cur.label}`, 14, 10, PAL.lime, 1);
  drawTextShadow(ctx, 'LEFT/RIGHT/CLICK: NEXT - ENTER/ESC: BACK', Math.round(W / 2), H - 18, PAL.yellow, '#07060d', 1, 'center');
}

function drawRoundHUD() {
  const st = currentStageMeta();
  const ch = currentChar();
  const modeLabel = st.mode.replace('MODE_', '').replace(/_/g, ' ');
  ctx.fillStyle = 'rgba(7,6,13,0.84)';
  ctx.fillRect(132, 34, 216, 45);
  ctx.fillStyle = st.drained ? PAL.magenta : PAL.lime;
  ctx.fillRect(132, 78, 216, 1);

  I1.drawPortrait(ctx, ch.portraitIdx, 138, 39, 1);
  drawTextShadow(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, 168, 40, PAL.white, 1);
  drawTextShadow(ctx, `LIVES ${state.lives}`, 168, 52, PAL.lime, 1);
  drawTextShadow(ctx, `STAGE ${st.id}`, 262, 40, st.drained ? PAL.magenta : PAL.cyan, 1);
  drawTextShadow(ctx, modeLabel, 262, 52, PAL.yellow, 1);

  const fragTxt = `FRAG ${state.fragments}/8`;
  const fw = textWidth(fragTxt) + 10;
  I1.drawFragment(ctx, 2, Math.round(W / 2 - fw / 2), 68, 1);
  drawTextShadow(ctx, fragTxt, Math.round(W / 2 - fw / 2) + 10, 68, PAL.magenta, 1);

  const combo = activeMode && activeMode.getCombo ? activeMode.getCombo() : 1;
  if (combo > 1) drawTextShadow(ctx, `x${combo}`, 318, 68, PAL.yellow, 1);
}

function drawHUD() {
  if (roundMode) { drawRoundHUD(); return; }
  const st = currentStageMeta();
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
  else if (state.scene === 'cutscene') { if (activeCutscene) activeCutscene.draw(ctx, I1, I2); }
  else if (state.scene === 'play' || state.scene === 'pause' || state.scene === 'gameover') {
    if (activeMode) activeMode.draw(ctx, ART, I1, I2);
    drawHUD();
    if (state.scene === 'pause') drawOverlay('PAUSED', 'ENTER: RESUME - R: RESTART STAGE', 'L: ISSUE + STAGE SELECT', PAL.cyan);
    if (state.scene === 'gameover') drawOverlay('WIPEOUT!', `FINAL SCORE: ${state.score}`, 'ENTER: RETRY STAGE - L: STAGE SELECT', PAL.magenta);
  } else if (state.scene === 'complete') {
    if (state.issueIdx === 1) {
      const sc = I2 && I2.images['scene_l2_03_midnight_restored.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      drawOverlay('ISSUE 002 CLEAR!', `SCORE: ${state.score} - FRAGMENTS: ${state.fragments} / 8`, 'NEXT UP: ISSUE 003 - TIMBER TERROR', PAL.magenta);
      if (roundMode) {
        ctx.fillStyle = '#07060d';
        ctx.fillRect(68, 0, 344, 46);
        ctx.fillRect(68, 244, 344, 76);
        ctx.fillStyle = '#0a0816';
        ctx.fillRect(136, 219, 208, 40);
        ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
        ctx.strokeRect(136, 219, 208, 40);
        const cx = Math.round(W / 2);
        drawTextShadow(ctx, 'DEAD SHIFT:', cx, 223, PAL.magenta, '#07060d', 1, 'center');
        drawTextShadow(ctx, "COLOUR'S BACK. SEVEN TO GO.", cx, 233, PAL.white, '#07060d', 1, 'center');
        drawTextShadow(ctx, 'LEVEL 3 - CAMP WEIRD', cx, 245, PAL.orange, '#07060d', 1, 'center');
      }
    } else {
      const sc = I1.images['scene_04_rooftop_vow.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      drawOverlay('ISSUE 001 CLEAR!', `SCORE: ${state.score} - FRAGMENTS: ${state.fragments} / 8`, 'NEXT UP: ISSUE 002 - THE GRIND REAPER', PAL.lime);
      if (roundMode) {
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
  }
  present();
}

/* ------------------------------------------------------------------ BOOT */
async function boot() {
  fitViewport();
  const [phyRes, artRes, i1Res, i2Res] = await Promise.all([
    fetch('./data/physics.json', { cache: 'no-cache' }).then((r) => r.json()),
    loadSprites(['./art/', '../art/', 'art/']),
    loadIssue1Assets('./art_issue1/'),
    loadIssue2Assets('./art_issue2/'),
  ]);
  PHY = phyRes;
  ART = artRes;
  I1 = i1Res;
  I2 = i2Res;

  window.__SK8_DEBUG = {
    getState: () => ({
      scene: state.scene,
      char: currentChar().id,
      issueIdx: state.issueIdx,
      issueCode: currentIssue().code,
      stageIdx: state.stageIdx,
      stageId: currentStageMeta()?.id,
      score: state.score,
      lives: state.lives,
      fragments: state.fragments,
      issue1Loaded: I1.loadedCount,
      issue1Total: I1.totalCount,
      issue1Failed: I1.failed,
      issue2Loaded: I2.loadedCount,
      issue2Total: I2.totalCount,
      issue2Failed: I2.failed,
      roundMode,
      boss: activeMode && activeMode.getBossState ? activeMode.getBossState() : null,
    }),
    selectIssue: (issueIdx) => { state.issueIdx = Math.max(0, Math.min(1, Number(issueIdx) || 0)); },
    jumpStage: (idxOrId, issueIdx) => {
      state.lives = 3;
      if (typeof idxOrId === 'string' && /^[12]-[1-4]$/.test(idxOrId)) {
        const [iss, st] = idxOrId.split('-').map(Number);
        startStage(st - 1, false, iss - 1);
      } else {
        startStage(Number(idxOrId) || 0, false, issueIdx != null ? Number(issueIdx) : state.issueIdx);
      }
    },
    openIssues: (issueIdx) => {
      sfx.grindStop();
      if (issueIdx != null) state.issueIdx = Math.max(0, Math.min(1, Number(issueIdx) || 0));
      state.scene = 'issues';
    },
    openGallery: (idx = 0) => {
      sfx.grindStop();
      state.galleryIdx = idx;
      state.galleryReturn = state.scene === 'title' ? 'title' : (state.scene === 'gallery' ? state.galleryReturn : 'issues');
      state.scene = 'gallery';
    },
    playCutscene: (kind) => {
      sfx.grindStop();
      state.scene = 'cutscene';
      activeCutscene = createCutscene(kind, () => { state.scene = 'issues'; });
    },
    toggleRound: () => toggleScreenMode(),
    getBossState: () => (activeMode && activeMode.getBossState ? activeMode.getBossState() : null),
    debugBreakAnchor: (idx) => { if (activeMode && activeMode.debugBreakAnchor) activeMode.debugBreakAnchor(idx, addScore); },
    debugDefeatBoss: () => { if (activeMode && activeMode.debugTriggerFinisher) activeMode.debugTriggerFinisher(addScore); },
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
