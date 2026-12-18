// Sk8 Spl@ — 5-level arcade campaign (modular: data/levels.json lists every level). Fixed 60 Hz logic, 480x320 native canvas.
import { loadSprites, drawFrame, drawFrameScaled, framesOf, PAL } from './sprites.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawText, drawTextShadow, textWidth } from './font.js';

const W = 480, H = 320, TS = 16;
const screen = document.getElementById('game');     // visible canvas (480x320, or 466x466 in round mode)
const sctx = screen.getContext('2d');
const canvas = document.createElement('canvas');    // 480x320 game buffer; everything is drawn here, then presented
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
sctx.imageSmoothingEnabled = false;
let roundMode = false;
const ROUND = 466;

/* ----------------------------------------------------------------- INPUT */
const keys = {};          // held
const pressed = {};       // pressed this frame
const touch = {};         // on-screen bezel buttons held
const touchPressed = {};
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'ollie', KeyW: 'ollie', Space: 'ollie', KeyZ: 'ollie', Enter: 'start',
  KeyX: 'splat', ShiftLeft: 'splat', ShiftRight: 'splat', KeyK: 'splat',
  KeyP: 'pause', Escape: 'pause', Tab: 'select', Backspace: 'select', KeyR: 'restart', KeyM: 'mute',
};
const typedQueue = [];   // raw typing for the arcade name entry
window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (state.scene === 'enter') {
    typedQueue.push({ code: e.code, key: e.key });
    if (e.code !== 'F5' && e.code !== 'F12' && !e.ctrlKey && !e.metaKey) e.preventDefault();
    return;
  }
  if (e.code === 'KeyH') { e.preventDefault(); if (!e.repeat) pressed.hiscores = true; return; }
  if (e.code === 'KeyV') { e.preventDefault(); if (!e.repeat) toggleScreenMode(); return; }
  if (e.code === 'KeyL') { e.preventDefault(); if (!e.repeat) pressed.levels = true; return; }
  if (/^Digit[1-9]$/.test(e.code)) { if (!e.repeat) pressed['digit' + e.code.slice(5)] = true; }
  const a = KEYMAP[e.code];
  if (!a) return;
  e.preventDefault();
  if (e.repeat) return;
  keys[a] = true; pressed[a] = true;
  if (e.code === 'Enter') { keys.start = true; pressed.start = true; }
  if (a === 'ollie' && (e.code === 'ArrowUp' || e.code === 'KeyW')) { keys.up = true; pressed.up = true; }
});
window.addEventListener('keyup', (e) => {
  const a = KEYMAP[e.code];
  if (!a) return;
  keys[a] = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
});
window.addEventListener('pointerdown', unlockAudio);
const held = (a) => !!(keys[a] || touch[a]);
const hit = (a) => !!(pressed[a] || touchPressed[a]);
function anyHit(...as) { return as.some(hit); }
function endFrameInput() { for (const k in pressed) pressed[k] = false; for (const k in touchPressed) touchPressed[k] = false; clickQueue.length = 0; }

/* ------------------------------------------------------------ DATA LOAD */
async function loadJSON(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error('load failed ' + u); return r.json(); }

let PHY, LEVEL, SPR, ART;
const state = {
  scene: 'title', sel: 0, frame: 0, sceneT: 0,
  score: 0, tokens: 0, lives: 3, time: 300, timeFrames: 0,
  muted: false,
  levelIdx: 0,
  level: 0,
  campaignStart: 0,
};
const CHARS = ['squatch', 'dead_shift', 'alien'];

/* ------------------------------------------------------------- LEVEL */
const L = { w: 0, h: 0, tiles: [], rails: [], legend: {}, railLegend: {}, pxW: 0 };
function parseLevel(lv) {
  L.w = lv.width; L.h = lv.height; L.pxW = lv.width * TS;
  L.legend = lv.tileLegend; L.railLegend = lv.railLegend;
  L.tiles = lv.layers.tiles.map((r) => r.split(''));
  L.rails = lv.layers.rails.map((r) => r.split(''));
  L.blocks = {};
  (lv.layers.blocks || []).forEach((b) => { L.blocks[b.x + ',' + b.y] = b.contains; });
}
const tileCh = (tx, ty) => (tx < 0 || tx >= L.w) ? 'X' : (ty < 0 || ty >= L.h) ? '.' : L.tiles[ty][tx];
const tileDef = (tx, ty) => L.legend[tileCh(tx, ty)] || L.legend['.'];
const isSolid = (tx, ty) => !!tileDef(tx, ty).solid;
const railY = () => (SPR && SPR.tiles && SPR.tiles.railY != null ? SPR.tiles.railY : 6);
function railAt(tx, ty) { if (tx < 0 || tx >= L.w || ty < 0 || ty >= L.h) return '.'; return L.rails[ty][tx]; }
// ramp surface height (px above tile bottom) for riseRight ramp; returns null if not ramp
function rampInfo(tx, ty) {
  const d = tileDef(tx, ty);
  if (!d.ramp) return null;
  // find run of ramp tiles
  let x0 = tx, x1 = tx;
  while (tileDef(x0 - 1, ty).ramp === d.ramp) x0--;
  while (tileDef(x1 + 1, ty).ramp === d.ramp) x1++;
  return { dir: d.ramp, x0, x1 };
}
function rampSurfaceY(wx, ty, info) {
  const runW = (info.x1 - info.x0 + 1) * TS;
  const bottom = (ty + 1) * TS;
  if (info.dir === 'riseRight') {
    const t = Math.max(0, Math.min(1, (wx - info.x0 * TS) / runW));
    return bottom - t * TS;
  }
  const t = Math.max(0, Math.min(1, (info.x1 * TS + TS - wx) / runW));
  return bottom - t * TS;
}

/* ------------------------------------------------------------ ENTITIES */
let player, enemies, pickups, projectiles, particles, decals, popups, bumps, checkpoint, portal;
let cam = { x: 0 };
let combo = { n: 0, timer: 0 };
let world;

function resetWorld(full) {
  const lv = LEVEL;
  parseLevel(lv);
  const sp = lv.spawn;
  enemies = lv.layers.entities.filter((e) => e.type !== 'checkpoint').map((e) => makeEnemy(e));
  resetBoss(lv);
  const cp = lv.layers.entities.find((e) => e.type === 'checkpoint');
  checkpoint = cp ? { x: cp.x * TS, y: (cp.y + 1) * TS, on: false } : null;
  portal = { x: lv.layers.portal.x * TS, y: (lv.layers.portal.y + 1) * TS };
  pickups = lv.layers.pickups.map((p) => ({ type: p.type, x: p.x * TS, y: p.y * TS, got: false, bob: Math.random() * 6 }));
  projectiles = []; particles = []; decals = []; popups = []; bumps = [];
  combo = { n: 0, timer: 0 };
  const rx = world && world.respawn && !full ? world.respawn : null;
  world = { respawn: rx, shake: 0, flash: 0, finishT: 0 };
  if (full) { state.score = 0; state.tokens = 0; state.lives = PHY.player.startLives; state.time = lv.timeLimit; }
  makePlayer(rx ? rx.x : sp.x * TS, rx ? rx.y : (sp.y + 1) * TS);
  cam.x = Math.max(0, Math.min(L.pxW - W, player.x - PHY.camera.leadX));
}

function makePlayer(x, feetY) {
  const c = PHY.characters[CHARS[state.sel]];
  player = {
    x, y: feetY - PHY.player.hitboxHeight, w: PHY.player.hitboxWidth, h: PHY.player.hitboxHeight,
    vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, buffer: 0, jumping: false, holdT: 0,
    grind: null, grindScoreT: 0, anim: 0, throwCd: 0, throwPose: 0, invuln: 90, mega: false,
    dead: false, deadT: 0, stats: c, ramp: null, wasRamp: null, skidT: 0, won: false, winT: 0, crouch: false,
  };
}

function makeEnemy(e) {
  const base = { type: e.type, x: e.x * TS - 4, y: (e.y + 1) * TS - 20, w: 20, h: 20, vx: 0, vy: 0, dir: -1, t: Math.floor(Math.random() * 60), dead: false, splatT: 0, home: e.x * TS, onGround: false };
  if (e.type === 'cone_creep') base.vx = -0.5;
  if (e.type === 'slime_hop') { base.vx = 0; }
  if (e.type === 'patrol_drone') { base.y = e.y * TS; base.vy = 0; base.vx = -0.7; base.baseY = base.y; }
  const spd = (LEVEL && LEVEL.enemySpeed) || 1;
  base.vx *= spd; base.speedScale = spd;
  return base;
}

/* ---------------------------------------------------------- PARTICLES */
function burst(x, y, colors, n = 14, spd = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = Math.random() * spd + 0.5;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 20 + Math.random() * 20, c: colors[i % colors.length], g: 0.15, sz: Math.random() < 0.3 ? 2 : 1 });
  }
}
function popup(x, y, text, c = PAL.yellow) { popups.push({ x, y, text, c, life: 50 }); }
function addDecal(x, y) {
  // snap to surface below
  let ty = Math.floor(y / TS);
  for (let k = 0; k < 4; k++) { if (isSolid(Math.floor(x / TS), ty)) break; if (tileDef(Math.floor(x / TS), ty).ramp) break; ty++; }
  decals.push({ x, y: ty * TS, c: [PAL.magenta, PAL.lime, PAL.cyan, PAL.orange][decals.length % 4], v: decals.length % 3 });
  if (decals.length > 80) decals.shift();
}
function addCombo(x, y, base) {
  combo.n = Math.min(PHY.combo.maxMultiplier, combo.n + 1);
  combo.timer = PHY.combo.windowFrames;
  const pts = base * combo.n;
  state.score += pts;
  popup(x, y, combo.n > 1 ? pts + ' x' + combo.n : String(pts), combo.n > 1 ? PAL.magenta : PAL.yellow);
}

/* --------------------------------------------------------- COLLISION */
function rectTiles(x, y, w, h, fn) {
  const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 1) / TS);
  const y0 = Math.floor(y / TS), y1 = Math.ceil((y + h) / TS) - 1; // include sub-pixel overlaps at the feet
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (fn(tx, ty)) return { tx, ty };
  return null;
}

function moveActor(a, opts = {}) {
  // horizontal
  a.x += a.vx;
  let hitWall = 0;
  const hw = rectTiles(a.x, a.y + 1, a.w, a.h - 2, (tx, ty) => isSolid(tx, ty));
  if (hw) {
    if (a.vx > 0) { a.x = hw.tx * TS - a.w; hitWall = 1; }
    else if (a.vx < 0) { a.x = (hw.tx + 1) * TS; hitWall = -1; }
    else { a.x = hw.tx * TS - a.w; hitWall = 1; }
  }
  if (a.x < 0) { a.x = 0; hitWall = -1; }
  // vertical
  const prevBottom = a.y + a.h;
  a.y += a.vy;
  a.onGround = false;
  a.landedOn = null;
  a.headHit = null;
  if (a.vy >= 0) {
    const bottom = a.y + a.h;
    const hs = rectTiles(a.x, a.y, a.w, a.h, (tx, ty) => isSolid(tx, ty));
    if (hs) { a.y = hs.ty * TS - a.h; a.vy = 0; a.onGround = true; a.landedOn = hs; }
    else if (opts.oneWay) {
      const ow = rectTiles(a.x, a.y, a.w, a.h, (tx, ty) => tileDef(tx, ty).oneWay && prevBottom <= ty * TS + 1 && bottom >= ty * TS);
      if (ow && !a.dropThrough) { a.y = ow.ty * TS - a.h; a.vy = 0; a.onGround = true; }
    }
  } else {
    const hs = rectTiles(a.x, a.y, a.w, a.h, (tx, ty) => isSolid(tx, ty));
    if (hs) { a.y = (hs.ty + 1) * TS; a.vy = 0; a.headHit = hs; }
  }
  return hitWall;
}

function groundBelow(a) {
  const ty = Math.floor((a.y + a.h + 1) / TS);
  const x0 = Math.floor((a.x + 2) / TS), x1 = Math.floor((a.x + a.w - 3) / TS);
  for (let tx = x0; tx <= x1; tx++) { const d = tileDef(tx, ty); if (d.solid || d.oneWay) return true; }
  return false;
}

/* ------------------------------------------------------------ UPDATE */
function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

