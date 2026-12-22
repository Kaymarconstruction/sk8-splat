// Issue 2 - "Midnight City - The Grind Reaper" (World 01)
// Playable level data for Stages 2-1 (Drained Streets) and 2-2 (Storm-Drain Tunnels).
// Tile codes: 0=empty, 1=ground_top, 2=ground_fill, 3=brick, 4=drip_block(?),
// 5=used_block, 6=hard_block, 7=neon_platform(one-way), 8=ramp_right,
// 9=spikes, 10=sludge/acid, 11=rail_start, 12=rail_mid, 13=rail_end, 14=magenta_rail_mid

function mkGrid(w, h) {
  return Array.from({ length: h }, () => new Uint8Array(w));
}

function fillRect(g, x0, y0, x1, y1, v) {
  for (let y = Math.max(0, y0); y <= Math.min(g.length - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(g[0].length - 1, x1); x++) g[y][x] = v;
  }
}

function addGround(g, x0, x1, topY = 17) {
  fillRect(g, x0, topY, x1, topY, 1);
  fillRect(g, x0, topY + 1, x1, g.length - 1, 2);
}

function addRail(g, x0, x1, y, magenta = false) {
  for (let x = x0; x <= x1; x++) {
    if (magenta) g[y][x] = 14;
    else g[y][x] = x === x0 ? 11 : x === x1 ? 13 : 12;
  }
}

export function buildStage2_1() {
  // Stage 2-1: Drained Midnight City Rooftops & Streets -> Storm-Drain Alley Grate (Checkpoint 1)
  const w = 152, h = 20;
  const g = mkGrid(w, h);

  // Rooftop drop-in (x 0..16 at y=13) stepping down to drained city streets (y=17)
  addGround(g, 0, 14, 14);
  addGround(g, 15, 52, 17);
  addGround(g, 55, 96, 17);
  addGround(g, 99, 151, 17);

  // Sludge puddles in street gutters
  fillRect(g, 33, 17, 36, 17, 10);
  fillRect(g, 74, 17, 77, 17, 10);
  fillRect(g, 118, 17, 121, 17, 10);

  // Drained street rails, kick ramps & awning platforms
  g[16][24] = 8;
  fillRect(g, 28, 13, 38, 13, 7);
  g[10][32] = 4; g[10][34] = 4;

  addRail(g, 42, 51, 14, false);
  g[16][58] = 8;
  addRail(g, 62, 72, 13, true);
  fillRect(g, 73, 13, 81, 13, 7);
  g[10][76] = 4; g[10][77] = 3; g[10][78] = 4;

  // Alley crates + high rusty rail over sludge puddle
  fillRect(g, 88, 16, 90, 16, 6);
  fillRect(g, 89, 15, 90, 15, 6);
  addRail(g, 103, 114, 13, false);
  addRail(g, 116, 127, 12, true);
  g[9][120] = 4; g[9][122] = 4;

  // Storm-drain alley steps
  fillRect(g, 134, 16, 137, 16, 6);

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([10, 11, 12, 13], 12);
  addArc([29, 30, 31, 33, 35, 36], 11);
  addArc([43, 44, 45, 46, 47, 48, 49], 12);
  addArc([63, 64, 65, 66, 67, 68, 69, 70], 11);
  addArc([104, 105, 106, 107, 108, 109, 110, 111], 11);
  addArc([117, 118, 119, 121, 123, 124, 125], 10);
  addArc([139, 140, 141], 15);

  const enemies = [
    { type: 'void_sludge', x: 26 * 16, y: 17 * 16, vx: -0.75, minX: 18 * 16, maxX: 31 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 46 * 16, y: 17 * 16, vx: -1.1, minX: 38 * 16, maxX: 51 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'void_sludge', x: 66 * 16, y: 17 * 16, vx: -0.85, minX: 57 * 16, maxX: 72 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 84 * 16, y: 17 * 16, vx: -1.15, minX: 79 * 16, maxX: 94 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'void_sludge', x: 109 * 16, y: 17 * 16, vx: -0.9, minX: 101 * 16, maxX: 116 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 130 * 16, y: 17 * 16, vx: -1.2, minX: 123 * 16, maxX: 133 * 16, alive: true, splatT: 0, spawnT: 0 },
  ];

  const checkpoints = [
    { x: 60 * 16, y: 17 * 16, hit: false, label: 'SQUATCH: ANYBODY GOT SNACKS?', speaker: 2 },
    { x: 136 * 16, y: 16 * 16, hit: false, label: 'DEAD SHIFT: I KNOW EVERY WAY IN.', speaker: 1 },
  ];

  const props = [
    { kind: 'crown_tag', x: 80 * 16, y: 13 * 16 },
    { kind: 'storm_grate', x: 145 * 16, y: 15 * 16 },
  ];

  return {
    id: '2-1',
    name: '2-1 DRAINED MIDNIGHT STREETS',
    theme: 'midnight_city',
    drained: true,
    w, h, grid: g,
    spawn: { x: 48, y: 14 * 16 },
    goalX: 145 * 16,
    goalLabel: 'STORM-DRAIN GRATE',
    tokens, enemies, checkpoints, props,
    landmarks: [],
    tips: [
      { x: 80, text: 'SPLAT THE VOID SLUDGE!' },
      { x: 1040, text: 'GRIND RAILS OVER SLUDGE!' },
      { x: 2150, text: 'HIT THE STORM-DRAIN GRATE!' },
    ],
  };
}

