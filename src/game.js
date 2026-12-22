// SK8 SPL@ - Campaign Engine (Levels 1–4 Fully Playable; Level 5 Teased)
// Fixed 60 Hz logic, 480x320 landscape + 466x466 round AMOLED safe-zone presentation.
import { loadSprites, drawFrame, PAL } from './sprites.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawTextShadow, textWidth } from './font.js';
import { CAMPAIGN_ISSUES, ROSTER } from './issues/registry.js';
import { loadIssue1Assets } from './issues/issue1_assets.js';
import { loadIssue2Assets } from './issues/issue2_assets.js';
import { loadIssue3Assets } from './issues/issue3_assets.js';
import { loadIssue4Assets } from './issues/issue4_assets.js';
import { buildStage1_1, buildStage1_3 } from './issues/issue1_data.js';
import { buildStage2_1, buildStage2_2 } from './issues/issue2_data.js';
import { buildStage3_1 } from './issues/issue3_data.js';
import { buildStage4_1 } from './issues/issue4_data.js';
import { createPlatformer } from './modes/platformer.js';
import { createHalfpipe } from './modes/halfpipe.js';
import { createCoaster } from './modes/coaster.js';
import { createDownhill } from './modes/downhill.js';
import { createBossArena } from './modes/boss_arena.js';
import { createTimberBossArena } from './modes/boss_timber.js';
import { createGlitchBossArena } from './modes/boss_glitch.js';
import { createCutscene } from './cutscenes.js';
import {
  getLeaderboard,
  getBestScore,
  qualifiesForLeaderboard,
  submitScore,
  createInitialsEntry,
  updateLeaderboardScreen,
  drawLeaderboardScreen,
  cgGameplayStart,
  cgGameplayStop,
  cgHappytime,
} from './leaderboard.js';

const W = 480, H = 320, ROUND = 466;
const PLAYABLE_LEVEL_COUNT = 4;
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
  KeyL: 'issues', KeyG: 'gallery', KeyH: 'scores',
};

let activeInitials = null;