function updatePlayer() {
  const P = player, S = P.stats, K = PHY;
  if (P.dead) {
    P.deadT++;
    P.vy = Math.min(K.maxFallSpeed, P.vy + K.gravity);
    P.y += P.vy;
    if (P.deadT > K.player.respawnDelayFrames) {
      state.lives--;
      if (state.lives <= 0) { setScene('gameover'); sfx.gameover(); }
      else { resetWorld(false); state.time = Math.max(state.time, 100); }
    }
    return;
  }
  if (P.won) { P.winT++; P.vx *= 0.9; moveActor(P, { oneWay: true }); if (P.winT === 60) sfx.win(); if (P.winT > 150) levelCleared(); return; }

  const left = held('left'), right = held('right');
  P.crouch = held('down') && P.onGround && !P.grind;

  // ---- grind
  if (P.grind) {
    const g = P.grind;
    if (left) P.face = -1; if (right) P.face = 1;
    if (right) P.vx = Math.min(S.maxSpeed * 1.15, P.vx + 0.05);
    P.vx *= K.grind.speedKeep;
    P.x += P.vx;
    const cx = P.x + P.w / 2;
    const tx = Math.floor(cx / TS);
    if (railAt(tx, g.ty) === '.' || Math.abs(P.vx) < 0.3) { P.grind = null; }
    else {
      P.y = g.ty * TS + railY() - P.h;
      P.vy = 0;
      sfx.grindTick();
      if (state.frame % 2 === 0) particles.push({ x: cx - P.face * 8, y: g.ty * TS + railY(), vx: -P.face * (1 + Math.random() * 2), vy: -Math.random() * 2, life: 12, c: Math.random() < 0.5 ? PAL.yellow : PAL.orange, g: 0.12, sz: 1 });
      P.grindScoreT++;
      if (P.grindScoreT % 10 === 0) { state.score += K.grind.scorePerFrame * 10; combo.timer = Math.max(combo.timer, 30); }
      if (hit('ollie') || hit('up')) {
        P.grind = null; P.vy = K.ollie.velocity * S.ollieScale + K.grind.ollieBoost; P.jumping = true; P.holdT = 0; P.buffer = 0;
        state.score += 150; popup(P.x, P.y - 6, '150', PAL.cyan); sfx.ollie();
      } else if (held('down')) { P.grind = null; P.y += 4; }
    }
    if (P.grind) { afterPlayerCommon(); return; }
  }

  // ---- horizontal skating
  const acc = (P.onGround ? K.skate.pushAccel : K.skate.airAccel * (CHARS[state.sel] === 'alien' && !P.onGround ? S.airControl : 1)) * S.accelScale;
  const maxS = S.maxSpeed;
  let skidding = false;
  if (P.crouch) {
    P.vx *= 1 - K.skate.crouchFriction * 2;
  } else if (left && !right) {
    if (P.onGround && P.vx > K.skate.skidSpeedThreshold) { P.vx -= K.skate.brakeDecel; skidding = true; }
    else P.vx -= acc;
    P.face = -1;
  } else if (right && !left) {
    if (P.onGround && P.vx < -K.skate.skidSpeedThreshold) { P.vx += K.skate.brakeDecel; skidding = true; }
    else P.vx += acc;
    P.face = 1;
  } else if (P.onGround) {
    const f = K.skate.groundFriction;
    if (P.vx > 0) P.vx = Math.max(0, P.vx - f); else if (P.vx < 0) P.vx = Math.min(0, P.vx + f);
  } else {
    const f = K.skate.airDrag;
    if (P.vx > 0) P.vx = Math.max(0, P.vx - f); else if (P.vx < 0) P.vx = Math.min(0, P.vx + f);
  }
  P.vx = Math.max(-maxS * 1.25, Math.min(maxS * 1.25, P.vx));
  // soft cap at max speed
  if (!P.launched) {
    if (P.vx > maxS) P.vx = Math.max(maxS, P.vx - 0.05);
    if (P.vx < -maxS) P.vx = Math.min(-maxS, P.vx + 0.05);
  }
  if (skidding) { if (state.frame % 3 === 0) particles.push({ x: P.x + P.w / 2 - Math.sign(P.vx) * 8, y: P.y + P.h - 1, vx: -Math.sign(P.vx) * 0.5, vy: -0.6 - Math.random(), life: 14, c: PAL.cyan, g: 0.02, sz: 1 }); if (P.skidT === 0) sfx.skid(); P.skidT++; } else P.skidT = 0;

  // ---- ollie input buffering
  if (hit('ollie') || hit('up')) P.buffer = K.ollie.bufferFrames;
  else if (P.buffer > 0) P.buffer--;
  if (P.onGround || P.coyote > 0) {
    if (P.buffer > 0 && !(held('down') && P.onGround && false)) {
      const spd = Math.abs(P.vx) / maxS;
      P.vy = K.ollie.velocity * S.ollieScale * (0.9 + 0.1 * spd);
      P.jumping = true; P.holdT = 0; P.buffer = 0; P.coyote = 0; P.onGround = false;
      sfx.ollie();
      for (let i = 0; i < 4; i++) particles.push({ x: P.x + P.w / 2, y: P.y + P.h, vx: (Math.random() - 0.5) * 2, vy: -Math.random(), life: 12, c: PAL.lime, g: 0.05, sz: 1 });
    }
  }

  // ---- gravity (variable jump height)
  let grav = K.gravity;
  const ollieHeld = held('ollie') || held('up');
  if (P.jumping && P.vy < 0 && ollieHeld && P.holdT < K.ollie.holdMaxFrames) { grav *= K.ollie.holdGravityScale; P.holdT++; }
  if (P.jumping && !ollieHeld && P.vy < K.ollie.releaseCutSpeed) P.vy = K.ollie.releaseCutSpeed;
  if (CHARS[state.sel] === 'alien' && !P.onGround && P.vy > 0) grav *= 0.8; // floatier
  P.vy = Math.min(K.maxFallSpeed, P.vy + grav);

  const wasGround = P.onGround;
  const prevBottom = P.y + P.h;
  P.dropThrough = held('down');
  const wall = moveActor(P, { oneWay: true });
  if (wall) { if (Math.abs(P.vx) > 0.5 && P.onGround) { /* bonk */ } P.vx = 0; }
  if (P.headHit) bumpBlock(P.headHit.tx, P.headHit.ty);

  // ---- ramps
  P.wasRamp = P.ramp; P.ramp = null;
  {
    const feetX = P.x + P.w / 2;
    const tx = Math.floor(feetX / TS);
    for (let ty = Math.floor((P.y + P.h - 6) / TS); ty <= Math.floor((P.y + P.h + 2) / TS); ty++) {
      const info = rampInfo(tx, ty);
      if (!info) continue;
      const sy = rampSurfaceY(feetX, ty, info);
      if (P.vy >= 0 && P.y + P.h >= sy - 1 && prevBottom <= sy + 6) {
        P.y = sy - P.h; P.vy = 0; P.onGround = true; P.ramp = { info, ty };
      }
      break;
    }
    // launch when leaving the high end of a ramp
    if (!P.ramp && P.wasRamp && P.onGround) {
      const { info } = P.wasRamp;
      const goingUp = (info.dir === 'riseRight' && P.vx > 0) || (info.dir === 'riseLeft' && P.vx < 0);
      if (goingUp && Math.abs(P.vx) >= K.ramp.launchSpeedThreshold) {
        P.vy = Math.max(K.ramp.maxLaunch, -Math.abs(P.vx) * K.ramp.launchFactor - 3.2);
        P.onGround = false; P.jumping = false; P.launched = 30;
        sfx.launch();
        popup(P.x, P.y - 8, 'KICK!', PAL.orange);
      }
    }
  }
  if (P.launched > 0) P.launched--;

  // landed
  if (P.onGround && !wasGround) { sfx.land(); P.jumping = false; if (combo.n > 0 && !P.stompChain) { /* combo ends on landing unless chain continues soon */ } }
  if (P.onGround || P.grind) P.coyote = K.ollie.coyoteFrames; else if (P.coyote > 0) P.coyote--;
  P.grounded = P.onGround || (!P.grind && P.vy >= 0 && groundBelow(P) && !P.ramp);

  // ---- rails: land on a rail while falling
  if (P.vy > 0 && !P.onGround && !held('down')) {
    const cx = P.x + P.w / 2;
    const bottom = P.y + P.h;
    const ty = Math.floor((bottom - 4) / TS);
    for (const t of [ty, ty + 1, ty - 1]) {
      const rc = railAt(Math.floor(cx / TS), t);
      if (rc === '.') continue;
      const ry = t * TS + railY();
      if (prevBottom <= ry + 2 && bottom >= ry - 1 && Math.abs(P.vx) >= K.grind.minSpeed * 0.5) {
        P.grind = { ty: t }; P.y = ry - P.h; P.vy = 0; P.jumping = false; P.grindScoreT = 0;
        if (Math.abs(P.vx) < K.grind.minSpeed) P.vx = P.face * K.grind.minSpeed;
        popup(P.x, P.y - 8, 'GRIND!', PAL.magenta);
        break;
      }
    }
  }

  afterPlayerCommon();
}

function afterPlayerCommon() {
  const P = player;
  if (P.throwCd > 0) P.throwCd--;
  if (P.throwPose > 0) P.throwPose--;
  if (P.invuln > 0) P.invuln--;
  // throw
  if ((hit('splat')) && P.throwCd === 0) {
    const cd = Math.round((P.mega ? PHY.splatThrow.megaCooldownFrames : PHY.splatThrow.cooldownFrames) * P.stats.throwCooldownScale);
    const maxA = P.mega ? PHY.splatThrow.megaMaxActive : PHY.splatThrow.maxActive;
    if (projectiles.filter((p) => !p.dead).length < maxA) {
      P.throwCd = cd; P.throwPose = 10;
      const mk = (vy) => projectiles.push({ x: P.x + (P.face > 0 ? P.w : -6), y: P.y + 10, w: 6, h: 6, vx: P.face * (PHY.splatThrow.speedX + Math.abs(P.vx) * 0.3), vy: PHY.splatThrow.speedY + vy + Math.min(0, P.vy * 0.3), life: PHY.splatThrow.lifeFrames, mega: P.mega, dead: false, t: 0 });
      mk(0);
      if (P.mega) { mk(-1.8); }
      sfx.throw();
    }
  }
  // hazards under feet / body
  const hz = rectTiles(P.x + 2, P.y + 4, P.w - 4, P.h - 4, (tx, ty) => tileDef(tx, ty).hazard);
  if (hz) {
    const d = tileDef(hz.tx, hz.ty);
    if (d.name === 'acid') killPlayer();
    else hurtPlayer();
  }
  if (P.y > L.h * TS + 16) killPlayer();
  // pickups
  for (const k of pickups) {
    if (k.got) continue;
    const kb = { x: k.x, y: k.y + Math.round(Math.sin((state.frame + k.bob * 10) / 12) * 2), w: 16, h: 16 };
    if (overlap(P, kb)) collectPickup(k);
  }
  // checkpoint
  if (checkpoint && !checkpoint.on && Math.abs(P.x + P.w / 2 - (checkpoint.x + 8)) < 12) {
    checkpoint.on = true; world.respawn = { x: checkpoint.x, y: checkpoint.y };
    state.score += PHY.scoring.checkpoint; popup(checkpoint.x, checkpoint.y - 40, 'CHECKPOINT', PAL.lime); sfx.checkpoint();
  }
  // portal
  if (!P.won && !portalLocked() && P.x + P.w > portal.x + 4 && P.x < portal.x + 28 && P.y + P.h > portal.y - 48) {
    P.won = true; P.winT = 0;
    state.score += PHY.scoring.portal + state.time * PHY.scoring.timeBonusPerSecond;
    burst(portal.x + 16, portal.y - 24, [PAL.cyan, PAL.magenta, PAL.lime, PAL.yellow], 40, 4);
  }
  // timer
  state.timeFrames++;
  if (state.timeFrames >= 60) { state.timeFrames = 0; state.time--; if (state.time <= 0) killPlayer(); }
  // anim
  P.anim += Math.abs(P.vx) * 0.12 + 0.02;
  // camera
  const target = roundMode
    ? Math.max(0, Math.min(L.pxW - W, P.x + P.w / 2 - W / 2))
    : Math.max(0, Math.min(L.pxW - W, P.x + P.w / 2 - PHY.camera.leadX - 8 + P.face * 20));
  cam.x += (target - cam.x) * PHY.camera.lerp;
  if (Math.abs(target - cam.x) < 0.5) cam.x = target;
}

function collectPickup(k) {
  k.got = true;
  if (k.type === 'mega_drip') {
    player.mega = true; state.score += PHY.scoring.megaDrip; popup(k.x, k.y, 'MEGA DRIP!', PAL.lime); sfx.powerup();
    burst(k.x + 8, k.y + 8, [PAL.lime, PAL.yellow, PAL.magenta], 20, 3);
  } else {
    state.tokens++; state.score += PHY.scoring.dripToken; sfx.token();
    popup(k.x, k.y, '+100', PAL.cyan);
    burst(k.x + 8, k.y + 8, [PAL.cyan, PAL.white], 6, 2);
    if (state.tokens % 50 === 0) { state.lives++; popup(k.x, k.y - 10, '1UP', PAL.lime); }
  }
}

function bumpBlock(tx, ty) {
  const ch = tileCh(tx, ty);
  if (ch === '?') {
    L.tiles[ty][tx] = 'U';
    bumps.push({ tx, ty, t: 0 });
    const content = L.blocks[tx + ',' + ty] || 'drip_token';
    if (content === 'mega_drip' && !player.mega) {
      pickups.push({ type: 'mega_drip', x: tx * TS, y: ty * TS - 16, got: false, bob: 0, emerge: 16, vx: 0.8 });
    } else {
      state.tokens++; state.score += PHY.scoring.dripToken;
      pickups.push({ type: 'drip_token', x: tx * TS, y: ty * TS - 8, got: true, bob: 0, pop: 24 });
      popup(tx * TS, ty * TS - 16, '+100', PAL.cyan);
    }
    sfx.token();
  } else if (ch === 'B') {
    L.tiles[ty][tx] = '.';
    state.score += PHY.scoring.blockBreak;
    sfx.brk();
    world.shake = 6;
    for (const [dx, dy, vx, vy] of [[2, 2, -1.5, -4], [9, 2, 1.5, -4], [2, 9, -1.2, -2], [9, 9, 1.2, -2]])
      particles.push({ x: tx * TS + dx, y: ty * TS + dy, vx, vy, life: 50, c: PAL.magenta, g: 0.25, sz: 4, shard: true });
    burst(tx * TS + 8, ty * TS + 8, [PAL.magenta, '#ffb0f0'], 8, 2);
    // defeat enemies standing on it? skip
  } else {
    sfx.bump();
    bumps.push({ tx, ty, t: 0 });
  }
  // enemies above the block get flipped
  for (const e of enemies) {
    if (e.dead) continue;
    if (e.x + e.w > tx * TS && e.x < tx * TS + TS && Math.abs((e.y + e.h) - ty * TS) < 4) splatEnemy(e, true);
  }
}

function splatEnemy(e, bounce = false) {
  e.dead = true; e.splatT = 40;
  addCombo(e.x, e.y - 4, PHY.scoring.enemySplat);
  const cols = e.type === 'cone_creep' ? [PAL.orange, PAL.yellow, PAL.lime] : e.type === 'slime_hop' ? [PAL.magenta, '#ffb0f0', PAL.lime] : [PAL.cyan, PAL.yellow, PAL.purple];
  burst(e.x + e.w / 2, e.y + e.h / 2, cols, 22, 3.5);
  addDecal(e.x + e.w / 2, e.y + e.h);
  sfx.splat();
  world.shake = 4;
}

function hurtPlayer() {
  const P = player;
  if (P.invuln > 0 || P.dead || P.won) return;
  if (P.mega) {
    P.mega = false; P.invuln = PHY.player.hurtInvulnFrames; sfx.hurt();
    burst(P.x + 8, P.y + 14, [PAL.lime, PAL.yellow], 14, 3);
    return;
  }
  killPlayer();
}
function killPlayer() {
  const P = player;
  if (P.dead || P.won) return;
  P.dead = true; P.deadT = 0; P.vy = -6; P.vx = 0; P.grind = null;
  sfx.die();
}

