// Sk8 Spl@ sprite loader + procedural neon-on-black fallback art.
// Tries ../art/manifest.json first, then data/sprites.json. For each sheet it tries to load
// the PNG from the art folder (then from prototype/assets/). If that fails, it paints a
// procedural sheet with identical frame size / frame order onto an offscreen canvas.

export const PAL = {
  void: '#07060d', lime: '#5cff3b', cyan: '#00f5ff', magenta: '#ff2bd6',
  yellow: '#ffe838', purple: '#7b3bff', orange: '#ff7a18',
  white: '#f4f4ff', dark: '#14102a', brown: '#8a4a22', brownD: '#4e2710', brownL: '#b86a32',
  fur: '#2a1a2e', bone: '#e8f6d8', boneD: '#8fb08a', pink: '#ff7ae8',
};

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

// tiny pixel painter bound to a frame origin
function pen(g, ox, oy) {
  const p = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
  p.rows = (rows, map, dx = 0, dy = 0) => {
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = map[r[x]]; if (c) p(x + dx, y + dy, c); } });
  };
  return p;
}

/* ------------------------------------------------------------------ TILES */
function drawTiles(g) {
  const T = (i) => pen(g, (i % 8) * 16, Math.floor(i / 8) * 16);
  // 0 ground top: dark rock with neon slime crust + drips
  {
    const p = T(0);
    p(0, 0, '#1a1230', 16, 16);
    for (let x = 0; x < 16; x++) { p(x, 0, PAL.lime); p(x, 1, '#2fbf2a'); }
    p(0, 2, PAL.lime, 16, 1);
    // drips
    [2, 7, 12].forEach((x, i) => { const len = [4, 6, 3][i]; p(x, 3, PAL.lime, 2, len); p(x, 3 + len, '#2fbf2a', 2, 1); p(x, 3, '#c8ffb0', 1, 1); });
    // rock speckles
    [[1, 9], [5, 11], [10, 8], [14, 12], [8, 14], [3, 14], [12, 14]].forEach(([x, y]) => p(x, y, '#3a2a66'));
    [[6, 8], [11, 12], [1, 13]].forEach(([x, y]) => p(x, y, PAL.purple));
  }
  // 1 ground fill
  {
    const p = T(1);
    p(0, 0, '#120c22', 16, 16);
    for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 0 : 4; x < 16; x += 8) { p(x, y, '#2a1d4a', 3, 1); p(x, y + 1, '#221640', 3, 2); }
    p(4, 6, PAL.purple); p(12, 13, '#3b2a80');
  }
  // 2 breakable brick
  {
    const p = T(2);
    p(0, 0, PAL.magenta, 16, 16);
    p(1, 1, '#a3168e', 14, 14);
    p(1, 1, '#ff7ae8', 14, 1);
    for (let y = 4; y < 16; y += 4) p(0, y, PAL.magenta, 16, 1);
    p(7, 1, PAL.magenta, 1, 3); p(3, 5, PAL.magenta, 1, 3); p(11, 5, PAL.magenta, 1, 3);
    p(7, 9, PAL.magenta, 1, 3); p(3, 13, PAL.magenta, 1, 3); p(11, 13, PAL.magenta, 1, 3);
    p(2, 2, '#ffb0f0'); p(9, 6, '#ffb0f0');
  }
  // 3,4 drip block ? (2 pulse frames)
  for (const [i, glow] of [[3, PAL.yellow], [4, '#fff6a8']]) {
    const p = T(i);
    p(0, 0, glow, 16, 16);
    p(1, 1, '#b36a00', 14, 14);
    p(1, 1, PAL.orange, 14, 1); p(1, 1, PAL.orange, 1, 14);
    p(0, 0, PAL.void); p(15, 0, PAL.void); p(0, 15, PAL.void); p(15, 15, PAL.void);
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => p(x, y, glow));
    // question mark
    const q = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
    q.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') p(6 + x, 4 + y, i === 3 ? PAL.yellow : '#ffffff'); });
    p(6, 14, PAL.lime, 2, 2); // drip
  }
  // 5 used block
  {
    const p = T(5);
    p(0, 0, '#5a4a80', 16, 16);
    p(1, 1, '#241a3c', 14, 14);
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => p(x, y, '#7a6aa0'));
  }
  // 6 hard block
  {
    const p = T(6);
    p(0, 0, PAL.cyan, 16, 16);
    p(1, 1, '#0b3a55', 14, 14);
    p(2, 2, '#11607f', 12, 1); p(2, 2, '#11607f', 1, 12);
    p(3, 3, '#1d8fb0', 4, 4); p(9, 9, '#1d8fb0', 4, 4);
    p(0, 0, PAL.void); p(15, 0, PAL.void); p(0, 15, PAL.void); p(15, 15, PAL.void);
  }
  // 7 neon platform (one-way)
  {
    const p = T(7);
    p(0, 0, PAL.cyan, 16, 2);
    p(0, 2, '#0a7f99', 16, 1);
    p(0, 3, PAL.cyan, 1, 2); p(15, 3, PAL.cyan, 1, 2);
    [4, 10].forEach((x) => { p(x, 3, PAL.magenta, 2, 3); p(x, 6, '#a3168e', 1, 1); });
  }
  // 8,9,10 ramp rise right: heights 5, 10, 16 at right edge; surface rises left->right
  [[8, 0, 5], [9, 5, 10], [10, 10, 16]].forEach(([i, h0, h1]) => {
    const p = T(i);
    for (let x = 0; x < 16; x++) {
      const top = Math.round(16 - (h0 + (h1 - h0) * (x + 0.5) / 16));
      p(x, top, PAL.orange, 1, 16 - top);
      p(x, top, PAL.yellow);
      if (top + 1 < 16) p(x, top + 1, '#c4550a');
      if (x % 5 === 2 && top + 4 < 16) p(x, top + 4, '#7a2f08', 2, 1);
    }
  });
  // 11 spikes
  {
    const p = T(11);
    for (let s = 0; s < 4; s++) {
      const bx = s * 4;
      for (let y = 0; y < 12; y++) {
        const half = Math.floor((y / 12) * 2);
        p(bx + 2 - half, 4 + y, PAL.cyan, half * 2, 1);
      }
      p(bx + 1, 9, '#bffcff');
    }
    p(0, 15, '#7b3bff', 16, 1);
  }
  // 12,13 acid
  for (const [i, off] of [[12, 0], [13, 2]]) {
    const p = T(i);
    p(0, 2, '#1f7a1a', 16, 14);
    p(0, 3, PAL.lime, 16, 13);
    for (let x = 0; x < 16; x++) { const y = 1 + ((x + off) % 4 < 2 ? 0 : 1); p(x, y, '#b6ff8a'); p(x, y + 1, PAL.lime); }
    p(3 + off, 7, '#d8ffc0', 2, 1); p(11 - off, 11, '#d8ffc0', 2, 1);
  }
  // 14 rail, 15 rail post
  {
    const p = T(14);
    p(0, 6, PAL.magenta, 16, 2);
    p(0, 6, '#ffb0f0', 16, 1);
    p(0, 8, '#7a0f66', 16, 1);
  }
  {
    const p = T(15);
    p(0, 6, PAL.magenta, 16, 2); p(0, 6, '#ffb0f0', 16, 1);
    p(7, 9, PAL.purple, 2, 7);
  }
}

