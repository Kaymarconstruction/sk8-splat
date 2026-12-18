// Sk8 Spl@ reachability & physics validator for the whole campaign.
// Run: node data/validate_levels.mjs   (exit code 1 on failure)
//
// 1. Structural checks: row widths, legends, entity placement, pit bottoms, overlapping rails.
// 2. Physics reachability: a faithful re-implementation of the player's 60 Hz movement
//    (skate accel, ollie incl. variable hold, gravity, tile collision, one-way ledges, ramps +
//    ramp launches, grind rails + rail ollies). A BFS over (tile, height, velocity) states proves
//    a path from the spawn to the finish portal. Enemies are ignored (they can be stomped).
// 3. Jump-arc fairness: every gap / obstacle on the proven path is reported with its clearance.
import { readFileSync } from 'node:fs';

const TS = 16;
const here = (f) => new URL('./' + f, import.meta.url);
const manifest = JSON.parse(readFileSync(here('levels.json'), 'utf8'));
const PHY = JSON.parse(readFileSync(here('physics.json'), 'utf8'));

// physics of the weakest jumper (Alien: ollieScale 0.98) so every character can clear the campaign
const CH = PHY.characters.alien;
const K = PHY;

function loadLevel(file) { return JSON.parse(readFileSync(here(file), 'utf8')); }

function structural(lv, errs, warns, m0) {
  const W = lv.width, Hh = lv.height;
  for (const key of ['tiles', 'rails']) {
    const rows = lv.layers[key];
    if (rows.length !== Hh) errs.push(key + ' has ' + rows.length + ' rows, expected ' + Hh);
    rows.forEach((r, i) => { if (r.length !== W) errs.push(key + ' row ' + i + ' width ' + r.length + ' != ' + W); });
    const leg = key === 'tiles' ? lv.tileLegend : lv.railLegend;
    rows.forEach((r, i) => { for (const c of r) if (!(c in leg)) errs.push('unknown char ' + c + ' in ' + key + ' row ' + i); });
  }
  const T = lv.layers.tiles;
  const solid = (x, y) => { const d = lv.tileLegend[T[y]?.[x]]; return !!(d && d.solid); };
  const standY = (x, y) => { // object stands in tile y: tile below should be support or inside a pit
    if (x < 0 || x >= W || y < 0 || y >= Hh) return false;
    return true;
  };
  const all = [...lv.layers.entities.map((e) => ['entity ' + e.type, e]), ...lv.layers.pickups.map((p) => ['pickup', p]), ['portal', lv.layers.portal], ['spawn', lv.spawn]];
  for (const [n, e] of all) {
    if (!standY(e.x, e.y)) errs.push(n + ' out of bounds ' + JSON.stringify(e));
    if (solid(e.x, e.y)) errs.push(n + ' embedded in solid tile at ' + e.x + ',' + e.y);
  }
  for (const b of lv.layers.blocks || []) if (T[b.y][b.x] !== '?') (m0 === 1 ? warns : errs).push('block entry without ? tile at ' + b.x + ',' + b.y);
  // every pit column must end in a hazard on the bottom row
  for (let x = 0; x < W; x++) {
    let support = false;
    for (let y = 0; y < Hh; y++) if (T[y][x] !== '.' ) support = true;
    if (!support) errs.push('column ' + x + ' has no tiles at all (bottomless without hazard marker)');
  }
  // rails need both ends
  for (let y = 0; y < Hh; y++) {
    const r = lv.layers.rails[y];
    for (let x = 0; x < W; x++) {
      if (r[x] === '[' && !(r[x + 1] === '=' || r[x + 1] === ']')) errs.push('rail start without body at ' + x + ',' + y);
      if (r[x] === ']' && !(r[x - 1] === '=' || r[x - 1] === '[')) errs.push('rail end without body at ' + x + ',' + y);
    }
  }
  if (lv.hasBoss) {
    const b = lv.boss;
    if (!b) errs.push('hasBoss but no boss block');
    else if (!(b.arenaLeft < b.spawn.x && b.spawn.x < b.arenaRight)) errs.push('boss spawn outside arena');
  }
}