window.addEventListener('keydown', (e) => {
  unlockAudio();
  // When entering 3-letter arcade initials, let A-Z/0-9/Backspace type directly!
  if (state.scene === 'initials' && activeInitials) {
    if (activeInitials.handleTypedKey(e)) return;
  }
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
  stage.style.transform = 'scale(' + Math.max(0.4, scale).toFixed(3) + ')';
}
window.addEventListener('resize', fitViewport);

/* ------------------------------------------------------------ GAME STATE */
let PHY, ART, I1, I2, I3, I4;
function loadSavedFragments() {
  try { return Math.max(0, Math.min(8, Number(localStorage.getItem('sk8_splat_fragments')) || 0)); }
  catch { return 0; }
}
function saveFragments(n) {
  try { localStorage.setItem('sk8_splat_fragments', String(n)); } catch {}
}
function loadStardustUnlocked() {
  try { return localStorage.getItem('sk8_splat_stardust_unlocked') === '1' || loadSavedFragments() >= 3; }
  catch { return false; }
}
function saveStardustUnlocked(v) {
  try { localStorage.setItem('sk8_splat_stardust_unlocked', v ? '1' : '0'); } catch {}
}

const state = {
  scene: 'title', // title | issues | gallery | leaderboard | initials | cutscene | play | pause | gameover | complete
  charIdx: 0,     // 0 = Chipee (default), 1 = Dead Shift, 2 = Squatch
  issueIdx: 0,    // 0 = Level 1, 1 = Level 2, 2 = Level 3
  stageIdx: 0,    // 0..3 within active level
  galleryIdx: 0,
  galleryReturn: 'issues',
  lbState: { tabIdx: 0, returnScene: 'title' },
  initialsReturn: 'complete',
  scoreSubmittedThisRun: false,
  score: 0,
  tokens: 0,
  lives: 3,
  fragments: loadSavedFragments(),
  stardustUnlocked: loadStardustUnlocked(),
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

function openLeaderboard(returnScene = state.scene, tabIdx = null) {
  sfx.grindStop();
  cgGameplayStop();
  state.lbState.returnScene = returnScene;
  if (tabIdx != null) state.lbState.tabIdx = Math.max(0, Math.min(4, Number(tabIdx) || 0));
  state.scene = 'leaderboard';
}

function openInitialsFlow(returnScene) {
  state.initialsReturn = returnScene;
  state.scoreSubmittedThisRun = true;
  activeInitials = createInitialsEntry(
    state.issueIdx,
    state.score,
    currentChar().name,
    () => {
      activeInitials = null;
      openLeaderboard(returnScene, state.issueIdx + 1);
    },
    () => {
      activeInitials = null;
      state.scene = returnScene;
    }
  );
  state.scene = 'initials';
}

function finishLevel() {
  sfx.grindStop();
  cgGameplayStop();
  cgHappytime();
  if (!state.scoreSubmittedThisRun && state.score > 0 && qualifiesForLeaderboard(state.issueIdx, state.score)) {
    openInitialsFlow('complete');
  } else {
    state.scene = 'complete';
  }
}

function unlockStardust() {
  if (!state.stardustUnlocked) {
    state.stardustUnlocked = true;
    saveStardustUnlocked(true);
  }
}

function drawSkaterPortrait(ctx, ch, x, y, scale = 1) {
  if (ch && ch.id === 'stardust' && I4) {
    I4.drawStardustPortrait(ctx, x, y, scale);
  } else {
    I1.drawPortrait(ctx, ch ? ch.portraitIdx : 0, x, y, scale);
  }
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
    cgGameplayStop();
    sfx.over();
    if (!state.scoreSubmittedThisRun && qualifiesForLeaderboard(state.issueIdx, state.score)) {
      openInitialsFlow('gameover');
    } else {
      state.scene = 'gameover';
    }
  }
}

function startStage(idx, withIntro = false, issueIdx = state.issueIdx) {
  sfx.grindStop();
  state.issueIdx = Math.max(0, Math.min(PLAYABLE_LEVEL_COUNT - 1, issueIdx));
  state.stageIdx = Math.max(0, Math.min(3, idx));
  if (state.lives <= 0) state.lives = 3;
  state.scoreSubmittedThisRun = false;

  const chId = currentChar().id;

  if (state.issueIdx === 0) {
    if (withIntro && idx === 0) {
      cgGameplayStop();
      state.scene = 'cutscene';
      activeCutscene = createCutscene('intro', () => startStage(0, false, 0));
      return;
    }
    if (idx === 0) {
      activeMode = createPlatformer(buildStage1_1(), chId, PHY, () => startStage(1, false, 0), loseLife);
    } else if (idx === 1) {
      activeMode = createHalfpipe(chId, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('shatter', () => startStage(2, false, 0));
      });
    } else if (idx === 2) {
      activeMode = createPlatformer(buildStage1_3(), chId, PHY, () => startStage(3, false, 0), loseLife);
    } else if (idx === 3) {
      activeMode = createCoaster(chId, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('vow', () => finishLevel());
      }, loseLife);
    }
  } else if (state.issueIdx === 1) {
    if (withIntro && idx === 0) {
      cgGameplayStop();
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
        cgGameplayStop();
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
        cgGameplayStop();
        cgHappytime();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i2_restored', () => finishLevel());
      }, loseLife);
    }
  } else if (state.issueIdx === 2) {
    if (withIntro && idx === 0) {
      cgGameplayStop();
      state.scene = 'cutscene';
      activeCutscene = createCutscene('i3_intro', () => startStage(0, false, 2));
      return;
    }
    if (idx === 0) {
      activeMode = createPlatformer(buildStage3_1(), chId, PHY, () => startStage(1, false, 2), loseLife);
    } else if (idx === 1) {
      activeMode = createDownhill(chId, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i3_stump', () => startStage(2, false, 2));
      }, loseLife);
    } else if (idx === 2) {
      activeMode = createCoaster(chId, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i3_boss_intro', () => startStage(3, false, 2));
      }, loseLife, {
        theme: 'camp_coaster',
        goalLabel: 'GREAT PINE',
        clearBanner: 'GREAT PINE CLEARING REACHED!',
      });
    } else if (idx === 3) {
      activeMode = createTimberBossArena(chId, () => {
        awardFragments(2);
        cgGameplayStop();
        cgHappytime();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i3_restored', () => finishLevel());
      }, loseLife);
    }
  } else if (state.issueIdx === 3) {
    if (withIntro && idx === 0) {
      cgGameplayStop();
      state.scene = 'cutscene';
      activeCutscene = createCutscene('i4_intro', () => startStage(0, false, 3));
      return;
    }
    if (idx === 0) {
      activeMode = createPlatformer(buildStage4_1(), chId, PHY, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i4_stardust', () => startStage(1, false, 3));
      }, loseLife);
    } else if (idx === 1) {
      activeMode = createCoaster(chId, () => {
        unlockStardust();
        startStage(2, false, 3);
      }, loseLife, {
        theme: 'orbit_coaster',
        goalLabel: 'STADIUM GATE',
        clearBanner: '11:59 GATE! MIX YOUR TRICKS!',
      });
    } else if (idx === 2) {
      unlockStardust();
      activeMode = createCoaster(chId, () => {
        cgGameplayStop();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i4_boss_intro', () => startStage(3, false, 3));
      }, loseLife, {
        theme: 'starlight_breaker',
        goalLabel: 'CLOCKTOWER',
        clearBanner: 'CLOCKTOWER STADIUM OPEN!',
      });
    } else if (idx === 3) {
      activeMode = createGlitchBossArena(chId, () => {
        awardFragments(3);
        unlockStardust();
        cgGameplayStop();
        cgHappytime();
        state.scene = 'cutscene';
        activeCutscene = createCutscene('i4_restored', () => finishLevel());
      }, loseLife);
    }
  }
  state.scene = 'play';
  cgGameplayStart();
}

function startCampaign(issueIdx = state.issueIdx) {
  state.score = 0; state.tokens = 0; state.lives = 3; state.scoreSubmittedThisRun = false;
  startStage(0, true, issueIdx);
}