/* --------------------------------------------------------------- SKATERS */
// Pose offsets per frame: [bob, lean, armMode, boardTilt]
const POSES = {
  idle:    { bob: 0, legB: 0 },
  skate_1: { bob: 0, legB: 0 },
  skate_2: { bob: 1, legB: 1 },
  ollie:   { bob: -2, tuck: true },
  fall:    { bob: -1 },
  grind:   { bob: 0, grind: true },
  throw:   { bob: 0, throwArm: true },
  hurt:    { bob: 1, hurt: true },
  crouch:  { bob: 4, crouch: true },
  push:    { bob: 1, push: true },
  win:     { bob: -1, win: true },
  skid:    { bob: 1, skid: true },
};

function board(p, pose, deck, deckD, wheel) {
  const y = 28;
  if (pose.ollie) {
    // tilted board
    p(6, 28, deckD, 4, 1); p(9, 27, deck, 12, 2); p(20, 26, deckD, 5, 1); p(24, 25, deck, 2, 1);
    p(10, 29, '#222', 3, 2); p(19, 28, '#222', 3, 2); p(11, 29, wheel); p(20, 28, wheel);
    return;
  }
  p(5, y, deckD, 2, 1); p(25, y, deckD, 2, 1);          // kicktail tips up
  p(6, y + 1, deck, 20, 2);
  p(4, y + 1, deck, 2, 1); p(26, y + 1, deck, 2, 1);
  p(7, y + 1, '#ffffff', 3, 1);
  p(13, y + 2, PAL.lime, 6, 1);                           // drip graphic
  p(9, y + 3, '#111', 3, 1); p(20, y + 3, '#111', 3, 1);
  p(10, y + 3, wheel, 1, 1); p(21, y + 3, wheel, 1, 1);
}

function legs(p, pose, col, shoe, shoeD) {
  const b = pose.bob || 0;
  if (pose.tuck) {
    p(10, 23 + b, col, 4, 3); p(18, 23 + b, col, 4, 3);
    p(9, 25 + b, shoe, 6, 2); p(17, 25 + b, shoe, 6, 2);
    return;
  }
  if (pose.crouch) {
    p(9, 24, col, 5, 3); p(18, 24, col, 5, 3);
    p(8, 26, shoe, 7, 2); p(17, 26, shoe, 7, 2);
    return;
  }
  const lb = pose.legB || 0;
  if (pose.push) {
    p(12, 23 + b, col, 4, 5); p(9, 27 + b, shoe, 7, 2);
    p(19, 24 + b, col, 3, 5); p(20, 29, shoeD, 4, 2); // pushing foot on ground
    return;
  }
  p(11, 23 + b, col, 4, 5 - lb); p(18, 23 + b, col, 4, 5);
  p(9, 27 + b - lb, shoe, 7, 2); p(17, 27 + b, shoe, 7, 2);
  p(9, 28 + b - lb, shoeD, 7, 1); p(17, 28 + b, shoeD, 7, 1);
}