function updateEnemies() {
  const P = player;
  for (const e of enemies) {
    if (e.dead) { e.splatT--; continue; }
    if (e.x > cam.x + W + 48 || e.x < cam.x - 64) continue; // sleep offscreen
    e.t++;
    if (e.type === 'patrol_drone') {
      e.x += e.vx;
      if (Math.abs(e.x - e.home) > 56) e.vx = -e.vx;
      if (isSolid(Math.floor((e.vx > 0 ? e.x + e.w : e.x) / TS), Math.floor((e.y + e.h / 2) / TS))) e.vx = -e.vx;
      e.y = e.baseY + Math.round(Math.sin(e.t / 18) * 8);
      e.dir = Math.sign(e.vx) || 1;
    } else if (e.type === 'cone_creep') {
      e.vy = Math.min(PHY.maxFallSpeed, e.vy + PHY.gravity);
      e.vx = e.dir * 0.5 * (e.speedScale || 1);
      const wall = moveActor(e);
      if (wall) e.dir = -wall;
      if (e.onGround && !groundBelow(e)) e.dir = -e.dir;
    } else if (e.type === 'slime_hop') {
      e.vy = Math.min(PHY.maxFallSpeed, e.vy + PHY.gravity);
      if (e.onGround) { e.vx = 0; if (e.t % Math.round(80 / (e.speedScale || 1)) === 0) { e.vy = -3.6; e.dir = (P.x < e.x ? -1 : 1); e.vx = e.dir * 0.8 * (e.speedScale || 1); e.hopVx = e.vx; } }
      else e.vx = e.hopVx || 0;
      const wall = moveActor(e);
      if (wall) e.hopVx = -e.hopVx;
    }
    if (e.y > L.h * TS + 32) { e.dead = true; e.splatT = 0; continue; }
    if (P.dead || P.won) continue;
    if (overlap(P, e)) {
      const prevBottom = P.y + P.h - P.vy;
      const stomp = P.vy > 0 && prevBottom <= e.y + e.h * 0.6 + 2;
      if (stomp || P.grind) {
        splatEnemy(e);
        const ollieHeld = held('ollie') || held('up');
        P.vy = ollieHeld ? PHY.ollie.stompBounceHeld : PHY.ollie.stompBounce;
        P.jumping = false; P.grind = null;
      } else hurtPlayer();
    }
  }
}

function updateProjectiles() {
  for (const p of projectiles) {
    if (p.dead) continue;
    p.t++; p.life--;
    p.vy = Math.min(PHY.maxFallSpeed, p.vy + PHY.splatThrow.gravity);
    p.x += p.vx;
    const hw = rectTiles(p.x, p.y, p.w, p.h, (tx, ty) => isSolid(tx, ty));
    if (hw) { p.dead = true; }
    p.y += p.vy;
    if (p.vy > 0) {
      const hs = rectTiles(p.x, p.y, p.w, p.h, (tx, ty) => { const d = tileDef(tx, ty); return d.solid || d.oneWay; });
      if (hs) { p.y = hs.ty * TS - p.h; p.vy = -Math.abs(p.vy) * PHY.splatThrow.bounceFactor - 0.6; sfx.bounce(); }
    } else if (p.vy < 0) {
      const hs = rectTiles(p.x, p.y, p.w, p.h, (tx, ty) => isSolid(tx, ty));
      if (hs) { p.y = (hs.ty + 1) * TS; p.vy = 0; }
    }
    // ramps bounce too
    const rtx = Math.floor((p.x + 3) / TS), rty = Math.floor((p.y + p.h) / TS);
    const ri = rampInfo(rtx, rty);
    if (ri) { const sy = rampSurfaceY(p.x + 3, rty, ri); if (p.y + p.h > sy) { p.y = sy - p.h; p.vy = -Math.abs(p.vy) * PHY.splatThrow.bounceFactor - 0.6; } }
    if (p.dead) { burst(p.x + 3, p.y + 3, [PAL.lime, '#d8ffc0'], 6, 2); continue; }
    for (const e of enemies) {
      if (e.dead) continue;
      if (overlap(p, e)) { p.dead = true; splatEnemy(e); break; }
    }
    if (p.life <= 0 || p.y > L.h * TS + 16 || p.x < cam.x - 32 || p.x > cam.x + W + 32) { if (!p.dead && p.life <= 0) burst(p.x + 3, p.y + 3, [PAL.lime], 4, 1); p.dead = true; }
  }
  projectiles = projectiles.filter((p) => !p.dead);
  for (const k of pickups) {
    if (k.emerge > 0) { k.emerge--; k.y -= 1; }
    else if (k.type === 'mega_drip' && !k.got && k.vx) {
      // walks and falls
      k.vy = Math.min(6, (k.vy || 0) + PHY.gravity);
      const a = { x: k.x, y: k.y, w: 16, h: 16, vx: k.vx, vy: k.vy };
      const wall = moveActor(a);
      if (wall) k.vx = -k.vx;
      k.x = a.x; k.y = a.y; k.vy = a.vy;
    }
    if (k.pop > 0) { k.pop--; k.y -= 1.5; }
  }
}

function updateFx() {
  for (const p of particles) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.life--; }
  particles = particles.filter((p) => p.life > 0);
  for (const p of popups) { p.y -= 0.5; p.life--; }
  popups = popups.filter((p) => p.life > 0);
  for (const b of bumps) b.t++;
  bumps = bumps.filter((b) => b.t < 10);
  if (combo.timer > 0) { combo.timer--; if (combo.timer === 0) combo.n = 0; }
  if (world.shake > 0) world.shake--;
}

/* ------------------------------------------------------------ RENDER */
// active skater's 3-layer parallax set (per-character backgrounds), else the shared art set
function activeBackground() {
  if (!ART) return null;
  const set = ART.bgSets && ART.bgSets[CHARS[state.sel]];
  if (set && set.length) return set;
  if (ART.bg) return ART.bg.map((img, i) => ({ img, factor: [0.0, 0.25, 0.5][i] }));
  return null;
}
function drawBackground() {
  const bgSet = activeBackground();
  if (bgSet) {
    ctx.fillStyle = PAL.void; ctx.fillRect(0, 0, W, H);
    bgSet.forEach((layer) => {
      const img = layer.img;
      const off = Math.round(cam.x * layer.factor) % W;
      const o = ((off % W) + W) % W;
      ctx.drawImage(img, -o, 0);
      if (o > 0) ctx.drawImage(img, W - o, 0);
    });
    applyLevelTint();
    return;
  }
  drawProceduralBackground();
}

function drawProceduralBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#07060d'); g.addColorStop(0.7, '#0d0820'); g.addColorStop(1, '#140a2a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars (far parallax)
  const s1 = cam.x * 0.15;
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 97 + 13) % 960) - (s1 % 960);
    const x = ((sx % 960) + 960) % 960 - 240;
    const y = (i * 53 + 7) % 200;
    if (x < -2 || x > W) continue;
    const tw = (Math.floor(state.frame / 20) + i) % 5 === 0;
    ctx.fillStyle = tw ? PAL.white : [PAL.purple, '#3a2a66', PAL.cyan, '#5a3a90'][i % 4];
    ctx.fillRect(Math.round(x), y, 1, 1);
    if (i % 17 === 0) { ctx.fillRect(Math.round(x) - 1, y, 3, 1); ctx.fillRect(Math.round(x), y - 1, 1, 3); }
  }
  // ringed planet
  {
    const px = 360 - cam.x * 0.05, py = 60;
    ctx.fillStyle = '#2a1060'; ctx.beginPath(); ctx.arc(px, py, 18, 0, 7); ctx.fill();
    ctx.fillStyle = PAL.purple; ctx.beginPath(); ctx.arc(px - 3, py - 3, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#b58cff'; ctx.fillRect(px - 9, py - 9, 4, 2);
    ctx.strokeStyle = PAL.cyan; ctx.lineWidth = 1;
    ctx.fillStyle = PAL.cyan; ctx.fillRect(px - 28, py - 1, 56, 1); ctx.fillRect(px - 24, py + 2, 48, 1);
    ctx.fillStyle = '#2a1060'; ctx.fillRect(px - 12, py - 1, 26, 3);
    ctx.fillStyle = PAL.purple; ctx.beginPath(); ctx.arc(px - 3, py + 1, 12, 0.2, 2.9); ctx.fill();
  }
  // skyline (mid parallax)
  const s2 = cam.x * 0.35;
  for (let i = 0; i < 40; i++) {
    const bw = 22 + (i * 13) % 26, bh = 40 + (i * 37) % 70;
    const x = Math.round(i * 48 - (s2 % (40 * 48)));
    const xx = ((x % (40 * 48)) + 40 * 48) % (40 * 48) - 60;
    if (xx > W || xx + bw < 0) continue;
    const top = 272 - bh;
    ctx.fillStyle = '#0e0a20'; ctx.fillRect(xx, top, bw, bh);
    ctx.fillStyle = [PAL.purple, PAL.magenta, PAL.cyan][i % 3]; ctx.fillRect(xx, top, bw, 1);
    for (let wy = top + 5; wy < 268; wy += 7) for (let wx = xx + 3; wx < xx + bw - 3; wx += 6) {
      if ((wx * 7 + wy * 3 + i) % 5 < 2) { ctx.fillStyle = (wx + wy) % 3 === 0 ? '#5a2a80' : '#1f8a8a'; ctx.fillRect(wx, wy, 2, 3); }
    }
    if (i % 6 === 2) { // neon sign
      ctx.fillStyle = PAL.magenta; ctx.fillRect(xx + 4, top + 10, bw - 8, 6); ctx.fillStyle = '#0e0a20'; ctx.fillRect(xx + 6, top + 12, bw - 12, 2);
    }
  }
  // glowing mushrooms / crystals (near parallax)
  const s3 = cam.x * 0.6;
  for (let i = 0; i < 30; i++) {
    const x = i * 110 + (i * 29) % 40;
    const xx = Math.round(((x - s3) % 3300 + 3300) % 3300) - 40;
    if (xx > W + 20 || xx < -30) continue;
    const base = 274, mh = 14 + (i % 3) * 6;
    const col = [PAL.magenta, PAL.cyan, PAL.lime][i % 3];
    ctx.fillStyle = '#1a3a2a'; ctx.fillRect(xx + 6, base - mh, 4, mh);
    ctx.fillStyle = col; ctx.fillRect(xx, base - mh - 6, 16, 6); ctx.fillRect(xx + 3, base - mh - 9, 10, 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(xx + 4, base - mh - 5, 2, 2); ctx.fillRect(xx + 10, base - mh - 4, 2, 1);
    ctx.fillStyle = col; ctx.fillRect(xx + 2, base - mh, 1, 3);
  }
  // arcade grid floor horizon glow
  ctx.fillStyle = '#1a0a30'; ctx.fillRect(0, 274, W, 46);
  applyLevelTint();
}

function tileBumpOffset(tx, ty) {
  const b = bumps.find((b) => b.tx === tx && b.ty === ty);
  if (!b) return 0;
  return -Math.round(Math.sin((b.t / 10) * Math.PI) * 4);
}

function drawTiles() {
  const t = SPR.tiles;
  const x0 = Math.floor(cam.x / TS), x1 = Math.ceil((cam.x + W) / TS);
  const tick = state.frame / 10;
  for (let ty = 0; ty < L.h; ty++) for (let tx = x0; tx <= x1; tx++) {
    const ch = L.tiles[ty][tx];
    if (ch === '.') continue;
    const sx = tx * TS - Math.round(cam.x), sy = ty * TS;
    let f = null, flip = false, tk = 0;
    switch (ch) {
      case '#': {
        const l = tileCh(tx - 1, ty) !== '#' && tileCh(tx - 1, ty) !== '/' && tileCh(tx - 1, ty) !== '\\';
        const r = tileCh(tx + 1, ty) !== '#';
        f = l ? 'ground_top_left' : r ? 'ground_top_right' : (tx % 5 === 2 ? 'neon_drip_top' : 'ground_top');
        break;
      }
      case '=': {
        const l = tileCh(tx - 1, ty) === '~' || tx === 0, r = tileCh(tx + 1, ty) === '~' || tx === L.w - 1;
        f = l ? 'ground_mid_left' : r ? 'ground_mid_right' : 'ground_fill';
        break;
      }
      case 'B': f = 'breakable_brick'; break;
      case '?': f = 'drip_block'; tk = state.frame / 10; break;
      case 'U': f = 'used_block'; break;
      case 'X': f = 'hard_block'; break;
      case '-': f = tileCh(tx - 1, ty) !== '-' ? 'neon_platform_left' : 'neon_platform'; break;
      case '^': f = 'spikes'; break;
      case '~': f = 'acid_top'; tk = (state.frame / 15) + tx * 0.5; break;
      case '/': case '\\': {
        if (t.fullSlope) { f = ch === '/' ? 'ramp_rise_right' : 'ramp_rise_left'; }
        else {
          const info = rampInfo(tx, ty);
          const i = info.dir === 'riseRight' ? tx - info.x0 : info.x1 - tx;
          f = ['ramp_rise_right_a', 'ramp_rise_right_b', 'ramp_rise_right_c'][Math.min(2, i)];
          flip = ch === '\\';
        }
        break;
      }
    }
    if (f == null) continue;
    if (ch === '~' && tileCh(tx, ty - 1) === '~') { drawFrame(ctx, t, 'acid_top', sx, sy, false, tk + 1); continue; }
    drawFrame(ctx, t, f, sx, sy + tileBumpOffset(tx, ty), flip, tk);
  }
  // rails
  for (let ty = 0; ty < L.h; ty++) for (let tx = x0; tx <= x1; tx++) {
    const rc = L.rails[ty][tx];
    if (rc === '.') continue;
    const sx = tx * TS - Math.round(cam.x);
    if (rc === '[') drawFrame(ctx, t, 'rail_post', sx, ty * TS);
    else if (rc === ']') drawFrame(ctx, t, 'rail_end', sx, ty * TS);
    else drawFrame(ctx, t, 'rail', sx, ty * TS);
  }
}

function drawDecals() {
  const fx = SPR.items_fx;
  for (const d of decals) {
    const sx = Math.round(d.x - cam.x);
    if (sx < -16 || sx > W) continue;
    drawFrame(ctx, fx, 'splat_decal_' + d.v, sx - 8, d.y - 15);
  }
}

function drawPickups() {
  const fx = SPR.items_fx;
  for (const k of pickups) {
    const sx = Math.round(k.x - cam.x);
    if (sx < -16 || sx > W) continue;
    if (k.got && !(k.pop > 0)) continue;
    const bob = k.pop > 0 || k.emerge > 0 ? 0 : Math.round(Math.sin((state.frame + k.bob * 10) / 12) * 2);
    if (k.type === 'mega_drip') drawFrame(ctx, fx, 'mega_drip_1', sx, k.y + bob, false, state.frame / 15);
    else drawFrame(ctx, fx, 'drip_token_1', sx, k.y + bob, false, state.frame / 8);
  }
}

function drawObjects() {
  const t = SPR.tiles;
  drawBoss();
  if (checkpoint) {
    const sx = Math.round(checkpoint.x - cam.x);
    const wave = Math.floor(state.frame / 10) % 2;
    if (framesOf(t, 'checkpoint_off')) {
      drawFrame(ctx, t, checkpoint.on ? 'checkpoint_on' : 'checkpoint_off', sx, checkpoint.y - 16);
    } else {
      drawFrame(ctx, SPR.items_fx, checkpoint.on ? 'checkpoint_on' : 'checkpoint_off', sx, checkpoint.y - 16);
      ctx.fillStyle = '#cfd0e8'; ctx.fillRect(sx + 3, checkpoint.y - 32, 2, 16);
      ctx.fillStyle = checkpoint.on ? PAL.lime : '#5a4a80';
      ctx.fillRect(sx + 5, checkpoint.y - 31 + wave, 9, 5); ctx.fillRect(sx + 5, checkpoint.y - 26 + wave, 6, 2);
    }
  }
  {
    const sx = Math.round(portal.x - cam.x);
    if (framesOf(t, 'portal') && t.kind === 'art') {
      // 2x3 portal built from the 16x16 portal tile
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) drawFrame(ctx, t, 'portal', sx + c * 16, portal.y - 48 + r * 16, c === 1, state.frame / 10);
    } else {
      const pulse = Math.floor(state.frame / 8) % 3;
      ctx.fillStyle = '#1a0630'; ctx.fillRect(sx + 4, portal.y - 44, 24, 44);
      ctx.fillStyle = PAL.purple; ctx.fillRect(sx, portal.y - 40, 32, 40); ctx.fillRect(sx + 4, portal.y - 46, 24, 6);
      ctx.fillStyle = PAL.magenta; ctx.fillRect(sx + 2, portal.y - 39, 28, 39); ctx.fillRect(sx + 6, portal.y - 44, 20, 5);
      ctx.fillStyle = '#12042a'; ctx.fillRect(sx + 5, portal.y - 37, 22, 37); ctx.fillRect(sx + 8, portal.y - 41, 16, 4);
      for (let i = 0; i < 6; i++) {
        const yy = portal.y - 4 - ((state.frame * 1.5 + i * 9) % 36);
        ctx.fillStyle = [PAL.cyan, PAL.lime, PAL.yellow][(i + pulse) % 3];
        ctx.fillRect(sx + 8 + ((i * 5 + Math.floor(state.frame / 6)) % 16), Math.round(yy), 2, 2);
      }
    }
    if (portalLocked()) {
      ctx.fillStyle = 'rgba(7,6,13,0.62)'; ctx.fillRect(sx - 2, portal.y - 50, 36, 52);
      drawTextShadow(ctx, 'LOCKED', sx + 16, portal.y - 58, PAL.magenta, '#07060d', 1, 'center');
    } else drawTextShadow(ctx, 'GOAL', sx + 16, portal.y - 58, PAL.cyan, '#07060d', 1, 'center');
  }
}