const GALLERY_ITEMS = [
  { pack: 1, file: 'scene_01_prologue_festival.png', label: 'LEVEL 1 - MIDNIGHT SPLAT FESTIVAL PROLOGUE' },
  { pack: 1, file: 'scene_02_dr_void_shatter.png', label: 'LEVEL 1 - DR. VOID SHATTERS THE PRISM CORE' },
  { pack: 1, file: 'scene_03_aftermath_gameplay.png', label: 'LEVEL 1 - VOID-DRAINED FESTIVAL AFTERMATH' },
  { pack: 1, file: 'scene_04_rooftop_vow.png', label: 'LEVEL 1 - CHIPEE OVERLOOK ROOFTOP VOW' },
  { pack: 1, file: 'issue1_level1_story_scenes_2x.png', label: 'LEVEL 1 - STORY SCENES SHEET (ALL 4 BEATS)' },
  { pack: 1, file: 'issue1_level1_sheets_2x.png', label: 'LEVEL 1 - SPRITE + TILESET AUDIT SHEET (16/16)' },
  { pack: 2, file: 'scene_l2_01_tunnel_chase.png', label: 'LEVEL 2 - STORM-DRAIN SEWER TUNNEL CHASE' },
  { pack: 2, file: 'scene_l2_02_reaper_boss.png', label: 'LEVEL 2 - THE DEEP END VS. GRIND REAPER' },
  { pack: 2, file: 'scene_l2_03_midnight_restored.png', label: 'LEVEL 2 - MIDNIGHT CITY NEON RESTORED (1/8)' },
  { pack: 2, file: 'issue2_level2_story_scenes_2x.png', label: 'LEVEL 2 - STORY SCENES SHEET (MIDNIGHT CITY)' },
  { pack: 2, file: 'issue2_level2_sheets_2x.png', label: 'LEVEL 2 - REAPER + TILESET AUDIT SHEET (11/11)' },
  { pack: 3, file: 'scene_l3_01_log_run_downhill.png', label: 'LEVEL 3 - THE LOG RUN DOWNHILL RUSH' },
  { pack: 3, file: 'scene_l3_02_timber_terror_boss.png', label: 'LEVEL 3 - GREAT PINE VS. TIMBER TERROR' },
  { pack: 3, file: 'scene_l3_03_camp_restored.png', label: 'LEVEL 3 - CAMP WEIRD RESTORED (2/8)' },
  { pack: 3, file: 'issue3_level3_story_scenes_2x.png', label: 'LEVEL 3 - STORY SCENES SHEET (CAMP WEIRD)' },
  { pack: 3, file: 'issue3_level3_sheets_2x.png', label: 'LEVEL 3 - TIMBER TERROR AUDIT SHEET (12/12)' },
  { pack: 4, file: 'scene_l4_01_stardust_debut.png', label: 'LEVEL 4 - STARDUST DEBUT IN DEEP COSMIC ORBIT' },
  { pack: 4, file: 'scene_l4_02_skyrail_coaster.png', label: 'LEVEL 4 - 3-LANE SKY-RAIL COASTER LOOP BREAKER' },
  { pack: 4, file: 'scene_l4_03_captain_glitch_1200.png', label: 'LEVEL 4 - 12:00 CLOCKTOWER RESTORED (3/8)' },
  { pack: 4, file: 'player_stardust.png', label: 'LEVEL 4 - PLAYABLE SKATER #4: STARDUST SHEET' },
  { pack: 4, file: 'issue4_level4_story_scenes_2x.png', label: 'LEVEL 4 - STORY SCENES SHEET (COSMIC ORBIT)' },
  { pack: 4, file: 'issue4_level4_sheets_2x.png', label: 'LEVEL 4 - CAPTAIN GLITCH AUDIT SHEET (13/13)' },
];

const ROUND_LEVEL_CARDS = { x0: 112, w: 124, gap: 8, y0: 68, h: 48, rowGap: 4 };

