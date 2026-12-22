// Level 4 - "Deep Cosmic Orbit - Captain Glitch" (World 03)
// Playable platformer data for Stage 4-1 (Orbit Hub & 11:59 Glitch Plaza -> Stardust Overlook).
function mkGrid(w, h) {
  return Array.from({ length: h }, () => new Uint8Array(w));
}

function fillRect(g, x0, y0, x1, y1, v) {
  for (let y = Math.max(0, y0); y <= Math.min(g.length - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(g[0].length - 1, x1); x++) g[y][x] = v;
  }
}

function addIsland(g, x0, x1, topY = 17) {
  fillRect(g, x0, topY, x1, topY, 1);
  fillRect(g, x0, topY + 1, x1, g.length - 1, 2);
}

function addRail(g, x0, x1, y) {
  for (let x = x0; x <= x1; x++) {
    g[y][x] = x === x0 ? 11 : x === x1 ? 13 : 12;
  }
}

export function buildStage4_1() {
  const w = 156, h = 20;
  const g = mkGrid(w, h);

  // Floating neon orbital islands separated by cosmic gaps
  addIsland(g, 0, 38, 17);
  addIsland(g, 42, 78, 17);
  addIsland(g, 83, 118, 17);
  addIsland(g, 122, 155, 17);

  // Glitch scanline hazard trenches
  fillRect(g, 24, 17, 27, 17, 10);
  fillRect(g, 60, 17, 63, 17, 10);
  fillRect(g, 99, 17, 102, 17, 10);

  // Hover-decks & elevated neon sky-rails
  fillRect(g, 22, 14, 30, 14, 7);
  g[11][25] = 4; g[11][27] = 4;

  // 11:59 Plaza platforms & orbital rail bridge
  fillRect(g, 35, 15, 37, 16, 6);
  addRail(g, 39, 52, 13);
  fillRect(g, 54, 13, 64, 13, 7);
  g[10][57] = 4; g[10][60] = 4;

  // Upper cosmic loop deck (reached via Neon Hover-Pad!)
  fillRect(g, 66, 10, 77, 10, 7);
  addRail(g, 79, 92, 11);
  g[7][70] = 4; g[7][72] = 4; g[7][74] = 4;

  // Neon crates & mid-orbit rail run
  fillRect(g, 93, 16, 96, 16, 3);
  fillRect(g, 94, 15, 96, 15, 3);
  addRail(g, 97, 110, 13);
  fillRect(g, 112, 12, 119, 12, 7);

  // Stardust Overlook launch steps
  fillRect(g, 132, 16, 135, 16, 6);
  fillRect(g, 136, 15, 139, 15, 6);
  addRail(g, 140, 149, 14);

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([10, 11, 12, 13], 15);
  addArc([23, 24, 26, 28, 29], 12);
  addArc([40, 41, 42, 43, 44, 45, 46, 47, 48], 11);
  addArc([67, 68, 69, 71, 73, 75], 8);
  addArc([80, 81, 82, 83, 84, 85, 86, 87, 88], 9);
  addArc([98, 99, 100, 101, 102, 103, 104, 105], 11);
  addArc([113, 114, 115, 116, 117, 118], 10);
  addArc([141, 142, 143, 144, 145, 146, 147], 12);

  const enemies = [
    { type: 'void_skater', x: 19 * 16, y: 17 * 16, vx: -1.1, minX: 13 * 16, maxX: 23 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'drone', x: 49 * 16, y: 14 * 16, vx: -1.2, minX: 43 * 16, maxX: 58 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 71 * 16, y: 17 * 16, vx: -1.25, minX: 65 * 16, maxX: 77 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'drone', x: 90 * 16, y: 14 * 16, vx: -1.2, minX: 84 * 16, maxX: 98 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 112 * 16, y: 17 * 16, vx: -1.25, minX: 104 * 16, maxX: 117 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'void_skater', x: 129 * 16, y: 17 * 16, vx: -1.3, minX: 123 * 16, maxX: 131 * 16, alive: true, splatT: 0, spawnT: 0 },
  ];

  const checkpoints = [
    { x: 56 * 16, y: 17 * 16, hit: false, label: 'CHIPEE: HOME SWEET ORBIT! WAIT... 11:59?!', speaker: 0 },
    { x: 126 * 16, y: 17 * 16, hit: false, label: 'STARDUST SIGNAL DETECTED AHEAD!', speaker: 4 },
  ];

  const props = [
    { kind: 'orbit_billboard', x: 6 * 16, y: 14 * 16 },
    { kind: 'clock_1159', x: 32 * 16, y: 15 * 16 },
    { kind: 'hover_pad', x: 64 * 16, y: 17 * 16, boingT: 0 },
    { kind: 'clock_1159', x: 86 * 16, y: 15 * 16 },
    { kind: 'hover_pad', x: 108 * 16, y: 17 * 16, boingT: 0 },
    { kind: 'orbit_billboard', x: 145 * 16, y: 14 * 16 },
  ];

  return {
    id: '4-1',
    name: '4-1 ORBIT HUB + 11:59 GLITCH PLAZA',
    theme: 'cosmic_orbit',
    drained: false,
    lowGravity: true,
    glitchResetX: 74 * 16,
    glitchWarpX: 57 * 16,
    w, h, grid: g,
    spawn: { x: 40, y: 17 * 16 },
    goalX: 149 * 16,
    goalLabel: 'STARDUST OVERLOOK',
    tokens, enemies, checkpoints, props,
    landmarks: [],
    tips: [
      { x: 6 * 16, text: 'DEEP COSMIC ORBIT! LOW-GRAVITY JUMPS + HOVER-PADS!' },
      { x: 44 * 16, text: 'WATCH THE 11:59 CLOCK - THE ORBIT LOOP IS GLITCHING!' },
      { x: 124 * 16, text: 'REACH STARDUST OVERLOOK FOR THE SKY-RAIL COASTER!' },
    ],
  };
}