function arms(p, pose, col, hand, y0) {
  const b = pose.bob || 0;
  if (pose.throwArm) { p(20, y0 + b - 1, col, 7, 3); p(26, y0 + b - 2, hand, 3, 3); p(6, y0 + 1 + b, col, 4, 4); return; }
  if (pose.win) { p(6, y0 - 5 + b, col, 3, 6); p(6, y0 - 7 + b, hand, 3, 3); p(23, y0 - 5 + b, col, 3, 6); p(23, y0 - 7 + b, hand, 3, 3); return; }
  if (pose.hurt) { p(4, y0 - 3 + b, col, 4, 4); p(24, y0 - 3 + b, col, 4, 4); return; }
  if (pose.grind) { p(4, y0 + b, col, 5, 3); p(23, y0 + b, col, 5, 3); return; }
  // outstretched for balance
  p(5, y0 + b, col, 5, 3); p(3, y0 + 1 + b, hand, 3, 3);
  p(22, y0 + b, col, 5, 3); p(26, y0 + 1 + b, hand, 3, 3);
}

function drawSquatch(p, pose) {
  const b = pose.bob || 0;
  board(p, pose, PAL.magenta, '#a3168e', PAL.lime);
  legs(p, pose, PAL.brownD, '#3a2418', '#1d100a');
  // furry body
  p(8, 15 + b, PAL.brownD, 16, 9);
  p(9, 15 + b, PAL.brown, 14, 8);
  p(12, 17 + b, PAL.brownL, 8, 5);            // chest
  p(7, 16 + b, PAL.brownD, 2, 6); p(23, 16 + b, PAL.brownD, 2, 6);
  arms(p, pose, PAL.brown, '#3a2418', 17);
  // head
  p(8, 6 + b, PAL.brownD, 17, 10);
  p(9, 7 + b, PAL.brown, 15, 8);
  p(6, 9 + b, PAL.brownD, 2, 4); p(25, 9 + b, PAL.brownD, 2, 4); // ears/fur
  // face
  p(12, 9 + b, '#1a0f22', 11, 5);
  if (pose.hurt) { p(14, 11 + b, PAL.lime, 2, 1); p(19, 11 + b, PAL.lime, 2, 1); }
  else { p(14, 10 + b, PAL.lime, 2, 3); p(19, 10 + b, PAL.lime, 2, 3); p(15, 10 + b, '#d8ffc8', 1, 1); p(20, 10 + b, '#d8ffc8', 1, 1); }
  p(16, 13 + b, '#3a2418', 3, 1);
  p(14, 14 + b, '#ffffff', 6, 1); // grin
  // rainbow drip beanie
  const bands = [PAL.magenta, PAL.purple, PAL.cyan, PAL.lime, PAL.yellow];
  bands.forEach((c, i) => p(8, 1 + i + b, c, 17, 1));
  p(10, 0 + b, PAL.magenta, 13, 1);
  p(7, 6 + b, PAL.yellow, 19, 2);             // brim
  p(9, 8 + b, PAL.lime, 2, 3); p(22, 8 + b, PAL.orange, 2, 4); // drips
  p(10, 6 + b, '#120c22', 11, 2);             // tag
  p(11, 6 + b, PAL.white, 1, 1); p(13, 7 + b, PAL.white, 1, 1); p(15, 6 + b, PAL.white, 1, 1); p(17, 7 + b, PAL.white, 1, 1); p(19, 6 + b, PAL.lime, 1, 1);
  // headphones
  p(6, 8 + b, PAL.cyan, 2, 6); p(25, 8 + b, PAL.cyan, 2, 6);
}

function drawDeadShift(p, pose) {
  const b = pose.bob || 0;
  board(p, pose, PAL.purple, '#4a1fa8', PAL.cyan);
  legs(p, pose, '#2a1d4a', PAL.lime, '#2fbf2a');
  // hoodie
  p(9, 15 + b, '#1d4a2a', 15, 9);
  p(10, 15 + b, '#2fbf2a', 13, 2);
  p(10, 17 + b, '#246b2e', 12, 6);
  p(12, 18 + b, PAL.lime, 1, 4); p(19, 18 + b, PAL.lime, 1, 3); // drawstrings
  p(13, 20 + b, PAL.magenta, 6, 2); // drip pocket
  arms(p, pose, '#2fbf2a', PAL.bone, 17);
  // skull
  p(9, 6 + b, PAL.boneD, 15, 10);
  p(10, 6 + b, PAL.bone, 13, 8);
  p(12, 14 + b, PAL.bone, 9, 2);
  p(11, 9 + b, '#0a0612', 4, 4); p(18, 9 + b, '#0a0612', 4, 4);
  if (pose.hurt) { p(12, 10 + b, PAL.cyan, 2, 1); p(19, 10 + b, PAL.cyan, 2, 1); }
  else { p(12, 10 + b, PAL.cyan, 2, 2); p(19, 10 + b, PAL.cyan, 2, 2); p(13, 10 + b, '#ffffff', 1, 1); }
  p(16, 12 + b, '#0a0612', 1, 2);
  for (let x = 12; x <= 20; x += 2) p(x, 14 + b, '#0a0612', 1, 2);
  // backwards chipee beanie
  const bands = [PAL.cyan, PAL.magenta, PAL.yellow, PAL.lime];
  bands.forEach((c, i) => p(9, 1 + i + b, c, 16, 1));
  p(11, 0 + b, PAL.cyan, 12, 1);
  p(8, 5 + b, PAL.purple, 18, 2);
  p(6, 4 + b, PAL.purple, 3, 3); // back brim sticks out left
  p(11, 5 + b, '#120c22', 10, 2);
  p(12, 5 + b, PAL.white, 1, 1); p(14, 6 + b, PAL.white, 1, 1); p(16, 5 + b, PAL.white, 1, 1); p(18, 6 + b, PAL.lime, 1, 1);
  p(23, 7 + b, PAL.magenta, 2, 3);
}