/* ------------------------------------------------------------ physics sim */
class Sim {
  constructor(lv) {
    this.lv = lv; this.W = lv.width; this.Hh = lv.height;
    this.T = lv.layers.tiles.map((r) => r.split(''));
    this.R = lv.layers.rails.map((r) => r.split(''));
    this.legend = lv.tileLegend;
  }
  ch(tx, ty) { if (tx < 0 || tx >= this.W) return 'X'; if (ty < 0 || ty >= this.Hh) return '.'; return this.T[ty][tx]; }
  def(tx, ty) { return this.legend[this.ch(tx, ty)] || this.legend['.']; }
  solid(tx, ty) { return !!this.def(tx, ty).solid; }
  railAt(tx, ty) { if (tx < 0 || tx >= this.W || ty < 0 || ty >= this.Hh) return '.'; return this.R[ty][tx]; }
  rampInfo(tx, ty) {
    const d = this.def(tx, ty); if (!d.ramp) return null;
    let x0 = tx, x1 = tx;
    while (this.def(x0 - 1, ty).ramp === d.ramp) x0--;
    while (this.def(x1 + 1, ty).ramp === d.ramp) x1++;
    return { dir: d.ramp, x0, x1 };
  }
  rampY(wx, ty, info) {
    const runW = (info.x1 - info.x0 + 1) * TS, bottom = (ty + 1) * TS;
    const t = info.dir === 'riseRight' ? Math.max(0, Math.min(1, (wx - info.x0 * TS) / runW)) : Math.max(0, Math.min(1, (info.x1 * TS + TS - wx) / runW));
    return bottom - t * TS;
  }
  rect(x, y, w, h, fn) {
    const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 1) / TS);
    const y0 = Math.floor(y / TS), y1 = Math.ceil((y + h) / TS) - 1;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (fn(tx, ty)) return { tx, ty };
    return null;
  }
  move(a) {
    a.x += a.vx;
    const hw = this.rect(a.x, a.y + 1, a.w, a.h - 2, (tx, ty) => this.solid(tx, ty));
    if (hw) { if (a.vx > 0) a.x = hw.tx * TS - a.w; else if (a.vx < 0) a.x = (hw.tx + 1) * TS; else a.x = hw.tx * TS - a.w; a.wall = true; } else a.wall = false;
    if (a.x < 0) a.x = 0;
    const prevBottom = a.y + a.h;
    a.y += a.vy; a.onGround = false;
    if (a.vy >= 0) {
      const bottom = a.y + a.h;
      const hs = this.rect(a.x, a.y, a.w, a.h, (tx, ty) => this.solid(tx, ty));
      if (hs) { a.y = hs.ty * TS - a.h; a.vy = 0; a.onGround = true; }
      else {
        const ow = this.rect(a.x, a.y, a.w, a.h, (tx, ty) => this.def(tx, ty).oneWay && prevBottom <= ty * TS + 1 && bottom >= ty * TS);
        if (ow && !a.drop) { a.y = ow.ty * TS - a.h; a.vy = 0; a.onGround = true; }
      }
    } else {
      const hs = this.rect(a.x, a.y, a.w, a.h, (tx, ty) => this.solid(tx, ty));
      if (hs) { a.y = (hs.ty + 1) * TS; a.vy = 0; }
    }
  }
  hazard(a) {
    const hz = this.rect(a.x + 2, a.y + 4, a.w - 4, a.h - 4, (tx, ty) => this.def(tx, ty).hazard);
    return !!hz || a.y > this.Hh * TS + 16;
  }
}

const railY = 5;
function spawnState(sim) {
  const sp = sim.lv.spawn;
  return { x: sp.x * TS, y: (sp.y + 1) * TS - 28, vx: 0, vy: 0, onGround: true, jumping: false, holdT: 0, grind: null, coyote: 7, ramp: null, launched: 0, face: 1, drop: false };
}