/* --------------------------------------------------------------- UPDATE */
function update() {
  state.tick++;
  pollGamepad();

  if (inp.hit('mute')) toggleMute();

  if (state.scene === 'title') {
    const maxChars = state.stardustUnlocked ? ROSTER.length : 3;
    if (inp.hit('left')) { state.charIdx = (state.charIdx + maxChars - 1) % maxChars; sfx.ui(); }
    if (inp.hit('right')) { state.charIdx = (state.charIdx + 1) % maxChars; sfx.ui(); }
    if (inp.hit('issues')) { state.scene = 'issues'; sfx.ui(); }
    if (inp.hit('scores')) { sfx.ui(); openLeaderboard('title', 0); }
    if (inp.hit('gallery')) { state.galleryReturn = 'title'; state.scene = 'gallery'; sfx.ui(); }
    if (inp.hit('start') || inp.hit('ollie')) { sfx.ui(); startCampaign(state.issueIdx); }
    for (const c of clickQueue) {
      if (c.y >= 150 && c.y <= 224) {
        const picked = roundMode ? Math.floor((c.x - 106) / 68) : Math.floor((c.x - 16) / 114);
        if (picked >= 0 && picked < ROSTER.length && (picked < 3 || state.stardustUnlocked)) {
          state.charIdx = picked;
          sfx.ui();
        }
      } else if (roundMode) {
        if (c.y >= 234 && c.y < 252 && c.x >= 144 && c.x <= 336) { sfx.ui(); startCampaign(state.issueIdx); }
        else if (c.y >= 252 && c.y < 270) {
          if (c.x >= 144 && c.x <= 238) { sfx.ui(); state.scene = 'issues'; }
          else if (c.x >= 242 && c.x <= 336) { sfx.ui(); openLeaderboard('title', 0); }
        } else if (c.y >= 270 && c.y <= 288 && c.x >= 164 && c.x <= 316) {
          sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery';
        }
      } else if (c.y >= 250 && c.y <= 282) {
        if (c.x < 156) { sfx.ui(); startCampaign(state.issueIdx); }
        else if (c.x < 256) { sfx.ui(); state.scene = 'issues'; }
        else if (c.x < 356) { sfx.ui(); openLeaderboard('title', 0); }
        else { sfx.ui(); state.galleryReturn = 'title'; state.scene = 'gallery'; }
      }
    }
  } else if (state.scene === 'issues') {
    if (inp.hit('pause') || inp.hit('select')) { state.scene = 'title'; sfx.ui(); }
    if (inp.hit('scores')) { sfx.ui(); openLeaderboard('issues', state.issueIdx + 1); }
    if (inp.hit('gallery')) { state.galleryReturn = 'issues'; state.scene = 'gallery'; sfx.ui(); }
    if (inp.hit('up')) { state.issueIdx = (state.issueIdx + PLAYABLE_LEVEL_COUNT - 1) % PLAYABLE_LEVEL_COUNT; sfx.ui(); }
    if (inp.hit('down')) { state.issueIdx = (state.issueIdx + 1) % PLAYABLE_LEVEL_COUNT; sfx.ui(); }
    if (inp.hit('left')) { state.stageIdx = (state.stageIdx + 3) % 4; sfx.ui(); }
    if (inp.hit('right')) { state.stageIdx = (state.stageIdx + 1) % 4; sfx.ui(); }
    if (inp.hit('digit1')) { state.lives = 3; startStage(0, false, state.issueIdx); }
    if (inp.hit('digit2')) { state.lives = 3; startStage(1, false, state.issueIdx); }
    if (inp.hit('digit3')) { state.lives = 3; startStage(2, false, state.issueIdx); }
    if (inp.hit('digit4')) { state.lives = 3; startStage(3, false, state.issueIdx); }
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false, state.issueIdx); }
    for (const c of clickQueue) {
      if (roundMode) {
        if (c.y >= 44 && c.y <= 64) {
          const idx = Math.floor((c.x - 116) / 62);
          if (idx >= 0 && idx < PLAYABLE_LEVEL_COUNT) { state.issueIdx = idx; sfx.ui(); }
          continue;
        }
        const G = ROUND_LEVEL_CARDS;
        for (let i = 0; i < 4; i++) {
          const sx = G.x0 + (i % 2) * (G.w + G.gap), sy = G.y0 + Math.floor(i / 2) * (G.h + G.rowGap);
          if (c.x >= sx && c.x <= sx + G.w && c.y >= sy && c.y <= sy + G.h) {
            sfx.ui(); state.lives = 3; startStage(i, false, state.issueIdx);
          }
        }
      } else {
        if (c.y >= 38 && c.y <= 65) {
          const idx = Math.floor((c.x - 14) / 114);
          if (idx >= 0 && idx < PLAYABLE_LEVEL_COUNT) { state.issueIdx = idx; sfx.ui(); }
        } else if (c.y >= 88 && c.y <= 166) {
          const idx = Math.floor((c.x - 16) / 112);
          if (idx >= 0 && idx < 4) { sfx.ui(); state.lives = 3; startStage(idx, false, state.issueIdx); }
        } else if (c.y >= 282) {
          if (c.x < 160) { sfx.ui(); state.scene = 'title'; }
          else if (c.x < 320) { sfx.ui(); openLeaderboard('issues', state.issueIdx + 1); }
          else { sfx.ui(); state.galleryReturn = 'issues'; state.scene = 'gallery'; }
        }
      }
    }
  } else if (state.scene === 'leaderboard') {
    updateLeaderboardScreen(state.lbState, inp, clickQueue, () => {
      state.scene = state.lbState.returnScene || 'title';
    });
  } else if (state.scene === 'initials') {
    if (activeInitials) activeInitials.update(inp, clickQueue);
  } else if (state.scene === 'gallery') {
    const count = GALLERY_ITEMS.length;
    if (inp.hit('left')) { state.galleryIdx = (state.galleryIdx + count - 1) % count; sfx.ui(); }
    if (inp.hit('right') || inp.hit('ollie')) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
    if (inp.hit('pause') || inp.hit('select') || inp.hit('start')) { state.scene = state.galleryReturn === 'title' ? 'title' : 'issues'; sfx.ui(); }
    if (clickQueue.length) { state.galleryIdx = (state.galleryIdx + 1) % count; sfx.ui(); }
  } else if (state.scene === 'cutscene') {
    if (activeCutscene) activeCutscene.update(inp, clickQueue);
  } else if (state.scene === 'play') {
    if (inp.hit('pause')) { sfx.grindStop(); cgGameplayStop(); state.scene = 'pause'; sfx.ui(); return; }
    if (inp.hit('restart')) { startStage(state.stageIdx, false, state.issueIdx); return; }
    if (inp.hit('issues')) { sfx.grindStop(); cgGameplayStop(); state.scene = 'issues'; sfx.ui(); return; }
    if (activeMode) activeMode.update(inp, addScore, addToken);
  } else if (state.scene === 'pause') {
    if (inp.hit('pause') || inp.hit('start')) { state.scene = 'play'; cgGameplayStart(); sfx.ui(); }
    if (inp.hit('restart')) { startStage(state.stageIdx, false, state.issueIdx); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
    if (inp.hit('scores')) { sfx.ui(); openLeaderboard('pause', state.issueIdx + 1); }
  } else if (state.scene === 'gameover') {
    if (inp.hit('start') || inp.hit('ollie')) { state.lives = 3; startStage(state.stageIdx, false, state.issueIdx); }
    if (inp.hit('issues') || inp.hit('select')) { state.scene = 'issues'; sfx.ui(); }
    if (inp.hit('scores')) { sfx.ui(); openLeaderboard('gameover', state.issueIdx + 1); }
  } else if (state.scene === 'complete') {
    if (inp.hit('scores')) { sfx.ui(); openLeaderboard('complete', state.issueIdx + 1); return; }
    if (inp.hit('start') || inp.hit('ollie') || inp.hit('issues')) {
      if (state.issueIdx < PLAYABLE_LEVEL_COUNT - 1) state.issueIdx++;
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

  const subTxt = roundMode ? 'LEVELS 1-4 PLAYABLE' : 'LEVELS 1-4 - PRISM CORE TO CAPTAIN GLITCH';
  drawTextShadow(ctx, subTxt, Math.round(W / 2), 86, PAL.cyan, '#07060d', 1, 'center');
  ctx.fillStyle = 'rgba(7,6,13,0.88)';
  ctx.fillRect(140, 102, 200, 18);
  ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
  ctx.strokeRect(140, 102, 200, 18);
  drawTextShadow(ctx, 'PRISM FRAGMENT LEDGER: ' + state.fragments + ' / 8', Math.round(W / 2), 107, PAL.yellow, '#07060d', 1, 'center');

  I1.drawPrismCore(ctx, state.tick * 0.14, 52, 134, 1);
  if (I4) I4.drawCaptainGlitch(ctx, 'idle', state.tick * 0.12, W - 52, 148, true, 1.1);
  else if (I3) I3.drawTimberTerror(ctx, 'idle', state.tick * 0.1, W - 52, 152, false, 0.72);
  else if (I2) I2.drawReaper(ctx, 'idle', state.tick * 0.12, W - 50, 146, true, 1);

  drawTextShadow(ctx, 'SELECT SKATER (LEFT / RIGHT)', Math.round(W / 2), 134, PAL.white, '#07060d', 1, 'center');
  ROSTER.forEach((ch, idx) => {
    const locked = idx === 3 && !state.stardustUnlocked;
    const cw = roundMode ? 64 : 106;
    const bx = roundMode ? 106 + idx * 68 : 16 + idx * 114, by = 150;
    const chh = roundMode ? 64 : 74;
    const sel = idx === state.charIdx;
    ctx.fillStyle = sel ? 'rgba(34,20,66,0.95)' : 'rgba(12,8,24,0.82)';
    ctx.fillRect(bx, by, cw, chh);
    ctx.strokeStyle = sel ? ch.accent : (locked ? '#281d44' : '#3a2a66');
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(bx, by, cw, chh);
    const sh = ART.sheets[ch.id];
    if (sh) {
      ctx.save();
      if (locked) ctx.globalAlpha = 0.35;
      drawFrame(ctx, sh, sel ? 'skate' : 'idle', bx + Math.round(cw / 2) - 24, by + 4, false, state.tick / 8);
      ctx.restore();
    }
    const lbl = locked ? (roundMode ? 'L4 LOCK' : 'L4 UNLOCK') : (roundMode && ch.name === 'DEAD SHIFT' ? 'D.SHIFT' : ch.name);
    drawTextShadow(ctx, lbl, bx + Math.round(cw / 2), by + (roundMode ? 52 : 56), sel ? ch.accent : (locked ? '#7a6aa0' : PAL.white), '#07060d', 1, 'center');
  });
  const activeCh = currentChar();
  drawTextShadow(ctx, activeCh.role, Math.round((W - textWidth(activeCh.role)) / 2), roundMode ? 220 : 232, activeCh.accent, 1);

  const drawBtn = (x, y, w, label, color) => {
    ctx.fillStyle = 'rgba(7,6,13,0.92)';
    ctx.fillRect(x, y, w, 26);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 26);
    drawTextShadow(ctx, label, x + Math.round((w - textWidth(label)) / 2), y + 9, color, 1);
  };
  if (roundMode) {
    const rb = (x, y, w, label, color) => {
      ctx.fillStyle = 'rgba(7,6,13,0.92)';
      ctx.fillRect(x, y, w, 16);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, 16);
      drawTextShadow(ctx, label, x + Math.round(w / 2), y + 5, color, '#07060d', 1, 'center');
    };
    rb(144, 234, 192, 'ENTER: PLAY LEVEL ' + (state.issueIdx + 1), PAL.lime);
    rb(144, 253, 92, 'L: LEVELS', PAL.cyan);
    rb(244, 253, 92, 'H: SCORES', PAL.yellow);
    rb(164, 272, 152, 'G: ART PACK', PAL.magenta);
    drawTextShadow(ctx, 'V: ROUND - M: ' + (isMuted() ? 'MUTED' : 'AUDIO ON'), Math.round(W / 2), 293, '#8f7fd0', '#07060d', 1, 'center');
    return;
  }
  drawBtn(18, 252, 134, 'ENTER: PLAY L' + (state.issueIdx + 1), PAL.lime);
  drawBtn(158, 252, 94, 'L: LEVELS', PAL.cyan);
  drawBtn(258, 252, 94, 'H: SCORES', PAL.yellow);
  drawBtn(358, 252, 104, 'G: ART PACK', PAL.magenta);

  const totalLoaded = I1.loadedCount + (I2 ? I2.loadedCount : 0) + (I3 ? I3.loadedCount : 0) + (I4 ? I4.loadedCount : 0);
  const totalCount = I1.totalCount + (I2 ? I2.totalCount : 0) + (I3 ? I3.totalCount : 0) + (I4 ? I4.totalCount : 0);
  drawTextShadow(ctx, totalLoaded + '/' + totalCount + ' ASSETS LOADED - V: ROUND MODE - M: ' + (isMuted() ? 'MUTED' : 'AUDIO ON'), Math.round(W / 2), 292, '#8f7fd0', '#07060d', 1, 'center');
}

