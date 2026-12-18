// Sk8 Spl@ — Level 1 prototype. Fixed 60 Hz logic, 480x320 native canvas.
import { loadSprites, drawFrame, drawFrameScaled, framesOf, PAL } from './sprites.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawText, drawTextShadow, textWidth } from './font.js';

const W = 480, H = 320, TS = 16;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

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
window.addEventListener('keydown', (e) => {
  unlockAudio();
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
  if (P.won) { P.winT++; P.vx *= 0.9; moveActor(P, { oneWay: true }); if (P.winT === 60) sfx.win(); if (P.winT > 150) setScene('win'); return; }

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
  if (!P.won && P.x + P.w > portal.x + 4 && P.x < portal.x + 28 && P.y + P.h > portal.y - 48) {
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
  const target = Math.max(0, Math.min(L.pxW - W, P.x + P.w / 2 - PHY.camera.leadX - 8 + P.face * 20));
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
      e.vx = e.dir * 0.5;
      const wall = moveActor(e);
      if (wall) e.dir = -wall;
      if (e.onGround && !groundBelow(e)) e.dir = -e.dir;
    } else if (e.type === 'slime_hop') {
      e.vy = Math.min(PHY.maxFallSpeed, e.vy + PHY.gravity);
      if (e.onGround) { e.vx = 0; if (e.t % 80 === 0) { e.vy = -3.6; e.dir = (P.x < e.x ? -1 : 1); e.vx = e.dir * 0.8; e.hopVx = e.vx; } }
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
    drawTextShadow(ctx, 'GOAL', sx + 16, portal.y - 58, PAL.cyan, '#07060d', 1, 'center');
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
  drawTextShadow(ctx, 'SCORE', 92, 3, PAL.white);
  drawTextShadow(ctx, String(state.score).padStart(6, '0'), 126, 3, PAL.yellow);
  drawFrame(ctx, fx, 'drip_token_' + (1 + Math.floor(state.frame / 8) % 3), 176, 0);
  drawTextShadow(ctx, 'x' + String(state.tokens).padStart(2, '0'), 192, 3, PAL.cyan);
  if (combo.n > 1) drawTextShadow(ctx, 'COMBO x' + combo.n, 222, 3, PAL.magenta);
  else if (player.mega) drawTextShadow(ctx, 'MEGA', 232, 3, Math.floor(state.frame / 8) % 2 ? PAL.lime : PAL.yellow);
  drawTextShadow(ctx, 'TIME', 300, 3, PAL.white);
  drawTextShadow(ctx, String(Math.max(0, state.time)).padStart(3, '0'), 328, 3, state.time < 60 ? PAL.orange : PAL.yellow);
  drawTextShadow(ctx, 'x' + state.lives, 356, 3, PAL.white);
  for (let i = 0; i < Math.min(3, 0); i++) {}
  drawTextShadow(ctx, isMuted() ? 'MUTED' : 'LV 1', 440, 3, isMuted() ? PAL.orange : PAL.purple);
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
  drawTextShadow(ctx, st.flavour.toUpperCase(), W / 2, 253, PAL.cyan, '#07060d', 1, 'center');
  if (Math.floor(state.frame / 30) % 2 === 0) drawTextShadow(ctx, 'PRESS START / SPACE TO SKATE', W / 2, 271, PAL.yellow, '#07060d', 1, 'center');
  drawTextShadow(ctx, '< > CHOOSE SKATER    LEVEL 1', W / 2, 284, '#b9a8ff', '#07060d', 1, 'center');
  drawTextShadow(ctx, 'ARROWS/WASD MOVE   SPACE/Z OLLIE   X/SHIFT SPLAT', W / 2, 296, '#7a6aa0', '#07060d', 1, 'center');
}

function updateTitle() {
  if (hit('left')) { state.sel = (state.sel + 2) % 3; sfx.select(); }
  if (hit('right')) { state.sel = (state.sel + 1) % 3; sfx.select(); }
  for (const c of clickQueue) {
    const vx = c.x, vy = c.y;
    if (vy >= 108 && vy <= 242) {
      CHARS.forEach((_, i) => { const cx = 90 + i * 150; if (vx >= cx - 60 && vx <= cx + 60) { if (state.sel === i) startGame(); else { state.sel = i; sfx.select(); } } });
    } else if (vy > 242) startGame();
  }
  if (anyHit('start', 'ollie', 'splat')) startGame();
}
function startGame() { sfx.start(); resetWorld(true); setScene('play'); }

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
  drawTextShadow(ctx, 'SELECT  SWITCH SKATER', 240, 184, PAL.white, '#07060d', 1, 'center');
}

function drawEnd(win) {
  drawBackground();
  drawOverlayBox(70, 40, 340, 240, win ? PAL.lime : PAL.magenta);
  if (win) {
    if (ART && ART.logo) ctx.drawImage(ART.logo, 0, 0, 192, 64, 240 - 96, 46, 192, 64);
    else bigLogo(240, 52, 3);
    drawTextShadow(ctx, 'LEVEL 1 CLEAR!', 240, 92, PAL.lime, '#07060d', 2, 'center');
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
  if (anyHit('start', 'ollie', 'splat') || clickQueue.some((c) => c.y < 200)) { sfx.start(); resetWorld(true); setScene('play'); }
  else if (hit('select') || clickQueue.some((c) => c.y >= 200)) { setScene('title'); sfx.select(); }
}

/* -------------------------------------------------------------- FLOW */
const clickQueue = [];
function setScene(s) { state.scene = s; state.sceneT = 0; }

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
      updateEnemies(); updateProjectiles(); updateFx();
      break;
    case 'pause':
      if (hit('pause') || hit('start') || hit('ollie')) setScene('play');
      else if (hit('restart')) { resetWorld(true); setScene('play'); }
      else if (hit('select')) setScene('title');
      break;
    case 'win': case 'gameover': updateEnd(); break;
  }
  endFrameInput();
}