function drawEnemies() {
  const sh = SPR.enemies;
  for (const e of enemies) {
    const sx = Math.round(e.x - 2 - cam.x);
    if (sx < -32 || sx > W) continue;
    if (e.dead) {
      if (e.splatT > 0) drawFrame(ctx, sh, e.type + '_splat', sx, e.y + e.h - 24);
      continue;
    }
    let tk = e.t / 10;
    if (e.type === 'slime_hop') tk = e.onGround ? 0 : 1;
    drawFrame(ctx, sh, e.type, sx, e.y + e.h - 24, e.dir > 0, tk);
  }
}

function drawProjectiles() {
  const fx = SPR.items_fx;
  for (const p of projectiles) {
    const sx = Math.round(p.x - 5 - cam.x), sy = Math.round(p.y - 5);
    if (p.mega) { ctx.globalAlpha = 0.5; ctx.fillStyle = PAL.yellow; ctx.fillRect(sx + 4, sy + 4, 8, 8); ctx.globalAlpha = 1; }
    drawFrame(ctx, fx, 'splat_drop_1', sx, sy, p.vx < 0, p.t / 5);
  }
}

function animFrame(sh, name, tick) {
  let fr = framesOf(sh, name);
  if (!fr && name === 'skate') fr = framesOf(sh, 'skate_1');
  if (!fr) return 0;
  return fr[Math.floor(tick) % fr.length];
}

function playerAnim() {
  const P = player;
  if (P.dead) return ['hurt', 0];
  if (P.won) return ['win', state.frame / 15];
  if (P.grind) return ['grind', state.frame / 7];
  if (P.throwPose > 0) return ['throw', 0];
  if (!P.onGround) return P.vy < 0 ? ['ollie', 0] : ['fall', 0];
  if (P.crouch) return ['crouch', 0];
  if (P.skidT > 0) return ['skid', 0];
  if (Math.abs(P.vx) < 0.15) return ['idle', state.frame / 20];
  return ['skate', P.anim];
}

function drawPlayer() {
  const P = player;
  if (P.invuln > 0 && !P.dead && Math.floor(state.frame / 3) % 2 === 0) return;
  const sh = SPR[CHARS[state.sel]];
  // place by the sprite's own size / manifest anchor: centred on the hitbox, feet (anchor row) on the ground or rail
  const fw = sh.fw, fh = sh.fh;
  const ax = sh.anchor ? sh.anchor.x : fw / 2;
  const ay = sh.anchor ? sh.anchor.y + 1 : fh; // anchor y = lowest pixel row -> bottom edge is anchor.y + 1
  const sx = Math.round(P.x + P.w / 2 - ax - cam.x);
  const sy = Math.round(P.y + P.h - ay);
  if (P.mega) {
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(state.frame / 5);
    ctx.fillStyle = PAL.lime; ctx.fillRect(sx + Math.round(fw * 0.15), sy + Math.round(fh * 0.06), Math.round(fw * 0.7), Math.round(fh * 0.94));
    ctx.globalAlpha = 1;
  }
  const [n, tk] = playerAnim();
  drawFrame(ctx, sh, animFrame(sh, n, tk), sx, sy, P.face < 0);
}

function drawParticles() {
  for (const p of particles) {
    ctx.fillStyle = p.c;
    ctx.fillRect(Math.round(p.x - cam.x), Math.round(p.y), p.sz, p.sz);
  }
  for (const p of popups) drawTextShadow(ctx, p.text, Math.round(p.x - cam.x + 8), Math.round(p.y), p.c, '#07060d', 1, 'center');
}

/* --------------------------------------------------------------- HUD */
function dripStrip(y, color) {
  ctx.fillStyle = color;
  for (let x = 0; x < W; x += 1) {
    const d = [0, 1, 3, 5, 2, 1, 0, 2, 6, 3, 1, 0, 4, 1][Math.floor(x / 3) % 14];
    if (x % 3 !== 2) ctx.fillRect(x, y, 1, d > 0 ? d : 0);
  }
}
function drawHUD() {
  ctx.fillStyle = 'rgba(7,6,13,0.72)'; ctx.fillRect(0, 0, W, 18);
  dripStrip(18, '#1a0a30');
  const fx = SPR.items_fx;
  const who = PHY.characters[CHARS[state.sel]].name.toUpperCase();
  drawTextShadow(ctx, who, 4, 3, PAL.lime);
  drawTextShadow(ctx, 'SCORE', 70, 3, PAL.white);
  drawTextShadow(ctx, String(state.score).padStart(6, '0'), 104, 3, PAL.yellow);
  drawTextShadow(ctx, 'HI', 146, 3, PAL.white);
  drawTextShadow(ctx, String(Math.max(hiScore(), state.score)).padStart(6, '0'), 162, 3, PAL.orange);
  drawFrame(ctx, fx, 'drip_token_' + (1 + Math.floor(state.frame / 8) % 3), 204, 0);
  drawTextShadow(ctx, 'x' + String(state.tokens).padStart(2, '0'), 220, 3, PAL.cyan);
  if (combo.n > 1) drawTextShadow(ctx, 'COMBO x' + combo.n, 246, 3, PAL.magenta);
  else if (player.mega) drawTextShadow(ctx, 'MEGA', 250, 3, Math.floor(state.frame / 8) % 2 ? PAL.lime : PAL.yellow);
  drawTextShadow(ctx, 'TIME', 306, 3, PAL.white);
  drawTextShadow(ctx, String(Math.max(0, state.time)).padStart(3, '0'), 334, 3, state.time < 60 ? PAL.orange : PAL.yellow);
  drawTextShadow(ctx, 'x' + state.lives, 360, 3, PAL.white);
  for (let i = 0; i < Math.min(3, 0); i++) {}
  drawTextShadow(ctx, isMuted() ? 'MUTED' : 'LV ' + levelNo(), 440, 3, isMuted() ? PAL.orange : PAL.purple);
}

/* ------------------------------------------------------------- MENUS */
function bigLogo(cx, y, scale = 4) {
  const s = 'SK8 SPL@';
  const cols = [PAL.lime, PAL.lime, PAL.cyan, PAL.white, PAL.magenta, PAL.magenta, PAL.yellow, PAL.orange];
  const total = textWidth(s, scale);
  let x = Math.round(cx - total / 2);
  // shadow
  let i = 0;
  for (const ch of s) {
    drawText(ctx, ch, x + scale, y + scale, '#2a0a40', scale);
    x += 6 * scale;
  }
  x = Math.round(cx - total / 2);
  for (const ch of s) {
    drawText(ctx, ch, x, y, cols[i % cols.length], scale);
    x += 6 * scale; i++;
  }
  // drips under logo
  x = Math.round(cx - total / 2);
  const dripLens = [6, 2, 9, 3, 5, 12, 4, 7, 2, 10, 3, 6, 8, 2, 5, 3, 9, 4, 2, 7, 3, 5, 11, 2, 6, 4, 8, 3, 2, 5, 7, 3];
  for (let k = 0; k < Math.ceil(total / 4); k++) {
    const len = dripLens[k % dripLens.length];
    if (len < 3) continue;
    const dx = x + k * 4 + 1;
    ctx.fillStyle = cols[Math.floor(k / 5) % cols.length];
    ctx.fillRect(dx, y + 7 * scale, 2, len);
    ctx.fillRect(dx, y + 7 * scale + len, 2, 2);
  }
}

function drawTitle() {
  cam.x = (state.frame * 0.4) % (L.pxW - W);
  drawBackground();
  // ground strip
  if (activeBackground()) { ctx.fillStyle = 'rgba(7,6,13,0.7)'; ctx.fillRect(0, 290, W, 30); }
  else { ctx.fillStyle = '#120c22'; ctx.fillRect(0, 286, W, 34); ctx.fillStyle = PAL.lime; ctx.fillRect(0, 286, W, 2); }
  if (ART && ART.logo) ctx.drawImage(ART.logo, 0, 0, 192, 64, 240 - 144, 14, 288, 96);
  else bigLogo(W / 2, 22, 5);
  drawTextShadow(ctx, 'C H I P E E   O R I G I N A L S', W / 2, 78, PAL.cyan, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'WEAR THE WEIRD', W / 2, 90, PAL.magenta, '#07060d', 1, 'center');

  // character cards
  CHARS.forEach((c, i) => {
    const cx = 90 + i * 150, cy = 108, cw = 120, ch = 134;
    const sel = i === state.sel;
    ctx.fillStyle = sel ? '#1c0f38' : '#0c0918';
    ctx.fillRect(cx - cw / 2, cy, cw, ch);
    ctx.fillStyle = sel ? (Math.floor(state.frame / 10) % 2 ? PAL.lime : PAL.cyan) : '#3a2a66';
    ctx.fillRect(cx - cw / 2, cy, cw, 2); ctx.fillRect(cx - cw / 2, cy + ch - 2, cw, 2);
    ctx.fillRect(cx - cw / 2, cy, 2, ch); ctx.fillRect(cx + cw / 2 - 2, cy, 2, ch);
    // draw skater scaled 3x
    const sh = SPR[c];
    const fr = sel ? ['idle', 'skate_1', 'push', 'skate_2'][Math.floor(state.frame / 8) % 4] : 'idle';
    const bob = sel ? Math.round(Math.sin(state.frame / 8)) : 0;
    // fit the skater inside the card below the name: integer scale when possible (48px -> 2x, 32px -> 3x)
    const availH = ch - 18 - 6, availW = cw - 8;
    let cscale = Math.min(availH / sh.fh, availW / sh.fw);
    cscale = cscale >= 1 ? Math.floor(cscale) : cscale;
    const dw = sh.fw * cscale, dh = sh.fh * cscale;
    drawFrameScaled(ctx, sh, animFrame(sh, sel ? 'skate' : 'idle', sel ? state.frame / 7 : state.frame / 20), cx - dw / 2, cy + ch - 5 - dh + bob, cscale);
    const st = PHY.characters[c];
    drawTextShadow(ctx, st.name.toUpperCase(), cx, cy + 5, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    if (false && sel) { drawTextShadow(ctx, 'v', cx, cy - 10 + Math.round(Math.sin(state.frame / 6) * 2), PAL.lime, '#07060d', 1, 'center'); }
  });
  const st = PHY.characters[CHARS[state.sel]];
  drawTextShadow(ctx, st.flavour.toUpperCase(), W / 2, 248, PAL.cyan, '#07060d', 1, 'center');
  drawLevelChips(W / 2, 260, state.levelIdx);
  if (Math.floor(state.frame / 30) % 2 === 0) drawTextShadow(ctx, 'PRESS START / SPACE TO SKATE', W / 2, 283, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'HI ' + String(hiScore()).padStart(6, '0'), W - 6, 4, PAL.yellow, '#07060d', 1, 'right');
  drawTextShadow(ctx, 'H / SELECT: HIGH SCORES', 6, 4, PAL.cyan, '#07060d', 1);
  drawTextShadow(ctx, roundMode ? '< > SKATER  ^ v LEVEL  L LEVEL SELECT' : '< > SKATER   ^ v LEVEL   L LEVEL SELECT   ARROWS MOVE  SPACE OLLIE  X SPLAT', W / 2, 296, '#7a6aa0', '#07060d', 1, 'center');
}

function updateTitle() {
  if (hit('hiscores') || hit('select')) { scoresFrom = 'title'; setScene('scores'); sfx.select(); return; }
  if (hit('levels')) { openLevelSelect('title'); return; }
  if (hit('left')) { state.sel = (state.sel + 2) % 3; sfx.select(); }
  if (hit('right')) { state.sel = (state.sel + 1) % 3; sfx.select(); }
  if (hit('up')) { state.levelIdx = (state.levelIdx + LEVELS.length - 1) % LEVELS.length; sfx.select(); }
  if (hit('down')) { state.levelIdx = (state.levelIdx + 1) % LEVELS.length; sfx.select(); }
  for (let i = 0; i < LEVELS.length && i < 9; i++) if (pressed['digit' + (i + 1)]) { state.levelIdx = i; sfx.select(); }
  for (const c of clickQueue) {
    const vx = c.x, vy = c.y;
    const chip = chipAt(vx, vy, W / 2, 260);
    if (chip >= 0) { if (chip === state.levelIdx) startGame(chip); else { state.levelIdx = chip; sfx.select(); } continue; }
    if (vy >= 108 && vy <= 242) {
      CHARS.forEach((_, i) => { const cx = 90 + i * 150; if (vx >= cx - 60 && vx <= cx + 60) { if (state.sel === i) startGame(); else { state.sel = i; sfx.select(); } } });
    } else if (vy > 242) startGame();
  }
  if (hit('start') || hit('splat') || hit('ollie')) startGame();
}
function startGame(idx = state.levelIdx) { sfx.start(); state.campaignStart = idx; loadLevel(idx); resetWorld(true); setScene('play'); }

function drawOverlayBox(x, y, w, h, border = PAL.magenta) {
  ctx.fillStyle = 'rgba(7,6,13,0.88)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = border; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + h - 2, w, 2); ctx.fillRect(x, y, 2, h); ctx.fillRect(x + w - 2, y, 2, h);
}

function drawPause() {
  drawOverlayBox(150, 100, 180, 110, PAL.cyan);
  drawTextShadow(ctx, 'PAUSED', 240, 114, PAL.yellow, '#07060d', 2, 'center');
  drawTextShadow(ctx, 'P / START  RESUME', 240, 142, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'R  RESTART LEVEL', 240, 156, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'M  MUTE SOUND', 240, 170, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'SELECT  LEVEL SELECT', 240, 184, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'STAGE ' + levelNo() + ' / ' + LEVELS.length + '  ' + LEVELS[state.level].subtitle.toUpperCase(), 240, 198, PAL.cyan, '#07060d', 1, 'center');
}

function drawEnd(win) {
  drawBackground();
  drawOverlayBox(70, 40, 340, 240, win ? PAL.lime : PAL.magenta);
  if (win) {
    if (ART && ART.logo) ctx.drawImage(ART.logo, 0, 0, 192, 64, 240 - 96, 46, 192, 64);
    else bigLogo(240, 52, 3);
    drawTextShadow(ctx, 'LEVEL ' + levelNo() + ' CLEAR!', 240, 92, PAL.lime, '#07060d', 2, 'center');
  } else {
    drawTextShadow(ctx, 'GAME OVER', 240, 60, PAL.magenta, '#07060d', 3, 'center');
  }
  const sh = SPR[CHARS[state.sel]];
  {
    // fit inside the left panel area (x 76..176, y 112..184), integer scale where possible
    let escale = Math.min(96 / sh.fh, 100 / sh.fw);
    escale = escale >= 1 ? Math.floor(escale) : escale;
    const dw = sh.fw * escale, dh = sh.fh * escale;
    drawFrameScaled(ctx, sh, animFrame(sh, win ? 'win' : 'hurt', state.frame / 15), 124 - dw / 2, 206 - dh, escale);
  }
  const rows = [
    ['SKATER', PHY.characters[CHARS[state.sel]].name.toUpperCase()],
    ['SCORE', String(state.score).padStart(6, '0')],
    ['DRIP TOKENS', String(state.tokens)],
    ['TIME LEFT', String(Math.max(0, state.time))],
  ];
  rows.forEach(([a, b], i) => {
    drawTextShadow(ctx, a, 180, 118 + i * 14, PAL.cyan);
    drawTextShadow(ctx, b, 360, 118 + i * 14, PAL.yellow, '#07060d', 1, 'right');
  });
  drawTextShadow(ctx, win ? 'START / SPACE  REPLAY' : 'START / SPACE  TRY AGAIN', 240, 196, Math.floor(state.frame / 30) % 2 ? PAL.white : PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'SELECT / CLICK  SWITCH SKATER', 240, 212, PAL.cyan, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'WEAR THE WEIRD', 240, 250, PAL.magenta, '#07060d', 1, 'center');
}
function updateEnd() {
  if (anyHit('start', 'ollie', 'splat') || clickQueue.some((c) => c.y < 200)) { sfx.start(); loadLevel(state.scene === 'gameover' ? state.campaignStart : state.level); resetWorld(true); setScene('play'); }
  else if (hit('select') || clickQueue.some((c) => c.y >= 200)) { setScene('title'); sfx.select(); }
}


/* ------------------------------------------- OG ARCADE HIGH SCORES */
const HS_KEY = 'sk8_splat_highscores_v1';
const HS_NAME_KEY = 'sk8_splat_lastname_v1';
const HS_MAX = 8;
const HS_DEFAULTS = [
  { name: 'CHPE', skater: 'dead_shift', score: 2500, cleared: true },
  { name: 'SQCH', skater: 'squatch', score: 1800, cleared: false },
  { name: 'SHFT', skater: 'dead_shift', score: 1200, cleared: false },
  { name: 'ALEN', skater: 'alien', score: 800, cleared: false },
  { name: 'DRIP', skater: 'squatch', score: 500, cleared: false },
];
const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_';
const cleanName = (n) => String(n || '').toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 6);
function sortScores(list) { return list.slice().sort((a, b) => b.score - a.score).slice(0, HS_MAX); }
function loadScores() {
  try {
    const raw = localStorage.getItem(HS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return sortScores(arr.filter((e) => e && typeof e.score === 'number').map((e) => ({
          name: cleanName(e.name) || 'AAA', skater: CHARS.includes(e.skater) ? e.skater : 'dead_shift', score: Math.max(0, Math.floor(e.score)), cleared: !!e.cleared,
        })));
      }
    }
  } catch {}
  const seeded = sortScores(HS_DEFAULTS);
  saveScores(seeded);
  return seeded;
}
function saveScores(list) { try { localStorage.setItem(HS_KEY, JSON.stringify(list)); } catch {} }
let highScores = loadScores();
function hiScore() { return highScores.length ? highScores[0].score : 0; }
function qualifies(score) {
  if (!(score > 0)) return false;
  if (highScores.length < HS_MAX) return true;
  return score > highScores[highScores.length - 1].score;
}
let lastEntry = null; // the row just saved, highlighted in the table
const entry = { chars: ['A', 'A', 'A', '_', '_', '_'], slot: 0, cleared: false, t: 0, repeat: 0, holdDir: 0 };