function drawRoundLevels() {
  const cx = Math.round(W / 2);
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'LEVEL SELECT - FRAG ' + state.fragments + '/8', cx, 32, PAL.lime, '#07060d', 1, 'center');

  // Clickable L1 / L2 / L3 / L4 pills (inside x 116..364)
  [0, 1, 2, 3].forEach((idx) => {
    const iss = CAMPAIGN_ISSUES[idx];
    const sel = state.issueIdx === idx;
    const px = 116 + idx * 62;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0e0a1a';
    ctx.fillRect(px, 46, 58, 16);
    ctx.strokeStyle = sel ? iss.accent : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(px, 46, 58, 16);
    drawTextShadow(ctx, 'L' + (idx + 1), px + 29, 51, sel ? iss.accent : '#9e8fd8', '#07060d', 1, 'center');
  });

  const G = ROUND_LEVEL_CARDS;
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
    drawTextShadow(ctx, st.id + '  KEY ' + (i + 1), mx, sy + 5, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    drawTextShadow(ctx, shortMode, mx, sy + 19, st.drained ? PAL.magenta : PAL.cyan, '#07060d', 1, 'center');
    drawTextShadow(ctx, st.shortLabel, mx, sy + 33, PAL.white, '#07060d', 1, 'center');
  });

  // Best score & Level 4 Coming Next
  const best = getBestScore(state.issueIdx);
  drawTextShadow(ctx, iss.code + ' BEST: ' + String(best).padStart(6, '0'), cx, 174, PAL.yellow, '#07060d', 1, 'center');

  const rw = 226, rx = cx - Math.round(rw / 2), iy = 190;
  ctx.fillStyle = '#0e0a1a';
  ctx.fillRect(rx, iy, rw, 22);
  ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
  ctx.strokeRect(rx, iy, rw, 22);
  drawTextShadow(ctx, 'L5: KING SPORE', rx + 6, iy + 7, PAL.magenta, 1);
  drawTextShadow(ctx, 'COMING SOON', rx + rw - 6 - textWidth('COMING SOON'), iy + 7, '#7a6aa0', 1);

  drawTextShadow(ctx, 'UP/DN: LEVEL - 1-4: STAGE', cx, 226, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'H: SCORES - G: ART - ESC: TITLE', cx, 240, PAL.cyan, '#07060d', 1, 'center');
}