export function buildStage2_2() {
  // Stage 2-2: Storm-Drain Tunnels -> Void Sludge Ambush Pillar (Checkpoint 2)
  const w = 148, h = 20;
  const g = mkGrid(w, h);

  // Sewer brick ceiling along top row (row 0..1) for underground feel
  fillRect(g, 0, 0, w - 1, 1, 6);

  // Sewer walkways + sludge channel drops
  addGround(g, 0, 38, 17);
  addGround(g, 41, 78, 17);
  addGround(g, 81, 114, 17);
  addGround(g, 117, 147, 17);

  // Dripping sludge pools on sewer floor
  fillRect(g, 24, 17, 27, 17, 10);
  fillRect(g, 61, 17, 64, 17, 10);
  fillRect(g, 96, 17, 99, 17, 10);

  // Pipe platforms, upper ? drip blocks & rusty sewer rails
  fillRect(g, 16, 13, 28, 13, 7);
  g[10][20] = 4; g[10][22] = 3; g[10][24] = 4;

  addRail(g, 31, 39, 14, false);
  g[16][45] = 8;
  addRail(g, 49, 59, 13, true);
  fillRect(g, 60, 13, 68, 13, 7);
  g[10][63] = 4; g[10][65] = 4;

  // Breakable brick barricade + upper bypass
  fillRect(g, 74, 15, 74, 16, 3);
  addRail(g, 84, 94, 13, false);
  addRail(g, 96, 107, 11, true);
  fillRect(g, 100, 14, 108, 14, 7);
  g[8][101] = 4; g[8][103] = 4;

  // Ambush pillar landmark before rollercoaster chase
  fillRect(g, 128, 12, 130, 16, 6);

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([17, 18, 19, 21, 23, 25, 26], 11);
  addArc([32, 33, 34, 35, 36, 37, 38], 12);
  addArc([50, 51, 52, 53, 54, 55, 56, 57], 11);
  addArc([85, 86, 87, 88, 89, 90, 91, 92], 11);
  addArc([97, 98, 99, 100, 102, 104, 105], 9);
  addArc([120, 121, 122, 123], 15);

  const enemies = [
    { type: 'void_sludge', x: 20 * 16, y: 17 * 16, vx: -0.8, minX: 12 * 16, maxX: 23 * 16, alive: true, splatT: 0 },
    { type: 'void_sludge', x: 52 * 16, y: 17 * 16, vx: -0.9, minX: 43 * 16, maxX: 59 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 70 * 16, y: 17 * 16, vx: -1.1, minX: 66 * 16, maxX: 73 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'void_sludge', x: 90 * 16, y: 17 * 16, vx: -0.95, minX: 83 * 16, maxX: 94 * 16, alive: true, splatT: 0 },
    { type: 'void_sludge', x: 108 * 16, y: 17 * 16, vx: -1.0, minX: 101 * 16, maxX: 113 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 124 * 16, y: 17 * 16, vx: -1.2, minX: 118 * 16, maxX: 127 * 16, alive: true, splatT: 0, spawnT: 0 },
  ];

  const checkpoints = [
    { x: 58 * 16, y: 17 * 16, hit: false, label: "SOMETHING'S STILL SHINING DOWN HERE.", speaker: 1 },
    { x: 126 * 16, y: 17 * 16, hit: false, label: 'SQUATCH STOMACH: GRRRRRL! RUN!!', speaker: 2 },
  ];

  const props = [
    { kind: 'crown_tag', x: 54 * 16, y: 14 * 16 },
    { kind: 'crown_tag', x: 112 * 16, y: 14 * 16 },
    { kind: 'crown_tag', x: 138 * 16, y: 14 * 16 },
  ];

  return {
    id: '2-2',
    name: '2-2 STORM-DRAIN SEWER TUNNELS',
    theme: 'sewer_tunnel',
    drained: true,
    w, h, grid: g,
    spawn: { x: 48, y: 17 * 16 },
    goalX: 141 * 16,
    goalLabel: 'SEWER CHASE >>',
    tokens, enemies, checkpoints, props,
    landmarks: [],
    tips: [
      { x: 80, text: 'FOLLOW THE MAGENTA CROWN TAGS!' },
      { x: 1120, text: 'SPLAT THE VOID SLUDGE!' },
      { x: 1960, text: 'SEWER COASTER CHASE AHEAD!' },
    ],
  };
}