function beginNameEntry(cleared) {
  let last = '';
  try { last = cleanName(localStorage.getItem(HS_NAME_KEY)); } catch {}
  const base = (last || 'AAA').split('');
  entry.chars = [];
  for (let i = 0; i < 6; i++) entry.chars.push(base[i] || '_');
  entry.slot = 0; entry.cleared = cleared; entry.campaign = cleared && state.level >= LEVELS.length - 1; entry.t = 0; entry.repeat = 0; entry.holdDir = 0;
  typedQueue.length = 0;
  state.scene = 'enter'; state.sceneT = 0;
}
function entryName() {
  const n = entry.chars.join('').replace(/_+$/g, '').replace(/^_+/g, '');
  return n || 'AAA';
}
function spinSlot(dir) {
  const cur = entry.chars[entry.slot];
  let i = NAME_CHARS.indexOf(cur); if (i < 0) i = 0;
  entry.chars[entry.slot] = NAME_CHARS[(i + dir + NAME_CHARS.length) % NAME_CHARS.length];
  sfx.select();
}
function commitEntry() {
  const name = entryName();
  const row = { name, skater: CHARS[state.sel], score: state.score, cleared: entry.cleared };
  // ties: the new score goes below existing equal scores
  let idx = highScores.findIndex((e) => e.score < row.score);
  if (idx < 0) idx = highScores.length;
  highScores.splice(idx, 0, row);
  highScores = highScores.slice(0, HS_MAX);
  saveScores(highScores);
  try { localStorage.setItem(HS_NAME_KEY, name); } catch {}
  lastEntry = row;
  sfx.checkpoint();
  setScene('scores');
  scoresFrom = 'end';
}
let scoresFrom = 'title';
function updateNameEntry() {
  entry.t++;
  // keyboard typing
  for (const k of typedQueue) {
    const key = k.key || '';
    if (/^[a-zA-Z0-9]$/.test(key)) {
      entry.chars[entry.slot] = key.toUpperCase();
      if (entry.slot < 5) entry.slot++;
      sfx.select();
    } else if (k.code === 'Backspace') {
      if (entry.chars[entry.slot] !== '_' && entry.slot === 5) entry.chars[entry.slot] = '_';
      else if (entry.slot > 0) { entry.slot--; entry.chars[entry.slot] = '_'; }
      else entry.chars[0] = '_';
      sfx.select();
    } else if (k.code === 'ArrowUp' || k.code === 'KeyW') spinSlot(1);
    else if (k.code === 'ArrowDown' || k.code === 'KeyS') spinSlot(-1);
    else if (k.code === 'ArrowLeft') { entry.slot = Math.max(0, entry.slot - 1); sfx.select(); }
    else if (k.code === 'ArrowRight') { entry.slot = Math.min(5, entry.slot + 1); sfx.select(); }
    else if (k.code === 'Enter' || k.code === 'Space' || k.code === 'NumpadEnter') { typedQueue.length = 0; commitEntry(); return; }
  }
  typedQueue.length = 0;
  // bezel / touch buttons
  if (hit('up')) spinSlot(1);
  if (hit('down')) spinSlot(-1);
  if (hit('left')) { entry.slot = Math.max(0, entry.slot - 1); sfx.select(); }
  if (hit('right')) { entry.slot = Math.min(5, entry.slot + 1); sfx.select(); }
  if (hit('splat')) { // B = backspace
    if (entry.chars[entry.slot] !== '_' && entry.slot === 5) entry.chars[entry.slot] = '_';
    else if (entry.slot > 0) { entry.slot--; entry.chars[entry.slot] = '_'; }
    else entry.chars[0] = '_';
    sfx.select();
  }
  if (hit('ollie') || hit('start')) { commitEntry(); return; }
  // touch: tap a slot to select it, tap the lower area to save
  for (const c of clickQueue) {
    const x0 = 240 - (6 * 36) / 2;
    if (c.y >= 120 && c.y <= 170) {
      const i = Math.floor((c.x - x0) / 36);
      if (i >= 0 && i < 6) { if (i === entry.slot) spinSlot(1); else entry.slot = i; }
    } else if (c.y > 230) { commitEntry(); return; }
  }
}
function updateScores() {
  if (scoresFrom === 'victory') {
    if (state.sceneT > 20 && (hit('hiscores') || hit('select') || hit('start') || hit('ollie') || hit('splat') || clickQueue.length)) { setScene('title'); sfx.select(); }
    return;
  }
  if (scoresFrom === 'title') {
    if (hit('hiscores') || hit('select') || hit('start') || hit('ollie') || hit('splat') || clickQueue.length) { setScene('title'); sfx.select(); }
    return;
  }
  if (state.sceneT < 20) return;
  if (anyHit('start', 'ollie', 'splat') || clickQueue.some((c) => c.y < 290)) { sfx.start(); loadLevel(state.campaignStart); resetWorld(true); setScene('play'); }
  else if (hit('select')) { setScene('title'); sfx.select(); }
}

const SKATER_SHORT = { squatch: 'SQUATCH', dead_shift: 'DEAD SHIFT', alien: 'ALIEN' };
const SKATER_COL = { squatch: '#ff9a3c', dead_shift: '#f4f4ff', alien: '#5cff3b' };
function drawScoresTable(highlight) {
  cam.x = (state.frame * 0.4) % (L.pxW - W);
  drawBackground();
  ctx.fillStyle = 'rgba(7,6,13,0.78)'; ctx.fillRect(0, 0, W, H);
  drawOverlayBox(40, 18, 400, 284, PAL.magenta);
  drawTextShadow(ctx, 'HIGH SCORES', 240, 28, Math.floor(state.frame / 20) % 2 ? PAL.yellow : PAL.lime, '#07060d', 3, 'center');
  const hx = { rank: 64, name: 112, skater: 214, score: 350, clear: 366 };
  drawTextShadow(ctx, 'RANK', hx.rank, 62, PAL.cyan);
  drawTextShadow(ctx, 'NAME', hx.name, 62, PAL.cyan);
  drawTextShadow(ctx, 'SKATER', hx.skater, 62, PAL.cyan);
  drawTextShadow(ctx, 'SCORE', hx.score, 62, PAL.cyan, '#07060d', 1, 'right');
  drawTextShadow(ctx, 'CLEAR', hx.clear, 62, PAL.cyan);
  ctx.fillStyle = '#3a2a66'; ctx.fillRect(56, 73, 368, 1);
  for (let i = 0; i < HS_MAX; i++) {
    const y = 82 + i * 22;
    const e = highScores[i];
    const isNew = highlight && e && e === lastEntry;
    if (isNew) {
      ctx.fillStyle = Math.floor(state.frame / 8) % 2 ? 'rgba(92,255,59,0.28)' : 'rgba(255,232,56,0.22)';
      ctx.fillRect(54, y - 4, 372, 18);
      ctx.fillStyle = PAL.lime; ctx.fillRect(54, y - 4, 2, 18); ctx.fillRect(424, y - 4, 2, 18);
    }
    const col = isNew ? PAL.lime : i === 0 ? PAL.yellow : PAL.white;
    drawTextShadow(ctx, (i + 1) + '.', hx.rank + 18, y, col, '#07060d', 1, 'right');
    if (!e) { drawTextShadow(ctx, '------', hx.name, y, '#4a3a70'); continue; }
    drawTextShadow(ctx, e.name, hx.name, y, col);
    if (isNew) drawTextShadow(ctx, '<NEW', hx.name + textWidth(e.name) + 8 > hx.skater - 26 ? hx.name : hx.name + textWidth(e.name) + 6, y, PAL.magenta);
    drawTextShadow(ctx, SKATER_SHORT[e.skater] || e.skater.toUpperCase(), hx.skater, y, isNew ? PAL.lime : SKATER_COL[e.skater] || PAL.white);
    drawTextShadow(ctx, String(e.score).padStart(6, '0'), hx.score, y, col, '#07060d', 1, 'right');
    drawTextShadow(ctx, e.cleared ? 'YES' : '-', hx.clear + 8, y, e.cleared ? PAL.lime : '#7a6aa0');
  }
  const foot = (scoresFrom === 'title' || scoresFrom === 'victory') ? 'H / SELECT  BACK TO TITLE' : 'START / SPACE  REPLAY    SELECT  SKATER';
  drawTextShadow(ctx, foot, 240, 286, '#b9a8ff', '#07060d', 1, 'center');
}