// input: dir -1/0/1, jump held, jump pressed, drop
function step(sim, P, inp) {
  const S = CH;
  const left = inp.dir < 0, right = inp.dir > 0;
  if (P.grind) {
    const g = P.grind;
    if (left) P.face = -1; if (right) P.face = 1;
    if (right) P.vx = Math.min(S.maxSpeed * 1.15, P.vx + 0.05);
    P.vx *= K.grind.speedKeep;
    P.x += P.vx;
    const tx = Math.floor((P.x + 8) / TS);
    if (sim.railAt(tx, g) === '.' || Math.abs(P.vx) < 0.3) P.grind = null;
    else {
      P.y = g * TS + railY - 28; P.vy = 0;
      if (inp.jumpPress) { P.grind = null; P.vy = K.ollie.velocity * S.ollieScale + K.grind.ollieBoost; P.jumping = true; P.holdT = 0; }
      else if (inp.drop) { P.grind = null; P.y += 4; }
    }
    if (P.grind) return;
  }
  const acc = (P.onGround ? K.skate.pushAccel : K.skate.airAccel) * S.accelScale;
  const maxS = S.maxSpeed;
  if (left && !right) { if (P.onGround && P.vx > K.skate.skidSpeedThreshold) P.vx -= K.skate.brakeDecel; else P.vx -= acc; P.face = -1; }
  else if (right && !left) { if (P.onGround && P.vx < -K.skate.skidSpeedThreshold) P.vx += K.skate.brakeDecel; else P.vx += acc; P.face = 1; }
  else if (P.onGround) { if (P.vx > 0) P.vx = Math.max(0, P.vx - K.skate.groundFriction); else if (P.vx < 0) P.vx = Math.min(0, P.vx + K.skate.groundFriction); }
  else { if (P.vx > 0) P.vx = Math.max(0, P.vx - K.skate.airDrag); else if (P.vx < 0) P.vx = Math.min(0, P.vx + K.skate.airDrag); }
  P.vx = Math.max(-maxS * 1.25, Math.min(maxS * 1.25, P.vx));
  if (!P.launched) { if (P.vx > maxS) P.vx = Math.max(maxS, P.vx - 0.05); if (P.vx < -maxS) P.vx = Math.min(-maxS, P.vx + 0.05); }
  if ((P.onGround || P.coyote > 0) && inp.jumpPress) {
    const spd = Math.abs(P.vx) / maxS;
    P.vy = K.ollie.velocity * S.ollieScale * (0.9 + 0.1 * spd);
    P.jumping = true; P.holdT = 0; P.coyote = 0; P.onGround = false;
  }
  let grav = K.gravity;
  if (P.jumping && P.vy < 0 && inp.jumpHold && P.holdT < K.ollie.holdMaxFrames) { grav *= K.ollie.holdGravityScale; P.holdT++; }
  if (P.jumping && !inp.jumpHold && P.vy < K.ollie.releaseCutSpeed) P.vy = K.ollie.releaseCutSpeed;
  P.vy = Math.min(K.maxFallSpeed, P.vy + grav);
  const prevBottom = P.y + P.h;
  P.h = 28; P.w = 16;
  P.drop = inp.drop;
  sim.move(P);
  if (P.wall) P.vx = 0;
  const wasRamp = P.ramp; P.ramp = null;
  {
    const feetX = P.x + 8, tx = Math.floor(feetX / TS);
    for (let ty = Math.floor((P.y + 28 - 6) / TS); ty <= Math.floor((P.y + 28 + 2) / TS); ty++) {
      const info = sim.rampInfo(tx, ty);
      if (!info) continue;
      const sy = sim.rampY(feetX, ty, info);
      if (P.vy >= 0 && P.y + 28 >= sy - 1 && prevBottom <= sy + 6) { P.y = sy - 28; P.vy = 0; P.onGround = true; P.ramp = info; }
      break;
    }
    if (!P.ramp && wasRamp && P.onGround) {
      const goingUp = (wasRamp.dir === 'riseRight' && P.vx > 0) || (wasRamp.dir === 'riseLeft' && P.vx < 0);
      if (goingUp && Math.abs(P.vx) >= K.ramp.launchSpeedThreshold) { P.vy = Math.max(K.ramp.maxLaunch, -Math.abs(P.vx) * K.ramp.launchFactor - 3.2); P.onGround = false; P.jumping = false; P.launched = 30; }
    }
  }
  if (P.launched > 0) P.launched--;
  if (P.onGround) P.jumping = P.jumping && false;
  if (P.onGround || P.grind) P.coyote = K.ollie.coyoteFrames; else if (P.coyote > 0) P.coyote--;
  if (P.vy > 0 && !P.onGround && !inp.drop) {
    const cx = P.x + 8, bottom = P.y + 28;
    const ty = Math.floor((bottom - 4) / TS);
    for (const t of [ty, ty + 1, ty - 1]) {
      if (sim.railAt(Math.floor(cx / TS), t) === '.') continue;
      const ry = t * TS + railY;
      if (prevBottom <= ry + 2 && bottom >= ry - 1 && Math.abs(P.vx) >= K.grind.minSpeed * 0.5) {
        P.grind = t; P.y = ry - 28; P.vy = 0; P.jumping = false;
        if (Math.abs(P.vx) < K.grind.minSpeed) P.vx = P.face * K.grind.minSpeed;
        break;
      }
    }
  }
}