function drawIssues() {
  if (roundMode) { drawRoundLevels(); return; }
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'SK8 SPL@ - CAMPAIGN LEVEL SELECT', Math.round(W / 2), 10, PAL.lime, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'FRAGMENT LEDGER: ' + state.fragments + ' / 8', Math.round(W / 2), 23, PAL.yellow, '#07060d', 1, 'center');

  // Level 1–4 Selectable Tabs
  const tabShort = ['PRISM', 'REAPER', 'TIMBER', 'GLITCH'];
  [0, 1, 2, 3].forEach((idx) => {
    const iss = CAMPAIGN_ISSUES[idx];
    const sel = state.issueIdx === idx;
    const tx = 14 + idx * 114;
    ctx.fillStyle = sel ? '#241545' : '#0e0a1a';
    ctx.fillRect(tx, 39, 109, 24);
    ctx.strokeStyle = sel ? iss.accent : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(tx, 39, 109, 24);
    drawTextShadow(ctx, 'L' + (idx + 1) + ': ' + tabShort[idx], tx + 6, 47, sel ? iss.accent : '#9e8fd8', 1);
  });

  // Active Playable Level Card
  const iss = currentIssue();
  const best = getBestScore(state.issueIdx);
  ctx.fillStyle = '#140e2a';
  ctx.fillRect(14, 70, W - 28, 108);
  ctx.strokeStyle = iss.accent; ctx.lineWidth = 2;
  ctx.strokeRect(14, 70, W - 28, 108);
  drawTextShadow(ctx, iss.code + ': ' + iss.title, 22, 78, iss.accent, 1);
  const rightMeta = 'BEST:' + String(best).padStart(6, '0') + '  ' + iss.fragmentLabel;
  drawTextShadow(ctx, rightMeta, W - 22 - textWidth(rightMeta), 78, PAL.yellow, 1);

  iss.stages.forEach((st, i) => {
    const sx = 22 + i * 110, sy = 96;
    const sel = i === state.stageIdx;
    ctx.fillStyle = sel ? '#2a1a4e' : '#0d091c';
    ctx.fillRect(sx, sy, 104, 72);
    ctx.strokeStyle = sel ? PAL.yellow : (st.drained ? PAL.magenta : PAL.cyan);
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(sx, sy, 104, 72);
    drawTextShadow(ctx, st.id, sx + 8, sy + 8, sel ? PAL.yellow : PAL.white, 1);
    const shortMode = st.mode.replace('MODE_', '').replace(/_/g, ' ');
    drawTextShadow(ctx, shortMode, sx + 8, sy + 24, st.drained ? PAL.magenta : PAL.cyan, 1);
    drawTextShadow(ctx, st.shortLabel, sx + 8, sy + 40, PAL.white, 1);
    drawTextShadow(ctx, 'KEY ' + (i + 1), sx + 8, sy + 56, PAL.lime, 1);
  });

  // Level 5 — Coming Soon Teaser Card
  const iy = 194;
  ctx.fillStyle = '#0e0a1a';
  ctx.fillRect(14, iy, W - 28, 46);
  ctx.strokeStyle = '#3a2a66'; ctx.lineWidth = 1;
  ctx.strokeRect(14, iy, W - 28, 46);
  drawTextShadow(ctx, 'LEVEL 5: MUSHROOM MAYHEM - KING SPORE', 24, iy + 9, PAL.magenta, 1);
  drawTextShadow(ctx, 'WORLD 04 - FIVE FRAGMENTS TO GO', 24, iy + 25, '#8f7fd0', 1);
  drawTextShadow(ctx, 'COMING SOON', W - 102, iy + 18, '#7a6aa0', 1);

  drawTextShadow(ctx, 'UP/DN: LEVEL - 1-4: STAGE - H: SCORES - G: ART - ESC: TITLE', Math.round(W / 2), 292, PAL.cyan, '#07060d', 1, 'center');
}

function drawGallery() {
  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);
  const cur = GALLERY_ITEMS[state.galleryIdx % GALLERY_ITEMS.length];
  const img = cur.pack === 4 ? (I4 && I4.images[cur.file]) : (cur.pack === 3 ? (I3 && I3.images[cur.file]) : (cur.pack === 2 ? (I2 && I2.images[cur.file]) : I1.images[cur.file]));
  if (img) {
    const scale = Math.min((W - 24) / img.width, (H - 58) / img.height);
    const dw = Math.round(img.width * scale), dh = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round((W - dw) / 2), Math.round(28 + (H - 58 - dh) / 2), dw, dh);
  }
  drawTextShadow(ctx, '(' + (state.galleryIdx + 1) + '/' + GALLERY_ITEMS.length + ') ' + cur.label, 14, 10, PAL.lime, 1);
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

  drawSkaterPortrait(ctx, ch, 138, 39, 1);
  drawTextShadow(ctx, 'SCORE ' + String(state.score).padStart(6, '0'), 168, 40, PAL.white, 1);
  drawTextShadow(ctx, 'LIVES ' + state.lives, 168, 52, PAL.lime, 1);
  drawTextShadow(ctx, 'STAGE ' + st.id, 262, 40, st.drained ? PAL.magenta : PAL.cyan, 1);
  drawTextShadow(ctx, modeLabel, 262, 52, PAL.yellow, 1);

  const fragTxt = 'FRAG ' + state.fragments + '/8';
  const fw = textWidth(fragTxt) + 10;
  I1.drawFragment(ctx, 2, Math.round(W / 2 - fw / 2), 68, 1);
  drawTextShadow(ctx, fragTxt, Math.round(W / 2 - fw / 2) + 10, 68, PAL.magenta, 1);

  const combo = activeMode && activeMode.getCombo ? activeMode.getCombo() : 1;
  if (combo > 1) drawTextShadow(ctx, 'x' + combo, 318, 68, PAL.yellow, 1);
}