function drawNameEntry() {
  drawBackground();
  ctx.fillStyle = 'rgba(7,6,13,0.72)'; ctx.fillRect(0, 0, W, H);
  drawOverlayBox(50, 24, 380, 272, entry.cleared ? PAL.lime : PAL.magenta);
  drawTextShadow(ctx, entry.cleared ? (entry.campaign ? 'CAMPAIGN CLEAR!' : 'LEVEL ' + levelNo() + ' CLEAR!') : 'GAME OVER', 240, 36, entry.cleared ? PAL.lime : PAL.magenta, '#07060d', 2, 'center');
  drawTextShadow(ctx, 'NEW HIGH SCORE!', 240, 60, Math.floor(state.frame / 12) % 2 ? PAL.yellow : PAL.cyan, '#07060d', 2, 'center');
  drawTextShadow(ctx, 'SCORE ' + String(state.score).padStart(6, '0'), 240, 84, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'ENTER YOUR NAME', 240, 102, PAL.cyan, '#07060d', 1, 'center');
  const x0 = 240 - (6 * 36) / 2;
  for (let i = 0; i < 6; i++) {
    const x = x0 + i * 36;
    const active = i === entry.slot;
    ctx.fillStyle = active ? '#1c0f38' : '#0c0918'; ctx.fillRect(x + 2, 120, 32, 44);
    ctx.fillStyle = active ? (Math.floor(state.frame / 8) % 2 ? PAL.lime : PAL.cyan) : '#3a2a66';
    ctx.fillRect(x + 2, 162, 32, 3);
    const ch = entry.chars[i];
    const blink = active && Math.floor(state.frame / 10) % 2 === 0;
    if (!blink || ch !== '_') drawTextShadow(ctx, ch === '_' ? '-' : ch, x + 18, 128, active ? PAL.yellow : PAL.white, '#07060d', 3, 'center');
    if (active) {
      ctx.fillStyle = PAL.lime;
      ctx.fillRect(x + 14, 114, 8, 2); ctx.fillRect(x + 16, 116, 4, 2);
    }
  }
  const sh = SPR[CHARS[state.sel]];
  drawFrameScaled(ctx, sh, animFrame(sh, entry.cleared ? 'win' : 'idle', state.frame / 12), 66, 176, 1);
  drawTextShadow(ctx, SKATER_SHORT[CHARS[state.sel]], 90, 228, SKATER_COL[CHARS[state.sel]], '#07060d', 1, 'center');
  drawTextShadow(ctx, 'TYPE A-Z 0-9   UP/DOWN SPIN LETTER', 262, 184, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'LEFT/RIGHT MOVE   BACKSPACE / B BACK', 262, 198, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'ENTER / SPACE / A / START = SAVE', 262, 212, Math.floor(state.frame / 30) % 2 ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'WEAR THE WEIRD', 240, 270, PAL.magenta, '#07060d', 1, 'center');
}

/* -------------------------------------------------------------- FLOW */
const clickQueue = [];
function setScene(s) {
  if (s === 'gameover' && qualifies(state.score)) { beginNameEntry(false); return; }
  state.scene = s; state.sceneT = 0;
}

function update() {
  state.frame++; state.sceneT++;
  if (hit('mute')) { toggleMute(); }
  switch (state.scene) {
    case 'title': updateTitle(); break;
    case 'play':
      if (hit('pause') || hit('start')) { setScene('pause'); sfx.pause(); break; }
      if (hit('restart')) { resetWorld(true); break; }
      updatePlayer();
      if (state.scene !== 'play') break;
      updateEnemies(); updateBoss(); updateProjectiles(); updateFx();
      break;
    case 'pause':
      if (hit('pause') || hit('start')) setScene('play');
      else if (hit('restart')) { resetWorld(true); setScene('play'); }
      else if (hit('select') || hit('levels')) openLevelSelect('pause');
      break;
    case 'win': case 'gameover': updateEnd(); break;
    case 'levelselect': updateLevelSelect(); break;
    case 'stageclear': updateStageClear(); break;
    case 'victory': updateVictory(); break;
    case 'enter': updateNameEntry(); break;
    case 'scores': updateScores(); break;
  }
  endFrameInput();
}

function render() {
  ctx.save();
  if (world && world.shake > 0 && (state.scene === 'play')) ctx.translate((state.frame % 2) * 2 - 1, 0);
  if (state.scene === 'title') { drawTitle(); ctx.restore(); present(); return; }
  if (state.scene === 'levelselect') { drawLevelSelect(); ctx.restore(); present(); return; }
  if (state.scene === 'scores') { drawScoresTable(scoresFrom !== 'title'); ctx.restore(); present(); return; }
  if (state.scene === 'enter') { drawNameEntry(); ctx.restore(); present(); return; }
  drawBackground();
  drawDecals();
  drawTiles();
  drawObjects();
  drawPickups();
  drawEnemies();
  drawProjectiles();
  drawPlayer();
  drawParticles();
  ctx.restore();
  drawHUD();
  if (state.scene === 'pause') drawPause();
  if (state.scene === 'win') drawEnd(true);
  if (state.scene === 'gameover') drawEnd(false);
  if (state.scene === 'stageclear') drawStageClear();
  if (state.scene === 'victory') drawVictory();
  if (state.scene === 'play' || state.scene === 'pause') drawBossBar();
  if (state.scene === 'play' && state.sceneT < 120) {
    ctx.globalAlpha = Math.min(1, (120 - state.sceneT) / 30);
    drawTextShadow(ctx, levelTitle(), 240, 120, PAL.lime, '#07060d', 2, 'center');
    drawTextShadow(ctx, 'STAGE ' + levelNo() + ' OF ' + LEVELS.length, 240, 156, PAL.yellow, '#07060d', 1, 'center');
    drawTextShadow(ctx, PHY.characters[CHARS[state.sel]].name.toUpperCase(), 240, 142, PAL.cyan, '#07060d', 1, 'center');
    ctx.globalAlpha = 1;
  }
  present();
}


/* ------------------------------------------------ ROUND 466 PRESENT */
const ROUND_OY = 60; // top offset of the 480x320 game view inside the 466x466 circle (menus)
const ROUND_OY_PLAY = -24; // gameplay: lift so the skater sits nearer the middle of the circle
function roundViewOY() { return (state.scene === 'play' || state.scene === 'pause') ? ROUND_OY_PLAY : ROUND_OY; }
function present() {
  if (!roundMode) {
    if (screen.width !== W) { screen.width = W; screen.height = H; }
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(canvas, 0, 0);
    return;
  }
  if (screen.width !== ROUND) { screen.width = ROUND; screen.height = ROUND; }
  const c = ROUND / 2;
  sctx.imageSmoothingEnabled = false;
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, ROUND, ROUND);
  sctx.save();
  sctx.beginPath(); sctx.arc(c, c, c - 7, 0, Math.PI * 2); sctx.clip();
  sctx.fillStyle = '#07060d'; sctx.fillRect(0, 0, ROUND, ROUND);
  // centre the 480-wide view horizontally (7px cropped each side).
  // In gameplay, lift the view so the ground line sits nearer the circle's centre.
  const oy = roundViewOY();
  sctx.drawImage(canvas, Math.round(c - W / 2), oy);
  const below = oy + H;
  if (below < ROUND) {
    // extend the underground by repeating the bottom rows of the game view
    for (let y = below; y < ROUND; y += 16) sctx.drawImage(canvas, 0, H - 16, W, 16, Math.round(c - W / 2), y, W, 16);
  }
  drawRoundHUD();
  sctx.restore();
  drawRoundRing();
}
function drawRoundRing() {
  const c = ROUND / 2;
  // outer black rim + glowing neon ring
  sctx.fillStyle = '#05040a';
  sctx.beginPath(); sctx.arc(c, c, c, 0, Math.PI * 2); sctx.arc(c, c, c - 7, 0, Math.PI * 2, true); sctx.fill();
  const cols = ['#5cff3b', '#00f5ff', '#ff2bd6', '#7b3bff'];
  sctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    sctx.strokeStyle = cols[i];
    sctx.globalAlpha = 0.9;
    sctx.beginPath(); sctx.arc(c, c, c - 5, (i * Math.PI) / 2 + 0.04, ((i + 1) * Math.PI) / 2 - 0.04); sctx.stroke();
  }
  sctx.globalAlpha = 1;
  sctx.lineWidth = 1;
  sctx.strokeStyle = 'rgba(255,255,255,0.35)';
  sctx.beginPath(); sctx.arc(c, c, c - 7, 0, Math.PI * 2); sctx.stroke();
  // neon drips hanging from the top inner edge of the ring
  const dripCols = ['#5cff3b', '#ff2bd6', '#00f5ff', '#ffe838', '#7b3bff'];
  const lens = [10, 4, 16, 6, 8, 22, 5, 12, 3, 18, 7, 9, 14, 4, 20, 6];
  for (let k = 0; k < 22; k++) {
    const ang = -Math.PI * 0.86 + (k / 21) * Math.PI * 0.72; // across the top
    const rr = c - 8;
    const x = Math.round(c + Math.cos(ang) * rr), y = Math.round(c + Math.sin(ang) * rr);
    const len = lens[k % lens.length];
    sctx.fillStyle = dripCols[k % dripCols.length];
    sctx.fillRect(x, y, 3, len);
    sctx.fillRect(x - 1, y + len, 5, 3);
    sctx.fillRect(x, y + len + 3, 3, 2);
  }
}
function drawRoundHUD() {
  if (!(state.scene === 'play' || state.scene === 'pause')) return;
  const c = ROUND / 2;
  // cover the original top HUD strip with the background's top rows, then draw a compact HUD inside the safe arc
  sctx.drawImage(canvas, 0, 26, W, 30, Math.round(c - W / 2), ROUND_OY_PLAY, W, 30);
  const y0 = 22;
  sctx.fillStyle = 'rgba(7,6,13,0.78)';
  sctx.beginPath();
  sctx.moveTo(c - 118, y0); sctx.lineTo(c + 118, y0); sctx.lineTo(c + 104, y0 + 40); sctx.lineTo(c - 104, y0 + 40); sctx.closePath();
  sctx.fill();
  sctx.fillStyle = '#3a2a66'; sctx.fillRect(c - 104, y0 + 40, 208, 1);
  const who = PHY.characters[CHARS[state.sel]].name.toUpperCase();
  drawTextShadow(sctx, who, c, y0 + 4, PAL.lime, '#07060d', 1, 'center');
  drawTextShadow(sctx, String(state.score).padStart(6, '0'), c - 100, y0 + 16, PAL.yellow);
  drawTextShadow(sctx, 'HI', c - 22, y0 + 16, PAL.white);
  drawTextShadow(sctx, String(Math.max(hiScore(), state.score)).padStart(6, '0'), c - 6, y0 + 16, PAL.orange);
  const fx = SPR.items_fx;
  drawTextShadow(sctx, 'x' + String(state.tokens).padStart(2, '0'), c + 60, y0 + 16, PAL.cyan);
  drawTextShadow(sctx, 'x' + state.lives, c - 100, y0 + 28, PAL.white);
  drawTextShadow(sctx, 'TIME ' + String(Math.max(0, state.time)).padStart(3, '0'), c - 60, y0 + 28, state.time < 60 ? PAL.orange : PAL.yellow);
  if (combo.n > 1) drawTextShadow(sctx, 'COMBO x' + combo.n, c + 40, y0 + 28, PAL.magenta);
  else drawTextShadow(sctx, isMuted() ? 'MUTED' : 'LV ' + levelNo(), c + 60, y0 + 28, isMuted() ? PAL.orange : PAL.purple);
  void fx;
}
function toggleScreenMode(force) {
  roundMode = typeof force === 'boolean' ? force : !roundMode;
  document.body.classList.toggle('round-mode', roundMode);
  screen.width = roundMode ? ROUND : W; screen.height = roundMode ? ROUND : H;
  sctx.imageSmoothingEnabled = false;
  const btn = document.getElementById('screenToggle');
  if (btn) btn.textContent = roundMode ? 'SCREEN: ROUND 466' : 'SCREEN: 480×320';
  const mini = document.getElementById('screenToggleMini');
  if (mini) mini.textContent = roundMode ? 'SCREEN: ROUND 466' : 'SCREEN: 480×320';
  const model = document.querySelector('.bz-model');
  if (model) model.textContent = roundMode ? 'SK8 SPL@ · ROUND AMOLED' : 'SK8 SPL@ · HANDHELD';
  try { localStorage.setItem('sk8splat_screen', roundMode ? 'round' : 'wide'); } catch {}
  layout();
}

/* --------------------------------------------------- BEZEL / SCALING */
const stage = document.getElementById('stage');
const bezel = document.getElementById('bezel');
function layout() {
  const bez = document.body.classList.contains('bezel-on');
  const bw = bez ? 250 : 0, bh = bez ? 70 : 0;
  const cw = roundMode ? ROUND : W, chh = roundMode ? ROUND : H;
  const availW = window.innerWidth - 8, availH = window.innerHeight - 8 - (bez ? 0 : 28);
  let s = Math.min(availW / (cw + bw), availH / (chh + bh));
  if (s >= 1) s = Math.floor(s);
  stage.style.transform = 'scale(' + s + ')';
}
window.addEventListener('resize', layout);