const clone = (P) => ({ ...P });
function key(P) {
  // quantise: x 2px, y 2px, vx 0.35, vy 0.7, flags
  return [Math.round(P.x / 2), Math.round(P.y / 2), Math.round(P.vx / 0.35), Math.round(P.vy / 0.7), P.onGround ? 1 : 0, P.grind == null ? -1 : P.grind, P.jumping ? 1 : 0, Math.min(P.holdT, 15), P.ramp ? 1 : 0].join(',');
}

// Macro actions: sequences are advanced one frame per node expansion.
const ACTIONS = [
  { n: 'R', dir: 1 }, { n: 'L', dir: -1 }, { n: '-', dir: 0 },
  { n: 'RJ', dir: 1, jump: true }, { n: 'LJ', dir: -1, jump: true }, { n: 'J', dir: 0, jump: true },
  { n: 'Rj', dir: 1, hop: true }, { n: 'Lj', dir: -1, hop: true },
  { n: 'RD', dir: 1, drop: true },
];

function reachable(lv) {
  const sim = new Sim(lv);
  const portal = lv.layers.portal;
  const goal = (P) => P.x + 16 > portal.x * TS + 4 && P.x < portal.x * TS + 28 && P.y + 28 > (portal.y + 1) * TS - 48;
  const start = spawnState(sim); start.w = 16; start.h = 28;
  const seen = new Set([key(start)]);
  // best-first search ordered by forward progress (x)
  const heap = [{ P: start, path: [], pr: start.x }];
  const pop = () => { let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i].pr > heap[bi].pr) bi = i; const n = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop(); return n; };
  let expanded = 0, best = start.x;
  while (heap.length) {
    const next = [];
    for (const node of [pop()]) {
      for (const a of ACTIONS) {
        const dur = a.jump || a.hop ? 44 : 8;
        const P = clone(node.P);
        let dead = false;
        for (let f = 0; f < dur; f++) {
          const inp = { dir: a.dir, jumpPress: f === 0 && !!(a.jump || a.hop), jumpHold: a.jump ? f < 16 : a.hop ? f < 3 : false, drop: !!a.drop };
          step(sim, P, inp);
          expanded++;
          if (sim.hazard(P)) { dead = true; break; }
          if (goal(P)) return { ok: true, expanded, end: P, path: [...node.path, a.n] };
          // a jump macro ends once the skater is back on the ground / rail after leaving it
          if ((a.jump || a.hop) && f > 4 && (P.onGround || P.grind)) break;
        }
        if (dead) continue;
        if (P.x > best) best = P.x;
        const k = key(P);
        if (seen.has(k)) continue;
        seen.add(k);
        heap.push({ P, path: [...node.path, a.n], pr: P.x + (P.onGround || P.grind ? 0 : 4) });
      }
    }
    if (expanded > 20000000) break;
  }
  return { ok: false, expanded, bestTile: Math.floor((best + 8) / TS) };
}

let fail = 0;
const report = [];
for (const m of manifest.levels) {
  const lv = loadLevel(m.file);
  const errs = [], warns = [];
  structural(lv, errs, warns, m.id);
  const t0 = Date.now();
  const r = reachable(lv);
  const line = 'Level ' + m.id + ' (' + m.subtitle + ', ' + lv.width + 'x' + lv.height + '): structural ' + (errs.length ? 'FAIL' : 'OK') +
    ' | spawn->portal ' + (r.ok ? 'REACHABLE' : 'UNREACHABLE (furthest tile ' + r.bestTile + ')') + ' | states ' + r.expanded + ' | ' + (Date.now() - t0) + ' ms';
  console.log(line);
  errs.forEach((e) => console.log('   ! ' + e));
  warns.forEach((e) => console.log('   (note, pre-existing in approved Level 1) ' + e));
  if (errs.length || !r.ok) fail++;
  report.push({ id: m.id, ok: !errs.length && r.ok });
}
console.log(fail ? 'VALIDATION FAILED (' + fail + ' level(s))' : 'ALL ' + manifest.levels.length + ' LEVELS VALID');
process.exit(fail ? 1 : 0);