function drawAlien(p, pose) {
  const b = pose.bob || 0;
  board(p, pose, PAL.orange, '#b04e08', PAL.yellow);
  legs(p, pose, '#3a1d80', PAL.cyan, '#0a7f99');
  // hoodie purple
  p(10, 16 + b, '#4a1fa8', 13, 8);
  p(11, 16 + b, PAL.purple, 11, 7);
  p(12, 19 + b, PAL.lime, 2, 3); p(17, 18 + b, PAL.magenta, 3, 4); // drips
  arms(p, pose, PAL.purple, PAL.lime, 18);
  // big alien head
  p(7, 6 + b, '#2fbf2a', 19, 10);
  p(8, 5 + b, PAL.lime, 17, 10);
  p(10, 15 + b, PAL.lime, 13, 1);
  p(9, 8 + b, '#07060d', 6, 5); p(18, 8 + b, '#07060d', 6, 5);
  p(10, 9 + b, '#d8ffc8', 2, 2); p(19, 9 + b, '#d8ffc8', 2, 2);
  if (pose.hurt) { p(9, 10 + b, PAL.magenta, 6, 1); p(18, 10 + b, PAL.magenta, 6, 1); }
  p(14, 14 + b, '#1a5a10', 5, 1);
  // purple drip cap
  p(8, 2 + b, '#4a1fa8', 16, 4);
  p(9, 1 + b, PAL.purple, 14, 4);
  p(10, 0 + b, PAL.magenta, 11, 1);
  p(22, 4 + b, PAL.purple, 7, 2); // brim to the right
  p(11, 2 + b, '#120c22', 9, 2);
  p(12, 2 + b, PAL.white, 1, 1); p(14, 3 + b, PAL.white, 1, 1); p(16, 2 + b, PAL.white, 1, 1); p(18, 3 + b, PAL.lime, 1, 1);
  p(8, 6 + b, PAL.magenta, 2, 3);
}

const SKATER_DRAW = { squatch: drawSquatch, dead_shift: drawDeadShift, alien: drawAlien };

function drawSkaterSheet(g, who, sheet) {
  const names = Object.keys(sheet.frames).sort((a, b) => sheet.frames[a] - sheet.frames[b]);
  names.forEach((n) => {
    const i = sheet.frames[n];
    const p = pen(g, (i % sheet.columns) * 32, Math.floor(i / sheet.columns) * 32);
    SKATER_DRAW[who](p, POSES[n] || POSES.idle);
  });
}

/* --------------------------------------------------------------- ENEMIES */
function drawEnemies(g, sheet) {
  const F = (name) => { const i = sheet.frames[name]; return pen(g, (i % sheet.columns) * 24, Math.floor(i / sheet.columns) * 24); };
  // Cone Creep: traffic cone with eyes and little feet
  for (const [n, step] of [['cone_creep_1', 0], ['cone_creep_2', 1]]) {
    const p = F(n);
    p(3, 21, PAL.orange, 18, 3); p(3, 21, PAL.yellow, 18, 1);
    for (let y = 0; y < 17; y++) { const half = 2 + Math.floor(y * 6 / 17); p(12 - half, 4 + y, PAL.orange, half * 2, 1); }
    p(10, 4, PAL.orange, 4, 1);
    p(8, 12, PAL.white, 8, 3);
    p(8, 8, '#07060d', 3, 3); p(13, 8, '#07060d', 3, 3);
    p(9, 8, PAL.lime, 2, 2); p(14, 8, PAL.lime, 2, 2);
    p(10, 16, '#7a2f08', 4, 1);
    if (step === 0) { p(5, 23, '#3a1d80', 4, 1); p(15, 23, '#3a1d80', 3, 1); } else { p(6, 23, '#3a1d80', 3, 1); p(14, 23, '#3a1d80', 4, 1); }
  }
  {
    const p = F('cone_creep_splat');
    p(2, 20, PAL.orange, 20, 3); p(5, 18, PAL.orange, 14, 2);
    p(8, 19, '#07060d', 3, 1); p(13, 19, '#07060d', 3, 1);
    p(1, 22, PAL.lime, 3, 1); p(20, 22, PAL.lime, 3, 1);
  }
  // Slime Hop
  for (const [n, sq] of [['slime_hop_1', 0], ['slime_hop_2', 1]]) {
    const p = F(n);
    const top = 8 + sq * 3;
    p(5 - sq, top + 3, '#a3168e', 14 + sq * 2, 21 - top - 3);
    p(7 - sq, top, PAL.magenta, 10 + sq * 2, 21 - top);
    p(4 - sq, 20, PAL.magenta, 16 + sq * 2, 2);
    p(8, top + 1, '#ffb0f0', 3, 2);
    p(8 - sq, top + 5, PAL.white, 3, 4); p(14 + sq, top + 5, PAL.white, 3, 4);
    p(9 - sq, top + 6, '#07060d', 2, 2); p(14 + sq, top + 6, '#07060d', 2, 2);
    p(10, top + 10, '#5a0a4a', 5, 1);
  }
  {
    const p = F('slime_hop_splat');
    p(2, 20, PAL.magenta, 20, 3); p(6, 19, '#ff7ae8', 12, 1);
    p(8, 20, '#07060d', 2, 1); p(14, 20, '#07060d', 2, 1);
  }
  // Patrol Drone
  for (const [n, r] of [['patrol_drone_1', 0], ['patrol_drone_2', 1]]) {
    const p = F(n);
    p(2, 5 + r, PAL.cyan, 8, 1); p(14, 5 + r, PAL.cyan, 8, 1);
    p(11, 6, '#5a6a80', 2, 3);
    p(6, 9, '#0b3a55', 12, 9);
    p(7, 8, PAL.cyan, 10, 1); p(7, 18, PAL.cyan, 10, 1);
    p(8, 11, '#07060d', 8, 4);
    p(10 + r, 12, PAL.yellow, 3, 2);
    p(11, 19, PAL.purple, 2, 3);
  }
  {
    const p = F('patrol_drone_splat');
    p(6, 18, '#0b3a55', 12, 4); p(8, 19, PAL.cyan, 8, 1);
  }
}