function bindBezelButtons() {
  document.querySelectorAll('[data-btn]').forEach((el) => {
    const b = el.dataset.btn;
    const down = (e) => { e.preventDefault(); unlockAudio(); el.classList.add('pressed');
      if (b === 'bezel') { toggleBezel(); return; }
      if (b === 'screen') { toggleScreenMode(); return; }
      if (b === 'mute') { toggleMute(); return; }
      touch[b] = true; touchPressed[b] = true; try { el.setPointerCapture(e.pointerId); } catch {} };
    const up = (e) => { el.classList.remove('pressed'); if (b !== 'bezel' && b !== 'mute' && b !== 'screen') touch[b] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  document.getElementById('bezelToggle').addEventListener('click', toggleBezel);
}
function toggleBezel() { document.body.classList.toggle('bezel-on'); layout(); try { localStorage.setItem('sk8splat_bezel', document.body.classList.contains('bezel-on') ? '1' : '0'); } catch {} }

screen.addEventListener('pointerdown', (e) => {
  const r = screen.getBoundingClientRect();
  if (roundMode) {
    clickQueue.push({ x: (e.clientX - r.left) * (ROUND / r.width) - Math.round(ROUND / 2 - W / 2), y: (e.clientY - r.top) * (ROUND / r.height) - roundViewOY() });
  } else {
    clickQueue.push({ x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) });
  }
  if (state.scene === 'pause') setScene('play');
});

/* -------------------------------------------------------------- BOOT */
async function boot() {
  try { if (localStorage.getItem('sk8splat_bezel') === '0') document.body.classList.remove('bezel-on'); } catch {}
  bindBezelButtons();
  let savedScreen = null; try { savedScreen = localStorage.getItem('sk8splat_screen'); } catch {}
  const q = new URLSearchParams(location.search).get('screen');
  toggleScreenMode(q ? q === 'round' : savedScreen === 'round');
  layout();
  const [phy, man, spr] = await Promise.all([loadJSON('./data/physics.json'), loadJSON('./data/levels.json').catch(() => null), loadSprites()]);
  PHY = phy; SPR = spr.sheets; ART = spr;
  const list = man && man.levels && man.levels.length ? man.levels : [{ id: 1, file: 'level1.json', name: 'Level 1 - Neon Street', subtitle: 'Neon Street' }];
  const datas = await Promise.all(list.map((m) => loadJSON('./data/' + m.file)));
  LEVELS = list.map((m, i) => ({ ...datas[i], ...m, layers: datas[i].layers, spawn: datas[i].spawn, width: datas[i].width, height: datas[i].height, boss: datas[i].boss || m.boss || null }));
  const qLevel = parseInt(new URLSearchParams(location.search).get('level') || '1', 10);
  state.levelIdx = Math.max(0, Math.min(LEVELS.length - 1, (qLevel || 1) - 1));
  loadLevel(state.levelIdx);
  resetWorld(true);
  let last = performance.now(), acc = 0;
  const STEP = 1000 / 60;
  function loop(now) {
    acc += Math.min(100, now - last); last = now;
    let n = 0;
    while (acc >= STEP && n < 4) { update(); acc -= STEP; n++; }
    if (n === 4) acc = 0;
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.SK8 = {
    state, get player() { return player; }, get enemies() { return enemies; }, get combo() { return combo; },
    sprites: spr.report, levels: LEVELS, boss: () => boss, press: (a) => { touch[a] = true; touchPressed[a] = true; }, release: (a) => { touch[a] = false; },
    hold: (a, v) => { touch[a] = v; }, highScores: () => highScores, round: () => roundMode, entry: () => entry, scene: () => state.scene, get level() { return LEVEL; }, physics: PHY,
    goto(i) { loadLevel(i); resetWorld(true); setScene('play'); },
  };
  document.body.dataset.ready = '1';
}
boot().catch((e) => { console.error(e); ctx.fillStyle = '#f0f'; drawText(ctx, 'LOAD ERROR', 10, 10); });

/* ======================================================= CAMPAIGN (5+ levels) */
// LEVELS is built from data/levels.json at boot; every level file carries its own metadata,
// tilemap, rails, spawns and (for boss stages) a boss block. Add a level by adding a JSON file
// to the manifest - the engine below needs no changes.
let LEVELS = [];
function loadLevel(i) {
  state.level = Math.max(0, Math.min(LEVELS.length - 1, i));
  LEVEL = LEVELS[state.level];
}
const levelNo = () => (LEVELS[state.level] ? LEVELS[state.level].id : 1);
const levelTitle = () => (LEVEL ? String(LEVEL.name).toUpperCase() : '');
function levelPalette() { return (LEVEL && LEVEL.palette) || {}; }

function applyLevelTint() {
  const p = levelPalette();
  if (!p.tint || !p.tintAlpha) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // gradient sky tint: stronger at the top, fading toward the ground
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, p.tint);
  g.addColorStop(1, p.skyBottom || p.tint);
  ctx.globalAlpha = p.tintAlpha;
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* ---------------------------------------------------------- level chips */
const CHIP_W = 34, CHIP_H = 18, CHIP_GAP = 6;
function chipRect(cx, y, i) {
  const n = LEVELS.length, total = n * CHIP_W + (n - 1) * CHIP_GAP;
  return { x: Math.round(cx - total / 2) + i * (CHIP_W + CHIP_GAP), y, w: CHIP_W, h: CHIP_H };
}
function drawLevelChips(cx, y, selIdx) {
  LEVELS.forEach((lv, i) => {
    const r = chipRect(cx, y, i), on = i === selIdx;
    ctx.fillStyle = on ? '#2a1450' : 'rgba(7,6,13,0.8)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const col = on ? (Math.floor(state.frame / 10) % 2 ? PAL.lime : PAL.yellow) : '#5a4a80';
    ctx.fillStyle = col; ctx.fillRect(r.x, r.y, r.w, 1); ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1); ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);
    drawTextShadow(ctx, String(lv.id), r.x + r.w / 2, r.y + 3, on ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    if (lv.hasBoss) { ctx.fillStyle = PAL.magenta; ctx.fillRect(r.x + r.w - 5, r.y + 2, 3, 3); }
  });
}
function chipAt(x, y, cx, cy) {
  for (let i = 0; i < LEVELS.length; i++) { const r = chipRect(cx, cy, i); if (x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 3 && y <= r.y + r.h + 3) return i; }
  return -1;
}

/* ---------------------------------------------------------- level select */
let levelSelectFrom = 'title';
function openLevelSelect(from) { levelSelectFrom = from; setScene('levelselect'); sfx.select(); }
function lsCardRect(i) {
  // up to 5 cards per row; more levels wrap onto further rows (modular)
  const perRow = Math.min(5, LEVELS.length), rows = Math.ceil(LEVELS.length / perRow);
  const cw = roundMode ? 64 : 80, ch = rows > 1 ? 84 : 118, gap = roundMode ? 6 : 8;
  const row = Math.floor(i / perRow), col = i % perRow;
  const inRow = Math.min(perRow, LEVELS.length - row * perRow);
  const total = inRow * cw + (inRow - 1) * gap;
  return { x: Math.round(W / 2 - total / 2) + col * (cw + gap), y: 92 + row * (ch + 8), w: cw, h: ch };
}
function updateLevelSelect() {
  const n = LEVELS.length;
  if (hit('left')) { state.levelIdx = (state.levelIdx + n - 1) % n; sfx.select(); }
  if (hit('right')) { state.levelIdx = (state.levelIdx + 1) % n; sfx.select(); }
  if (hit('up')) { state.levelIdx = (state.levelIdx + n - Math.min(5, n)) % n; sfx.select(); }
  if (hit('down')) { state.levelIdx = (state.levelIdx + Math.min(5, n)) % n; sfx.select(); }
  for (let i = 0; i < n && i < 9; i++) if (pressed['digit' + (i + 1)]) { state.levelIdx = i; startGame(i); return; }
  for (const c of clickQueue) {
    for (let i = 0; i < n; i++) { const r = lsCardRect(i); if (c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h) { state.levelIdx = i; startGame(i); return; } }
    if (c.y > 270) { setScene(levelSelectFrom === 'pause' ? 'title' : 'title'); sfx.select(); return; }
  }
  if (anyHit('start', 'ollie', 'splat')) { startGame(state.levelIdx); return; }
  if (hit('pause') || hit('select') || hit('levels')) { setScene('title'); sfx.select(); }
}
function drawLevelSelect() {
  cam.x = (state.frame * 0.4) % Math.max(1, L.pxW - W);
  drawBackground();
  ctx.fillStyle = 'rgba(7,6,13,0.72)'; ctx.fillRect(0, 0, W, H);
  drawTextShadow(ctx, 'LEVEL SELECT', W / 2, 22, Math.floor(state.frame / 20) % 2 ? PAL.yellow : PAL.lime, '#07060d', 3, 'center');
  drawTextShadow(ctx, LEVELS.length + ' STAGES  -  SKATER: ' + PHY.characters[CHARS[state.sel]].name.toUpperCase(), W / 2, 52, PAL.cyan, '#07060d', 1, 'center');
  drawTextShadow(ctx, '< >  CHANGE SKATER ON TITLE', W / 2, 66, '#b9a8ff', '#07060d', 1, 'center');
  LEVELS.forEach((lv, i) => {
    const r = lsCardRect(i), on = i === state.levelIdx;
    const pal = lv.palette || {};
    ctx.fillStyle = on ? '#1c0f38' : '#0c0918'; ctx.fillRect(r.x, r.y, r.w, r.h);
    // theme strip
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + 34);
    g.addColorStop(0, pal.skyTop || '#120a2a'); g.addColorStop(1, pal.skyBottom || '#2a1060');
    ctx.fillStyle = g; ctx.fillRect(r.x + 3, r.y + 22, r.w - 6, 34);
    ctx.fillStyle = pal.accent || PAL.lime; ctx.fillRect(r.x + 3, r.y + 54, r.w - 6, 2);
    const col = on ? (Math.floor(state.frame / 10) % 2 ? PAL.lime : PAL.yellow) : '#3a2a66';
    ctx.fillStyle = col; ctx.fillRect(r.x, r.y, r.w, 2); ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2); ctx.fillRect(r.x, r.y, 2, r.h); ctx.fillRect(r.x + r.w - 2, r.y, 2, r.h);
    drawTextShadow(ctx, 'STAGE ' + lv.id, r.x + r.w / 2, r.y + 8, on ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    drawTextShadow(ctx, String(lv.id), r.x + r.w / 2, r.y + 28, PAL.white, '#07060d', 3, 'center');
    if (lv.hasBoss) drawTextShadow(ctx, 'BOSS', r.x + r.w / 2, r.y + 44, PAL.magenta, '#07060d', 1, 'center');
    // subtitle wrapped into up to 3 lines
    const words = String(lv.subtitle).toUpperCase().split(' ');
    const maxLen = roundMode ? 9 : 12;
    const lines = []; let cur = '';
    for (const wd of words) { if ((cur + ' ' + wd).trim().length > maxLen) { lines.push(cur.trim()); cur = wd; } else cur += ' ' + wd; }
    if (cur.trim()) lines.push(cur.trim());
    lines.slice(0, 3).forEach((ln, k) => drawTextShadow(ctx, ln, r.x + r.w / 2, r.y + 62 + k * 11, on ? PAL.lime : '#b9a8ff', '#07060d', 1, 'center'));
    if (on) drawTextShadow(ctx, 'v', r.x + r.w / 2, r.y - 11 + Math.round(Math.sin(state.frame / 6) * 2), PAL.lime, '#07060d', 1, 'center');
  });
  const lv = LEVELS[state.levelIdx];
  drawTextShadow(ctx, String(lv.name).toUpperCase(), W / 2, 236, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'TIME ' + lv.timeLimit + (lv.hasBoss ? '   FINAL BOSS STAGE' : ''), W / 2, 250, PAL.cyan, '#07060d', 1, 'center');
  if (Math.floor(state.frame / 30) % 2 === 0) drawTextShadow(ctx, 'START / SPACE  PLAY THIS LEVEL', W / 2, 270, PAL.white, '#07060d', 1, 'center');
  drawTextShadow(ctx, roundMode ? '< > CHOOSE LEVEL   P / SELECT BACK' : '< > CHOOSE LEVEL   1-' + LEVELS.length + ' QUICK PICK   P / SELECT BACK', W / 2, 290, '#7a6aa0', '#07060d', 1, 'center');
}

/* ---------------------------------------------------- progression scenes */
function levelCleared() {
  if (state.level < LEVELS.length - 1) setScene('stageclear');
  else setScene('victory');
}
function updateStageClear() {
  if (state.sceneT < 30) return;
  if (anyHit('start', 'ollie', 'splat') || clickQueue.length) {
    const keep = { score: state.score, tokens: state.tokens, lives: state.lives };
    loadLevel(state.level + 1);
    state.levelIdx = state.level;
    resetWorld(true);
    state.score = keep.score; state.tokens = keep.tokens; state.lives = keep.lives;
    sfx.start(); setScene('play');
  }
}
function drawStageClear() {
  drawOverlayBox(70, 50, 340, 220, PAL.lime);
  drawTextShadow(ctx, 'STAGE ' + levelNo() + ' CLEAR!', 240, 64, PAL.lime, '#07060d', 3, 'center');
  drawTextShadow(ctx, LEVELS[state.level].subtitle.toUpperCase(), 240, 92, PAL.cyan, '#07060d', 1, 'center');
  const rows = [
    ['SCORE', String(state.score).padStart(6, '0')],
    ['DRIP TOKENS', String(state.tokens)],
    ['LIVES', 'x' + state.lives],
    ['TIME LEFT', String(Math.max(0, state.time))],
  ];
  rows.forEach(([a, b], i) => {
    drawTextShadow(ctx, a, 130, 112 + i * 14, PAL.cyan);
    drawTextShadow(ctx, b, 350, 112 + i * 14, PAL.yellow, '#07060d', 1, 'right');
  });
  const nx = LEVELS[state.level + 1];
  if (nx) drawTextShadow(ctx, 'NEXT: ' + String(nx.name).toUpperCase(), 240, 180, PAL.magenta, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'SCORE + LIVES CARRY OVER', 240, 196, '#b9a8ff', '#07060d', 1, 'center');
  if (Math.floor(state.frame / 30) % 2 === 0) drawTextShadow(ctx, 'START / SPACE  CONTINUE', 240, 222, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'STAGE ' + levelNo() + ' OF ' + LEVELS.length, 240, 248, PAL.purple, '#07060d', 1, 'center');
}
function leaveVictory() {
  if (qualifies(state.score)) { beginNameEntry(true); scoresFrom = 'victory'; return; }
  setScene('title'); sfx.select();
}
function updateVictory() {
  if (state.sceneT < 30) return;
  if (anyHit('start', 'ollie', 'splat', 'select') || clickQueue.length) leaveVictory();
}
function drawVictory() {
  ctx.fillStyle = 'rgba(7,6,13,0.55)'; ctx.fillRect(0, 0, W, H);
  drawOverlayBox(50, 26, 380, 268, PAL.yellow);
  // celebration sparkles
  for (let i = 0; i < 26; i++) {
    const x = (i * 53 + state.frame * (1 + i % 3)) % 370 + 55, y = 30 + ((i * 37 + Math.floor(state.frame * (0.6 + (i % 4) * 0.3))) % 256);
    ctx.fillStyle = [PAL.lime, PAL.cyan, PAL.magenta, PAL.yellow][i % 4];
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  drawTextShadow(ctx, 'CAMPAIGN CLEAR!', 240, 40, Math.floor(state.frame / 12) % 2 ? PAL.yellow : PAL.lime, '#07060d', 3, 'center');
  drawTextShadow(ctx, 'THE COSMIC OVERLORD IS SPLATTED', 240, 70, PAL.magenta, '#07060d', 1, 'center');
  const sh = SPR[CHARS[state.sel]];
  let sc = Math.min(80 / sh.fh, 90 / sh.fw); sc = sc >= 1 ? Math.floor(sc) : sc;
  drawFrameScaled(ctx, sh, animFrame(sh, 'win', state.frame / 12), 112 - sh.fw * sc / 2, 196 - sh.fh * sc, sc);
  const rows = [
    ['SKATER', PHY.characters[CHARS[state.sel]].name.toUpperCase()],
    ['TOTAL SCORE', String(state.score).padStart(6, '0')],
    ['DRIP TOKENS', String(state.tokens)],
    ['LIVES LEFT', 'x' + state.lives],
    ['STAGES', LEVELS.length + ' / ' + LEVELS.length],
    ['HI SCORE', String(Math.max(hiScore(), state.score)).padStart(6, '0')],
  ];
  rows.forEach(([a, b], i) => {
    drawTextShadow(ctx, a, 170, 92 + i * 15, PAL.cyan);
    drawTextShadow(ctx, b, 380, 92 + i * 15, PAL.yellow, '#07060d', 1, 'right');
  });
  drawTextShadow(ctx, 'GRAND VICTORY PORTAL REACHED', 240, 200, PAL.cyan, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'THANKS FOR PLAYING SK8 SPL@', 240, 216, PAL.white, '#07060d', 1, 'center');
  if (Math.floor(state.frame / 30) % 2 === 0) drawTextShadow(ctx, 'START / SPACE  BACK TO TITLE', 240, 240, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, 'WEAR THE WEIRD', 240, 268, PAL.magenta, '#07060d', 1, 'center');
}

/* ======================================================= LEVEL 5 PORTAL BOSS */
// Multi-phase "Cosmic Overlord" glitch-skate boss. Driven entirely by the level's boss block.
let boss = null, bossShots = [], bossWaves = [];
function resetBoss(lv) {
  bossShots = []; bossWaves = [];
  if (!lv.hasBoss || !lv.boss) { boss = null; return; }
  const b = lv.boss;
  boss = {
    name: b.name || 'BOSS', hp: b.hp || 6, maxHp: b.hp || 6,
    x: b.spawn.x * TS, y: (b.spawn.y + 1) * TS - 40, w: 44, h: 40,
    left: b.arenaLeft * TS, right: (b.arenaRight + 1) * TS,
    triggerX: (b.triggerX != null ? b.triggerX : b.arenaLeft) * TS,
    active: false, state: 'intro', t: 0, dir: -1, vx: 0, hurtT: 0, flash: 0, dead: false, deadT: 0,
    phase: 1, swoopFrom: 0, baseY: (b.spawn.y + 1) * TS - 40, introT: 0,
  };
}
function portalLocked() { return !!(boss && !boss.dead); }
function bossPhase(b) { return b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3; }

function bossHit() {
  const b = boss;
  b.hp--; b.hurtT = 30; b.flash = 30;
  addCombo(b.x + b.w / 2, b.y - 8, 500);
  burst(b.x + b.w / 2, b.y + b.h / 2, [PAL.lime, PAL.magenta, PAL.yellow, PAL.cyan], 30, 4);
  world.shake = 10;
  sfx.splat();
  if (b.hp <= 0) {
    b.dead = true; b.deadT = 0; b.state = 'dead';
    state.score += 5000; popup(b.x, b.y - 16, 'OVERLORD SPLAT! +5000', PAL.yellow);
    bossShots = []; bossWaves = [];
    portal.locked = false;
    popup(portal.x - 8, portal.y - 70, 'PORTAL OPEN!', PAL.lime);
    sfx.powerup();
  } else {
    b.state = 'recover'; b.t = 0;
    b.phase = bossPhase(b);
  }
}

function updateBoss() {
  const b = boss; if (!b) return;
  const P = player;
  // shots & waves live even while... always updated
  for (const s of bossShots) {
    s.x += s.vx; s.y += s.vy; s.t++;
    if (s.kind === 'orb') s.vy += 0.02;
    if (s.x < cam.x - 40 || s.x > cam.x + W + 40 || s.y > H + 20) s.dead = true;
    if (!s.dead && !P.dead && !P.won && overlap(P, { x: s.x - 4, y: s.y - 4, w: 8, h: 8 })) { s.dead = true; hurtPlayer(); }
  }
  bossShots = bossShots.filter((s) => !s.dead);
  for (const wv of bossWaves) {
    wv.x += wv.vx; wv.t++;
    if (wv.x < b.left - 20 || wv.x > b.right + 20) wv.dead = true;
    const box = { x: wv.x - 6, y: wv.groundY - 12, w: 12, h: 12 };
    if (!wv.dead && !P.dead && !P.won && overlap(P, box)) hurtPlayer();
  }
  bossWaves = bossWaves.filter((w) => !w.dead);

  if (b.dead) { b.deadT++; if (b.deadT % 6 === 0 && b.deadT < 90) burst(b.x + Math.random() * b.w, b.y + Math.random() * b.h, [PAL.magenta, PAL.lime, PAL.yellow], 8, 3); return; }
  if (!b.active) {
    if (P.x + P.w > b.triggerX) { b.active = true; b.state = 'intro'; b.t = 0; popup(P.x - 20, P.y - 30, b.name + '!', PAL.magenta); sfx.launch(); }
    return;
  }
  if (P.dead) return;
  b.t++;
  if (b.hurtT > 0) b.hurtT--;
  if (b.flash > 0) b.flash--;
  const ph = bossPhase(b);
  const groundY = 17 * TS;
  const hoverY = groundY - 40 - 46;          // hovering: out of standing reach
  const lowY = groundY - 40 - 6;             // swooped low: stompable with an ollie
  const speed = 0.9 + ph * 0.35;
  const cx = b.x + b.w / 2;

  switch (b.state) {
    case 'intro':
      b.y += (hoverY - b.y) * 0.05;
      if (b.t > 70) { b.state = 'hover'; b.t = 0; }
      break;
    case 'hover': {
      b.x += b.dir * speed * 0.8;
      if (b.x < b.left + 8) { b.x = b.left + 8; b.dir = 1; }
      if (b.x + b.w > b.right - 8) { b.x = b.right - 8 - b.w; b.dir = -1; }
      b.y = hoverY + Math.round(Math.sin(b.t / 14) * 6);
      const period = ph === 1 ? 150 : ph === 2 ? 120 : 95;
      if (b.t > 40 && b.t % period === 0) {
        const pick = (b.t / period | 0) % 3;
        if (ph === 1) b.state = pick === 2 ? 'orbtele' : 'lowtele';
        else if (ph === 2) b.state = pick === 0 ? 'chargetele' : pick === 1 ? 'orbtele' : 'wavetele';
        else b.state = ['chargetele', 'wavetele', 'orbtele', 'lowtele'][pick + ((b.t / period | 0) % 2)];
        b.t = 0;
      }
      break;
    }
    case 'lowtele': // telegraph: flashes, then swoops down and pauses low (vulnerable)
      b.y += (hoverY - 10 - b.y) * 0.1;
      if (b.t > 36) { b.state = 'swoop'; b.t = 0; }
      break;
    case 'swoop':
      b.y += (lowY - b.y) * 0.12;
      // drift toward the player slowly
      b.x += Math.sign((P.x - cx)) * 0.6;
      if (b.t > 30) { b.state = 'low'; b.t = 0; }
      break;
    case 'low':
      b.y = lowY + Math.round(Math.sin(b.t / 6) * 2);
      if (b.t > (ph === 3 ? 70 : 95)) { b.state = 'rise'; b.t = 0; }
      break;
    case 'rise':
      b.y += (hoverY - b.y) * 0.08;
      if (b.t > 30) { b.state = 'hover'; b.t = 0; }
      break;
    case 'orbtele':
      if (b.t > 30) {
        b.state = 'hover'; b.t = 1;
        const n = ph === 3 ? 3 : ph === 2 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const dx = P.x + 8 - cx, dy = P.y + 14 - (b.y + b.h);
          const d = Math.max(1, Math.hypot(dx, dy));
          const spread = (i - (n - 1) / 2) * 0.35;
          bossShots.push({ kind: 'orb', x: cx, y: b.y + b.h - 4, vx: (dx / d) * 2.2 + spread, vy: Math.max(0.4, (dy / d) * 2.2), t: 0 });
        }
        sfx.throw();
      }
      break;
    case 'wavetele':
      if (b.t > 30) { b.state = 'slam'; b.t = 0; }
      break;
    case 'slam': { // drops to the floor and releases ground shockwaves both ways
      b.y += (groundY - 40 - b.y) * 0.2;
      if (b.y >= groundY - 41) {
        b.y = groundY - 40;
        bossWaves.push({ x: cx - 10, vx: -2.4 - ph * 0.3, groundY, t: 0 });
        bossWaves.push({ x: cx + 10, vx: 2.4 + ph * 0.3, groundY, t: 0 });
        world.shake = 8; sfx.bump();
        b.state = 'slamwait'; b.t = 0;
      }
      break;
    }
    case 'slamwait':
      if (b.t > 40) { b.state = 'rise'; b.t = 0; }
      break;
    case 'chargetele':
      b.dir = P.x < cx ? -1 : 1;
      if (b.t > 36) { b.state = 'charge'; b.t = 0; b.y = groundY - 40 - 2; }
      break;
    case 'charge': {
      b.x += b.dir * (3.2 + ph * 0.4);
      if (state.frame % 3 === 0) particles.push({ x: cx - b.dir * 20, y: b.y + b.h - 4, vx: -b.dir * 1.5, vy: -Math.random(), life: 14, c: PAL.magenta, g: 0.05, sz: 2 });
      if (b.x < b.left + 4) { b.x = b.left + 4; b.state = 'stun'; b.t = 0; world.shake = 8; }
      if (b.x + b.w > b.right - 4) { b.x = b.right - 4 - b.w; b.state = 'stun'; b.t = 0; world.shake = 8; }
      break;
    }
    case 'stun': // crashed into the arena edge: dizzy and low = vulnerable
      if (b.t > (ph === 3 ? 60 : 80)) { b.state = 'rise'; b.t = 0; }
      break;
    case 'recover':
      b.y += (hoverY - b.y) * 0.06;
      if (b.t > 40) { b.state = 'hover'; b.t = 0; }
      break;
  }
  b.x = Math.max(b.left, Math.min(b.right - b.w, b.x));

  // player contact
  if (P.won || P.dead || b.state === 'recover' || b.state === 'intro') return;
  const box = { x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - 4 };
  if (!overlap(P, box)) return;
  const vulnerable = b.state === 'low' || b.state === 'swoop' || b.state === 'stun' || b.state === 'slamwait';
  const prevBottom = P.y + P.h - P.vy;
  const fromAbove = P.vy > 0 && prevBottom <= b.y + b.h * 0.55 + 2;
  if (fromAbove && vulnerable) {
    bossHit();
    const ollieHeld = held('ollie') || held('up');
    P.vy = ollieHeld ? PHY.ollie.stompBounceHeld : PHY.ollie.stompBounce;
    P.jumping = false;
  } else if (fromAbove) {
    // armoured top while hovering: bounce off without damage
    P.vy = PHY.ollie.stompBounce * 0.8; P.jumping = false;
    sfx.bump();
  } else if (b.hurtT === 0) hurtPlayer();
}

function drawBoss() {
  const b = boss; if (!b) return;
  const sx = Math.round(b.x - cam.x), sy = Math.round(b.y);
  // shockwaves
  for (const wv of bossWaves) {
    const x = Math.round(wv.x - cam.x), gy = wv.groundY;
    ctx.fillStyle = PAL.magenta; ctx.fillRect(x - 6, gy - 12, 12, 12);
    ctx.fillStyle = PAL.yellow; ctx.fillRect(x - 4, gy - 10, 8, 3);
    ctx.fillStyle = '#ffb0f0'; ctx.fillRect(x - 2, gy - 6, 4, 6);
  }
  for (const s of bossShots) {
    const x = Math.round(s.x - cam.x), y = Math.round(s.y);
    ctx.fillStyle = (s.t % 6) < 3 ? PAL.cyan : PAL.lime; ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.fillStyle = PAL.white; ctx.fillRect(x - 1, y - 2, 2, 2);
  }
  if (b.dead && b.deadT > 90) return;
  if (sx < -60 || sx > W + 20) return;
  const flash = b.flash > 0 && Math.floor(state.frame / 3) % 2 === 0;
  const vuln = b.state === 'low' || b.state === 'swoop' || b.state === 'stun' || b.state === 'slamwait';
  const tele = b.state.endsWith('tele');
  const body = flash ? PAL.white : '#3a0a5a';
  const edge = flash ? PAL.yellow : tele ? (Math.floor(state.frame / 4) % 2 ? PAL.yellow : PAL.magenta) : vuln ? PAL.lime : PAL.magenta;
  // shadow on the ground
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.fillRect(sx + 6, 17 * TS - 2, b.w - 12, 2); ctx.globalAlpha = 1;
  // hover board
  const by = sy + b.h - 6;
  ctx.fillStyle = '#12042a'; ctx.fillRect(sx - 4, by, b.w + 8, 6);
  ctx.fillStyle = PAL.cyan; ctx.fillRect(sx - 4, by, b.w + 8, 1);
  ctx.fillStyle = (state.frame % 8) < 4 ? PAL.lime : PAL.yellow; ctx.fillRect(sx + 4, by + 6, 4, 2); ctx.fillRect(sx + b.w - 8, by + 6, 4, 2);
  // body
  ctx.fillStyle = edge; ctx.fillRect(sx, sy + 6, b.w, b.h - 12);
  ctx.fillStyle = body; ctx.fillRect(sx + 2, sy + 8, b.w - 4, b.h - 16);
  // crown / horns
  ctx.fillStyle = PAL.yellow; ctx.fillRect(sx + 6, sy, 4, 7); ctx.fillRect(sx + b.w - 10, sy, 4, 7); ctx.fillRect(sx + b.w / 2 - 2, sy - 3, 4, 10);
  // giant eye
  const ex = sx + b.w / 2, ey = sy + 20;
  ctx.fillStyle = PAL.white; ctx.fillRect(ex - 11, ey - 7, 22, 14);
  const look = player ? Math.sign(player.x - b.x) : 0;
  ctx.fillStyle = vuln ? PAL.lime : PAL.magenta; ctx.fillRect(ex - 4 + look * 4, ey - 5, 8, 10);
  ctx.fillStyle = '#07060d'; ctx.fillRect(ex - 1 + look * 4, ey - 3, 3, 6);
  // mouth
  ctx.fillStyle = '#07060d'; ctx.fillRect(sx + 10, sy + b.h - 14, b.w - 20, 4);
  ctx.fillStyle = PAL.white; for (let i = 0; i < 4; i++) ctx.fillRect(sx + 12 + i * 6, sy + b.h - 14, 2, 2);
  // glitch slices
  if ((state.frame % 23) < 2 || b.hurtT > 0) {
    ctx.fillStyle = PAL.cyan; ctx.fillRect(sx - 5, sy + 12 + (state.frame % 7), b.w + 10, 2);
    ctx.fillStyle = PAL.magenta; ctx.fillRect(sx + 3, sy + 24 - (state.frame % 5), b.w - 2, 1);
  }
  if (vuln && !b.dead && Math.floor(state.frame / 8) % 2 === 0) drawTextShadow(ctx, 'STOMP!', sx + b.w / 2, sy - 16, PAL.lime, '#07060d', 1, 'center');
  else if (tele && !b.dead) drawTextShadow(ctx, '!', sx + b.w / 2, sy - 16, PAL.yellow, '#07060d', 2, 'center');
  if (b.state === 'stun' && !b.dead) drawTextShadow(ctx, '@', sx + b.w / 2, sy - 14, PAL.yellow, '#07060d', 1, 'center');
}

function drawBossBar() {
  const b = boss; if (!b || !b.active) return;
  const w = 120, x = 240 - w / 2, y = roundMode ? 50 : 24;
  ctx.fillStyle = 'rgba(7,6,13,0.78)'; ctx.fillRect(x - 4, y - 10, w + 8, 20);
  drawTextShadow(ctx, b.name, 240, y - 9, PAL.magenta, '#07060d', 1, 'center');
  for (let i = 0; i < b.maxHp; i++) {
    const cw = Math.floor(w / b.maxHp) - 2;
    ctx.fillStyle = i < b.hp ? (b.flash > 0 ? PAL.white : PAL.lime) : '#3a2a66';
    ctx.fillRect(x + i * (cw + 2), y + 1, cw, 6);
  }
}