function drawHUD() {
  if (roundMode) { drawRoundHUD(); return; }
  const st = currentStageMeta();
  const ch = currentChar();
  const best = Math.max(state.score, getBestScore(state.issueIdx));
  ctx.fillStyle = 'rgba(7,6,13,0.82)';
  ctx.fillRect(0, 0, W, 28);
  ctx.fillStyle = st.drained ? PAL.magenta : PAL.lime;
  ctx.fillRect(0, 27, W, 1);

  drawSkaterPortrait(ctx, ch, 6, 2, 1);
  drawTextShadow(ctx, 'SCORE ' + String(state.score).padStart(6, '0'), 36, 5, PAL.white, 1);
  drawTextShadow(ctx, 'BEST  ' + String(best).padStart(6, '0'), 36, 17, PAL.yellow, 1);

  drawTextShadow(ctx, 'STAGE ' + st.id + '  LIVES ' + state.lives, 160, 5, st.drained ? PAL.magenta : PAL.cyan, 1);
  drawTextShadow(ctx, st.mode.replace('MODE_', '').replace(/_/g, ' '), 160, 17, PAL.lime, 1);

  const combo = activeMode && activeMode.getCombo ? activeMode.getCombo() : 1;
  if (combo > 1) {
    drawTextShadow(ctx, 'x' + combo, 332, 10, PAL.yellow, 1);
  }

  I1.drawFragment(ctx, 2, 382, 14, 1);
  drawTextShadow(ctx, 'FRAG ' + state.fragments + '/8', 392, 10, PAL.magenta, 1);
}