/* -------------------------------------------------------------- ITEMS FX */
function drawItems(g, sheet) {
  const F = (name) => { const i = sheet.frames[name]; return pen(g, (i % sheet.columns) * 16, Math.floor(i / sheet.columns) * 16); };
  const drop = (p, w, cols, dx = 0) => {
    // droplet: narrow top, round bottom
    p(7 + dx, 1, cols[0], w ? 1 : 2, 2);
    p(6 + dx, 3, cols[0], 4, 2);
    p(5 + dx, 5, cols[1], 6, 2);
    p(4 + dx, 7, cols[1], 8, 5);
    p(5 + dx, 12, cols[1], 6, 2);
    p(6 + dx, 14, cols[2], 4, 1);
    p(6 + dx, 6, cols[3], 1, 3);
  };
  [[0, 0], [1, 1], [2, 0]].forEach(([n, k]) => {
    const p = F('drip_token_' + (n + 1));
    if (k === 1) { // edge-on
      p(7, 1, PAL.cyan, 2, 2); p(6, 3, '#0a7f99', 4, 9); p(7, 5, PAL.cyan, 1, 6); p(6, 12, '#0a7f99', 4, 2);
    } else {
      drop(p, 0, [PAL.cyan, PAL.cyan, '#0a7f99', '#ffffff']);
      p(7, 8, '#0a7f99', 3, 3);
    }
  });
  for (const [n, c] of [[1, PAL.yellow], [2, '#fff6a8']]) {
    const p = F('mega_drip_' + n);
    drop(p, 0, [c, PAL.lime, '#2fbf2a', '#ffffff']);
    p(2, 3, PAL.magenta); p(13, 5, PAL.magenta); p(1, 10, PAL.cyan); p(14, 11, PAL.cyan);
    p(7, 8, PAL.purple, 3, 3);
  }
  for (const n of [1, 2]) {
    const p = F('splat_drop_' + n);
    p(5, 4, PAL.lime, 6, 8); p(4, 6, PAL.lime, 8, 4); p(7, 2 + (n === 2 ? 1 : 0), PAL.lime, 2, 2);
    p(6, 6, '#d8ffc0', 2, 2);
    if (n === 2) { p(3, 9, PAL.lime, 1, 2); p(12, 8, PAL.lime, 1, 2); }
  }
  {
    const p = F('splat_decal');
    p(2, 12, PAL.magenta, 12, 3); p(4, 11, PAL.magenta, 8, 1); p(1, 14, '#a3168e', 14, 1);
    p(5, 12, '#ffb0f0', 3, 1); p(6, 8, PAL.magenta, 1, 3); p(10, 9, PAL.magenta, 1, 2);
  }
  for (const [n, c] of [['checkpoint_off', '#5a4a80'], ['checkpoint_on', PAL.lime]]) {
    const p = F(n);
    p(3, 1, '#cfd0e8', 2, 15);
    p(5, 2, c, 8, 5); p(5, 7, c, 6, 1);
    if (n === 'checkpoint_on') { p(13, 3, PAL.yellow); p(12, 8, PAL.cyan); }
  }
  for (let n = 1; n <= 3; n++) {
    const p = F('portal_' + n);
    p(3, 0, PAL.purple, 10, 16); p(2, 2, PAL.purple, 12, 12);
    p(4, 1, PAL.magenta, 8, 14); p(3, 3, PAL.magenta, 10, 10);
    p(5, 3, '#1a0630', 6, 11); p(4, 4, '#1a0630', 8, 9);
    const sw = [[6, 5], [8, 8], [6, 11], [9, 4]][n - 1] || [7, 7];
    p(sw[0], sw[1], PAL.cyan, 2, 2); p(7, 7 + n, PAL.lime, 1, 1);
  }
  { const p = F('spark'); p(7, 5, PAL.yellow, 2, 6); p(5, 7, PAL.yellow, 6, 2); p(7, 7, '#ffffff', 2, 2); }
  { const p = F('shard'); p(6, 6, PAL.magenta, 4, 4); p(7, 5, '#ffb0f0', 2, 1); }
  { const p = F('heart'); p(3, 4, PAL.magenta, 4, 3); p(9, 4, PAL.magenta, 4, 3); p(2, 6, PAL.magenta, 12, 3); p(4, 9, PAL.magenta, 8, 2); p(6, 11, PAL.magenta, 4, 1); p(4, 5, '#ffb0f0', 2, 1); }
}