function render() {
  ctx.save();
  if (world && world.shake > 0 && (state.scene === 'play')) ctx.translate((state.frame % 2) * 2 - 1, 0);
  if (state.scene === 'title') { drawTitle(); ctx.restore(); return; }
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
  if (state.scene === 'play' && state.sceneT < 120) {
    ctx.globalAlpha = Math.min(1, (120 - state.sceneT) / 30);
    drawTextShadow(ctx, 'LEVEL 1 - NEON DRIP ALLEY', 240, 120, PAL.lime, '#07060d', 2, 'center');
    drawTextShadow(ctx, PHY.characters[CHARS[state.sel]].name.toUpperCase(), 240, 142, PAL.cyan, '#07060d', 1, 'center');
    ctx.globalAlpha = 1;
  }
}

/* --------------------------------------------------- BEZEL / SCALING */
const stage = document.getElementById('stage');
const bezel = document.getElementById('bezel');
function layout() {
  const bez = document.body.classList.contains('bezel-on');
  const bw = bez ? 250 : 0, bh = bez ? 70 : 0;
  const availW = window.innerWidth - 8, availH = window.innerHeight - 8;
  let s = Math.min(availW / (W + bw), availH / (H + bh));
  if (s >= 1) s = Math.floor(s);
  stage.style.transform = 'scale(' + s + ')';
}
window.addEventListener('resize', layout);

function bindBezelButtons() {
  document.querySelectorAll('[data-btn]').forEach((el) => {
    const b = el.dataset.btn;
    const down = (e) => { e.preventDefault(); unlockAudio(); el.classList.add('pressed');
      if (b === 'bezel') { toggleBezel(); return; }
      if (b === 'mute') { toggleMute(); return; }
      touch[b] = true; touchPressed[b] = true; try { el.setPointerCapture(e.pointerId); } catch {} };
    const up = (e) => { el.classList.remove('pressed'); if (b !== 'bezel' && b !== 'mute') touch[b] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  document.getElementById('bezelToggle').addEventListener('click', toggleBezel);
}
function toggleBezel() { document.body.classList.toggle('bezel-on'); layout(); try { localStorage.setItem('sk8splat_bezel', document.body.classList.contains('bezel-on') ? '1' : '0'); } catch {} }

canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  clickQueue.push({ x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) });
  if (state.scene === 'pause') setScene('play');
});

/* -------------------------------------------------------------- BOOT */
async function boot() {
  try { if (localStorage.getItem('sk8splat_bezel') === '0') document.body.classList.remove('bezel-on'); } catch {}
  bindBezelButtons();
  layout();
  const [phy, lv, spr] = await Promise.all([loadJSON('./data/physics.json'), loadJSON('./data/level1.json'), loadSprites()]);
  PHY = phy; LEVEL = lv; SPR = spr.sheets; ART = spr;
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
    sprites: spr.report, press: (a) => { touch[a] = true; touchPressed[a] = true; }, release: (a) => { touch[a] = false; },
    hold: (a, v) => { touch[a] = v; }, scene: () => state.scene, level: LEVEL, physics: PHY,
  };
  document.body.dataset.ready = '1';
}
boot().catch((e) => { console.error(e); ctx.fillStyle = '#f0f'; drawText(ctx, 'LOAD ERROR', 10, 10); });