function drawOverlay(title, line1, line2, color = PAL.yellow, line3 = '') {
  ctx.fillStyle = 'rgba(7,6,13,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#140e2a';
  ctx.fillRect(68, 92, W - 136, 126);
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.strokeRect(68, 92, W - 136, 126);
  drawTextShadow(ctx, title, Math.round(W / 2), 108, color, '#07060d', 2, 'center');
  drawTextShadow(ctx, line1, Math.round((W - textWidth(line1)) / 2), 146, PAL.white, 1);
  drawTextShadow(ctx, line2, Math.round((W - textWidth(line2)) / 2), 168, PAL.cyan, 1);
  if (line3) drawTextShadow(ctx, line3, Math.round((W - textWidth(line3)) / 2), 190, PAL.yellow, 1);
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
  else if (state.scene === 'leaderboard') drawLeaderboardScreen(ctx, state.lbState, state.tick);
  else if (state.scene === 'initials') {
    if (activeMode) activeMode.draw(ctx, ART, I1, I2, I3, I4);
    if (activeInitials) activeInitials.draw(ctx);
  } else if (state.scene === 'gallery') drawGallery();
  else if (state.scene === 'cutscene') { if (activeCutscene) activeCutscene.draw(ctx, I1, I2, I3, I4); }
  else if (state.scene === 'play' || state.scene === 'pause' || state.scene === 'gameover') {
    if (activeMode) activeMode.draw(ctx, ART, I1, I2, I3, I4);
    drawHUD();
    if (state.scene === 'pause') drawOverlay('PAUSED', 'ENTER: RESUME - R: RESTART STAGE', 'L: LEVEL SELECT - H: HIGH SCORES', PAL.cyan);
    if (state.scene === 'gameover') drawOverlay('WIPEOUT!', 'FINAL SCORE: ' + state.score, 'ENTER: RETRY STAGE - L: LEVEL SELECT', PAL.magenta, 'H: HIGH SCORE LEADERBOARD');
  } else if (state.scene === 'complete') {
    const maskRoundClearBanners = () => {
      if (!roundMode) return;
      ctx.fillStyle = '#07060d';
      ctx.fillRect(0, 0, W, 58);
      ctx.fillRect(0, 232, W, 88);
    };
    if (state.issueIdx === 3) {
      // Landscape LEVEL 4 CLEAR must not show the post-clear cutscene or its baked
      // dialogue box (that art still says ISSUE). Round already masks those banners.
      if (roundMode) {
        const sc = I4 && I4.images['scene_l4_03_captain_glitch_1200.png'];
        if (sc) ctx.drawImage(sc, 0, 0);
        maskRoundClearBanners();
      } else {
        ctx.fillStyle = '#07060d';
        ctx.fillRect(0, 0, W, H);
      }
      drawOverlay('LEVEL 4 CLEAR!', 'SCORE: ' + state.score + ' - FRAGMENTS: ' + state.fragments + ' / 8', 'STARDUST UNLOCKED! NEXT: LEVEL 5 SOON', PAL.cyan, 'ENTER: LEVEL SELECT - H: HIGH SCORES');
    } else if (state.issueIdx === 2) {
      const sc = I3 && I3.images['scene_l3_03_camp_restored.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      maskRoundClearBanners();
      drawOverlay('LEVEL 3 CLEAR!', 'SCORE: ' + state.score + ' - FRAGMENTS: ' + state.fragments + ' / 8', 'NEXT UP: LEVEL 4 - CAPTAIN GLITCH', PAL.orange, 'ENTER: LEVEL SELECT - H: HIGH SCORES');
    } else if (state.issueIdx === 1) {
      const sc = I2 && I2.images['scene_l2_03_midnight_restored.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      maskRoundClearBanners();
      drawOverlay('LEVEL 2 CLEAR!', 'SCORE: ' + state.score + ' - FRAGMENTS: ' + state.fragments + ' / 8', 'NEXT UP: LEVEL 3 - TIMBER TERROR', PAL.magenta, 'ENTER: LEVEL SELECT - H: HIGH SCORES');
    } else {
      const sc = I1.images['scene_04_rooftop_vow.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      maskRoundClearBanners();
      drawOverlay('LEVEL 1 CLEAR!', 'SCORE: ' + state.score + ' - FRAGMENTS: ' + state.fragments + ' / 8', 'NEXT UP: LEVEL 2 - THE GRIND REAPER', PAL.lime, 'ENTER: LEVEL SELECT - H: HIGH SCORES');
    }
  }
  present();
}

/* ------------------------------------------------------------------ BOOT */
async function boot() {
  fitViewport();
  getLeaderboard(); // Initialize persistent seed leaderboard
  const [phyRes, artRes, i1Res, i2Res, i3Res, i4Res] = await Promise.all([
    fetch('./data/physics.json', { cache: 'no-cache' }).then((r) => r.json()),
    loadSprites(['./art/', '../art/', 'art/']),
    loadIssue1Assets('./art_issue1/'),
    loadIssue2Assets('./art_issue2/'),
    loadIssue3Assets('./art_issue3/'),
    loadIssue4Assets('./art_issue4/'),
  ]);
  PHY = phyRes;
  ART = artRes;
  I1 = i1Res;
  I2 = i2Res;
  I3 = i3Res;
  I4 = i4Res;
  if (I4 && I4.stardustSheet) ART.sheets.stardust = I4.stardustSheet;

  const selectLevelFn = (idx) => { state.issueIdx = Math.max(0, Math.min(PLAYABLE_LEVEL_COUNT - 1, Number(idx) || 0)); };

  window.__SK8_DEBUG = {
    getState: () => ({
      scene: state.scene,
      char: currentChar().id,
      issueIdx: state.issueIdx,
      levelIdx: state.issueIdx,
      issueCode: currentIssue().code,
      levelCode: currentIssue().code,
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
      issue3Loaded: I3.loadedCount,
      issue3Total: I3.totalCount,
      issue3Failed: I3.failed,
      issue4Loaded: I4.loadedCount,
      issue4Total: I4.totalCount,
      issue4Failed: I4.failed,
      totalAssetsLoaded: I1.loadedCount + I2.loadedCount + I3.loadedCount + I4.loadedCount,
      totalAssetsCount: I1.totalCount + I2.totalCount + I3.totalCount + I4.totalCount,
      stardustUnlocked: state.stardustUnlocked,
      roundMode,
      leaderboardTab: state.lbState.tabIdx,
      cutscene: state.scene === 'cutscene' && activeCutscene && activeCutscene.getBeatState ? activeCutscene.getBeatState() : null,
      boss: activeMode && activeMode.getBossState ? activeMode.getBossState() : null,
    }),
    selectIssue: selectLevelFn,
    selectLevel: selectLevelFn,
    selectChar: (idx) => {
      const i = Math.max(0, Math.min(ROSTER.length - 1, Number(idx) || 0));
      if (i === 3) unlockStardust();
      state.charIdx = i;
    },
    unlockStardust: () => unlockStardust(),
    jumpStage: (idxOrId, issueIdx) => {
      state.lives = 3;
      if (typeof idxOrId === 'string' && /^[1-4]-[1-4]$/.test(idxOrId)) {
        const [iss, st] = idxOrId.split('-').map(Number);
        startStage(st - 1, false, iss - 1);
      } else {
        startStage(Number(idxOrId) || 0, false, issueIdx != null ? Number(issueIdx) : state.issueIdx);
      }
    },
    openIssues: (issueIdx) => {
      sfx.grindStop();
      if (issueIdx != null) selectLevelFn(issueIdx);
      state.scene = 'issues';
    },
    openLevels: (levelIdx) => {
      sfx.grindStop();
      if (levelIdx != null) selectLevelFn(levelIdx);
      state.scene = 'issues';
    },
    openLeaderboard: (tabIdx = 0) => openLeaderboard(state.scene === 'leaderboard' ? state.lbState.returnScene : state.scene, tabIdx),
    submitScore: (levelIdx, initials, score, skater) => submitScore(levelIdx, initials, score, skater || currentChar().name),
    getLeaderboard: () => getLeaderboard(),
    openInitialsEntry: (levelIdx = state.issueIdx, score = 14500) => {
      state.issueIdx = Math.max(0, Math.min(PLAYABLE_LEVEL_COUNT - 1, Number(levelIdx) || 0));
      state.score = Number(score) || 14500;
      openInitialsFlow('complete');
    },
    openGallery: (idx = 0) => {
      sfx.grindStop();
      state.galleryIdx = idx;
      state.galleryReturn = state.scene === 'title' ? 'title' : (state.scene === 'gallery' ? state.galleryReturn : 'issues');
      state.scene = 'gallery';
    },
    playCutscene: (kind) => {
      sfx.grindStop();
      cgGameplayStop();
      state.scene = 'cutscene';
      activeCutscene = createCutscene(kind, () => { state.scene = 'issues'; });
    },
    getCutsceneState: () => (activeCutscene && activeCutscene.getBeatState ? activeCutscene.getBeatState() : null),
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