/* ---------------------------------------------------------------- LOADER */
// Normalises two manifest shapes into one internal sheet model:
//  A) data/sprites.json (prototype default): sheets.<name> = { file, frameWidth, frameHeight, columns, frames:{name:index} }
//  B) Game Art Director /workspace/sk8-splat/art/manifest.json: assets.<file> = { frameWidth, frameHeight, cols,
//     animations | tiles | subjects | icons }, listed in dropInSheets.
// Every sheet exposes: image, fw, fh, columns, anims { logicalName: [frame indices] }, source.

async function fetchJSON(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch { return null; }
}
function loadImage(url) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}
const idx = (f, cols) => Array.isArray(f) ? f[1] * cols + f[0] : f;

function fromDefault(name, def) {
  const anims = {};
  for (const [k, v] of Object.entries(def.frames)) anims[k] = [v];
  return { file: def.file, fw: def.frameWidth, fh: def.frameHeight, columns: def.columns || 8, anims, kind: 'default' };
}

function fromArt(file, a) {
  const cols = a.cols || 1;
  const s = { file, fw: a.frameWidth, fh: a.frameHeight, columns: cols, anims: {}, kind: 'art', raw: a, anchor: a.anchor && typeof a.anchor.x === 'number' ? { x: a.anchor.x, y: a.anchor.y } : null };
  const A = a.animations || {};
  if (a.type === 'skater_strip') {
    const g = (n, d) => (A[n] ? A[n].frames : d);
    Object.assign(s.anims, {
      idle: g('idle', [0]), skate: g('skate', [2, 3, 4, 5]), ollie: g('ollie_up', [6, 7]).slice(-1), crouch: g('ollie_up', [6]).slice(0, 1),
      fall: g('fall', [8]), grind: g('grind', [9, 10]), throw: g('throw', [11, 12]).slice(-1), hurt: g('hurt', [13]), win: g('win', [14, 15]),
    });
    s.anims.skate_1 = [s.anims.skate[0]]; s.anims.skate_2 = [s.anims.skate[1] ?? s.anims.skate[0]];
    s.anims.push = [s.anims.skate[2] ?? s.anims.skate[0]]; s.anims.skid = [s.anims.hurt[0]];
  } else if (a.type === 'enemies') {
    const S = a.subjects || {};
    const map = { cone_creep: S.cone_creep, slime_hop: S.slime_hop, patrol_drone: S.cop_drone || S.patrol_drone || S.boombox_bot };
    for (const [k, v] of Object.entries(map)) {
      if (!v) continue;
      s.anims[k] = v.move.frames.map((f) => idx(f, cols));
      s.anims[k + '_splat'] = v.splatted.frames.map((f) => idx(f, cols));
    }
  } else if (a.type === 'items_fx') {
    const g = (n) => (A[n] ? A[n].frames.map((f) => idx(f, cols)) : null);
    const tok = g('drip_token') || [0, 1, 2];
    tok.forEach((f, i) => { s.anims['drip_token_' + (i + 1)] = [f]; });
    const sp = g('splat_projectile') || [4, 5];
    s.anims.splat_drop_1 = [sp[0]]; s.anims.splat_drop_2 = [sp[1] ?? sp[0]];
    const mg = g('powerup_mega_drip') || [8, 9];
    s.anims.mega_drip_1 = [mg[0]]; s.anims.mega_drip_2 = [mg[1] ?? mg[0]];
    const dc = g('splat_decal') || [12];
    dc.forEach((f, i) => { s.anims['splat_decal_' + i] = [f]; });
    s.anims.splat_decal = [dc[0]];
    if (g('1up_star')) s.anims.star = g('1up_star');
    if (g('splat_burst')) s.anims.splat_burst = g('splat_burst');
  } else if (a.type === 'tileset') {
    const T = a.tiles || {};
    const t = (n) => (T[n] ? [T[n].index] : null);
    const put = (k, n) => { const v = t(n); if (v) s.anims[k] = v; };
    put('ground_top', 'ground_top'); put('ground_top_left', 'ground_top_left'); put('ground_top_right', 'ground_top_right');
    put('neon_drip_top', 'neon_drip_top');
    put('ground_fill', 'ground_fill'); put('ground_mid_left', 'ground_mid_left'); put('ground_mid_right', 'ground_mid_right');
    put('breakable_brick', 'breakable_block'); put('used_block', 'used_block');
    const q = A.drip_question_block ? A.drip_question_block.tiles.map((n) => T[n].index) : t('drip_question_block_0');
    if (q) { s.anims.drip_block = q; }
    put('hard_block', 'milk_crate');
    put('neon_platform', 'dripping_ledge'); put('neon_platform_left', 'dripping_ledge_left');
    put('ramp_rise_right', 'ramp_slope_left'); put('ramp_rise_left', 'ramp_slope_right');
    put('spikes', 'hazard_spikes');
    const sl = A.hazard_slime ? A.hazard_slime.tiles.map((n) => T[n].index) : t('hazard_slime_0');
    if (sl) s.anims.acid_top = sl;
    put('rail', 'rail_mid'); put('rail_post', 'rail_start'); put('rail_end', 'rail_end');
    put('checkpoint_off', 'checkpoint_inactive'); put('checkpoint_on', 'checkpoint_active');
    const po = A.portal ? A.portal.tiles.map((n) => T[n].index) : t('portal_0');
    if (po) s.anims.portal = po;
    ['streetlamp_top', 'streetlamp_post', 'streetlamp_base', 'mushroom_cluster', 'milk_crate', 'graffiti_wall', 'neon_arrow_right', 'slime_drip_hang'].forEach((n) => put(n, n));
    s.railY = a.collisionHints && a.collisionHints.rail_grind_surface_y != null ? a.collisionHints.rail_grind_surface_y : 5;
    s.fullSlope = true;
  } else if (a.type === 'hud') {
    for (const [k, v] of Object.entries(a.icons || {})) s.anims[k] = [v.index];
  }
  return s;
}

// logical names the game relies on, with fallbacks to procedural names
const ALIASES = {
  tiles: {
    ground_top_left: ['ground_top'], ground_top_right: ['ground_top'], neon_drip_top: ['ground_top'],
    ground_mid_left: ['ground_fill'], ground_mid_right: ['ground_fill'],
    ramp_rise_right: ['ramp_rise_right_c'], ramp_rise_left: ['ramp_rise_right_c'],
    rail_end: ['rail_post'], neon_platform_left: ['neon_platform'],
  },
  items_fx: {
    checkpoint_off: [], checkpoint_on: [], portal: ['portal_1'], splat_decal_1: ['splat_decal'], splat_decal_2: ['splat_decal'],
  },
};

export async function loadSprites(baseUrls = ['../art/', './art/', 'art/']) {
  const fallback = await fetchJSON('./data/sprites.json');
  let art = null, artBase = null, source = 'data/sprites.json (procedural)';
  for (const b of baseUrls) {
    const m = await fetchJSON(b + 'manifest.json');
    if (m && (m.assets || m.sheets)) { art = m; artBase = b; source = b + 'manifest.json'; break; }
  }
  const sheets = {};
  const report = { manifest: source, loaded: {}, procedural: [], missingAnims: {} };
  const artAssets = art && art.assets ? art.assets : null;
  const artSheets = art && art.sheets ? art.sheets : null;

  const wanted = {
    tiles: artAssets ? 'tileset.png' : 'tiles.png',
    squatch: 'squatch.png', dead_shift: 'dead_shift.png', alien: 'alien.png',
    enemies: 'enemies.png', items_fx: 'items_fx.png',
  };
  for (const [name, file] of Object.entries(wanted)) {
    const def = fallback.sheets[name];
    let desc = null, candidates = [];
    if (artAssets && artAssets[file]) { desc = fromArt(file, artAssets[file]); candidates = [artBase + file]; }
    else if (artSheets && artSheets[name]) { const d = { ...def, ...artSheets[name], frames: artSheets[name].frames || def.frames }; desc = fromDefault(name, d); candidates = [artBase + d.file]; }
    else if (def) { desc = fromDefault(name, def); }
    let img = null;
    if (desc && candidates.length) img = await loadImage(candidates[0]);
    if (img && desc.kind === 'default') desc.columns = Math.max(1, Math.round(img.width / desc.fw)) === desc.columns ? desc.columns : Math.max(1, Math.round(img.width / desc.fw));
    if (!img && def) {
      // procedural fallback, laid out exactly like data/sprites.json
      desc = fromDefault(name, def);
      const cols = def.columns || 8;
      const count = Math.max(...Object.values(def.frames)) + 1;
      const rows = Math.ceil(count / cols);
      const [c, g] = mkCanvas(cols * def.frameWidth, rows * def.frameHeight);
      if (name === 'tiles') drawTiles(g);
      else if (SKATER_DRAW[name]) drawSkaterSheet(g, name, { ...def, columns: cols });
      else if (name === 'enemies') drawEnemies(g, def);
      else if (name === 'items_fx') drawItems(g, def);
      img = c; report.procedural.push(name);
      if (name === 'tiles') { desc.railY = 6; desc.fullSlope = false; }
    } else if (img) report.loaded[name] = candidates[0];
    if (!desc || !img) continue;
    desc.image = img;
    desc.procedural = !report.loaded[name];
    sheets[name] = desc;
  }
  // checkpoint / portal live in the art tileset; expose them on items_fx-like lookups via tiles
  // extras: backgrounds, logo, hud
  const extras = {};
  if (artAssets) {
    for (const f of ['bg_layer0_sky.png', 'bg_layer1_skyline.png', 'bg_layer2_skatepark.png', 'logo_sk8_splat.png', 'hud_ui.png']) {
      if (!artAssets[f]) continue;
      const img = await loadImage(artBase + f);
      if (img) { extras[f] = img; report.loaded[f] = artBase + f; }
    }
    if (extras['hud_ui.png']) { const d = fromArt('hud_ui.png', artAssets['hud_ui.png']); d.image = extras['hud_ui.png']; sheets.hud = d; }
  }
  const bg = ['bg_layer0_sky.png', 'bg_layer1_skyline.png', 'bg_layer2_skatepark.png'].map((f) => extras[f] || null);
  const defaultFactors = [0.0, 0.25, 0.5];
  const topParallax = art && Array.isArray(art.parallax) ? art.parallax : null;
  const fallbackSet = bg.every(Boolean)
    ? bg.map((img, i) => ({ img, file: ['bg_layer0_sky.png', 'bg_layer1_skyline.png', 'bg_layer2_skatepark.png'][i], factor: topParallax && topParallax[i] && typeof topParallax[i].scrollFactor === 'number' ? topParallax[i].scrollFactor : defaultFactors[i] }))
    : null;
  // per-character 3-layer parallax sets (manifest.backgrounds_by_character), falling back to the top-level parallax set
  const bgSets = {};
  const byChar = art && art.backgrounds_by_character && typeof art.backgrounds_by_character === 'object' ? art.backgrounds_by_character : null;
  report.backgrounds = {};
  for (const ch of ['squatch', 'dead_shift', 'alien']) {
    let set = null;
    const def = byChar && byChar[ch];
    if (def) {
      const layers = ['layer0', 'layer1', 'layer2'].map((k) => def[k]).filter((l) => l && l.file);
      if (layers.length === 3) {
        const out = [];
        for (let i = 0; i < 3; i++) {
          const f = layers[i].file;
          if (!extras[f]) {
            const img = await loadImage(artBase + f);
            if (img) { extras[f] = img; report.loaded[f] = artBase + f; }
          }
          const sf = layers[i].scroll_factor != null ? layers[i].scroll_factor : layers[i].scrollFactor;
          out.push({ img: extras[f] || null, file: f, factor: typeof sf === 'number' ? sf : defaultFactors[i] });
        }
        if (out.every((l) => l.img)) set = out;
      }
    }
    if (set) { bgSets[ch] = set; report.backgrounds[ch] = set.map((l) => l.file + '@' + l.factor); }
    else if (fallbackSet) { bgSets[ch] = fallbackSet; report.backgrounds[ch] = 'fallback: ' + fallbackSet.map((l) => l.file + '@' + l.factor).join(', '); }
  }
  return { sheets, report, bg: bg.every(Boolean) ? bg : null, bgSets, logo: extras['logo_sk8_splat.png'] || null };
}

export function anim(sheet, name) {
  if (!sheet) return null;
  if (sheet.anims[name]) return sheet.anims[name];
  const al = (ALIASES[sheet.kind === 'art' ? 'tiles' : ''] || {})[name];
  return null;
}

export function framesOf(sheet, name) {
  if (!sheet) return [0];
  if (sheet.anims[name]) return sheet.anims[name];
  if (sheet.anims[name + '_1']) {
    const out = [];
    for (let i = 1; sheet.anims[name + '_' + i]; i++) out.push(sheet.anims[name + '_' + i][0]);
    return out;
  }
  for (const table of Object.values(ALIASES)) if (table[name]) for (const alt of table[name]) if (sheet.anims[alt]) return sheet.anims[alt];
  return null;
}

export function drawFrame(ctx, sheet, frame, x, y, flip = false, tick = 0) {
  if (!sheet) return;
  let i;
  if (typeof frame === 'string') {
    const fr = framesOf(sheet, frame);
    if (!fr) return;
    i = fr[Math.floor(tick) % fr.length];
  } else i = frame;
  const sx = (i % sheet.columns) * sheet.fw, sy = Math.floor(i / sheet.columns) * sheet.fh;
  x = Math.round(x); y = Math.round(y);
  if (flip) {
    ctx.save(); ctx.translate(x + sheet.fw, y); ctx.scale(-1, 1);
    ctx.drawImage(sheet.image, sx, sy, sheet.fw, sheet.fh, 0, 0, sheet.fw, sheet.fh);
    ctx.restore();
  } else {
    ctx.drawImage(sheet.image, sx, sy, sheet.fw, sheet.fh, x, y, sheet.fw, sheet.fh);
  }
}

export function drawFrameScaled(ctx, sheet, frame, x, y, scale, tick = 0) {
  if (!sheet) return;
  let i;
  if (typeof frame === 'string') { const fr = framesOf(sheet, frame); if (!fr) return; i = fr[Math.floor(tick) % fr.length]; } else i = frame;
  const sx = (i % sheet.columns) * sheet.fw, sy = Math.floor(i / sheet.columns) * sheet.fh;
  ctx.drawImage(sheet.image, sx, sy, sheet.fw, sheet.fh, Math.round(x), Math.round(y), sheet.fw * scale, sheet.fh * scale);
}

export const procedural = { drawTiles, drawSkaterSheet, drawEnemies, drawItems };
