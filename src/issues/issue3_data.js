// Level 3 - "Camp Weird - Timber Terror" (World 02)
// Playable platformer data for Stage 3-1 (Camp Entry & Abandoned Cabins -> Log Run Ridge).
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

function addRail(g, x0, x1, y) {
  for (let x = x0; x <= x1; x++) {
    g[y][x] = x === x0 ? 11 : x === x1 ? 13 : 12;
  }
}

export function buildStage3_1() {
  const w = 158, h = 20;
  const g = mkGrid(w, h);

  addGround(g, 0, 44, 17);
  addGround(g, 47, 88, 17);
  addGround(g, 92, 126, 17);
  addGround(g, 129, 157, 17);

  // Black-sap puddles
  fillRect(g, 28, 17, 31, 17, 10);
  fillRect(g, 66, 17, 70, 17, 10);
  fillRect(g, 106, 17, 110, 17, 10);

  // Rope bridge / mossy platforms over gaps & sap creeks
  fillRect(g, 26, 14, 34, 14, 7);
  g[11][29] = 4; g[11][31] = 4;

  // Abandoned Cabin 1 deck & wooden trestle rail
  fillRect(g, 40, 15, 43, 16, 3);
  addRail(g, 45, 56, 13);
  fillRect(g, 58, 13, 64, 13, 7);
  g[10][60] = 4; g[10][62] = 4;

  // High canopy mossy branch path (reached via Bouncy Mushroom!)
  fillRect(g, 67, 11, 77, 11, 7);
  addRail(g, 79, 90, 11);
  g[8][71] = 4; g[8][73] = 4; g[8][75] = 4;

  // Cabin 2 & sap-soaked crates
  fillRect(g, 97, 16, 100, 16, 3);
  fillRect(g, 98, 15, 100, 15, 3);
  addRail(g, 104, 115, 13);
  fillRect(g, 118, 12, 125, 12, 7);

  // Log Run ridge approach steps
  fillRect(g, 136, 16, 139, 16, 6);
  fillRect(g, 140, 15, 143, 15, 6);
  addRail(g, 144, 152, 14);

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([12, 13, 14, 15], 15);
  addArc([27, 28, 30, 32, 33], 12);
  addArc([46, 47, 48, 49, 50, 51, 52, 53], 11);
  addArc([68, 69, 70, 72, 74, 76], 9);
  addArc([80, 81, 82, 83, 84, 85, 86, 87], 9);
  addArc([105, 106, 107, 108, 109, 110, 111], 11);
  addArc([119, 120, 121, 122, 123, 124], 10);
  addArc([145, 146, 147, 148, 149, 150], 12);

  const enemies = [
    { type: 'void_logger', x: 22 * 16, y: 17 * 16, vx: -0.95, minX: 16 * 16, maxX: 26 * 16, alive: true, splatT: 0 },
    { type: 'void_logger', x: 54 * 16, y: 17 * 16, vx: -1.05, minX: 48 * 16, maxX: 64 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 78 * 16, y: 17 * 16, vx: -1.15, minX: 72 * 16, maxX: 86 * 16, alive: true, splatT: 0, spawnT: 0 },
    { type: 'void_logger', x: 95 * 16, y: 17 * 16, vx: -1.0, minX: 93 * 16, maxX: 104 * 16, alive: true, splatT: 0 },
    { type: 'void_logger', x: 118 * 16, y: 17 * 16, vx: -1.1, minX: 112 * 16, maxX: 125 * 16, alive: true, splatT: 0 },
    { type: 'void_skater', x: 134 * 16, y: 17 * 16, vx: -1.2, minX: 130 * 16, maxX: 135 * 16, alive: true, splatT: 0, spawnT: 0 },
  ];

  const checkpoints = [
    { x: 62 * 16, y: 17 * 16, hit: false, label: 'SQUATCH: SMELL THAT PINE! IM HOME!', speaker: 2 },
    { x: 132 * 16, y: 17 * 16, hit: false, label: 'SQUATCH: SHORTCUT. THE LOG RUN!', speaker: 2 },
  ];

  const props = [
    { kind: 'welcome_sign', x: 5 * 16, y: 14 * 16 },
    { kind: 'camp_tent', x: 35 * 16, y: 15 * 16 },
    { kind: 'bouncy_mushroom', x: 64 * 16, y: 17 * 16, boingT: 0 },
    { kind: 'shroom_kid', x: 85 * 16, y: 17 * 16 },
    { kind: 'bouncy_mushroom', x: 114 * 16, y: 17 * 16, boingT: 0 },
    { kind: 'hollow_stump', x: 149 * 16, y: 14 * 16 },
  ];

  return {
    id: '3-1',
    name: '3-1 CAMP WEIRD ENTRY + CABINS',
    theme: 'camp_weird',
    drained: false,
    w, h, grid: g,
    spawn: { x: 40, y: 17 * 16 },
    goalX: 151 * 16,
    goalLabel: 'LOG RUN RIDGE',
    tokens, enemies, checkpoints, props,
    landmarks: [],
    tips: [
      { x: 6 * 16, text: 'CAMP WEIRD! BOUNCE ON NEON MUSHROOMS!' },
      { x: 48 * 16, text: 'SMASH VOID LOGGERS WITH STOMP OR SPLAT (X)!' },
      { x: 130 * 16, text: 'THE LOG RUN RIDGE IS RIGHT AHEAD!' },
    ],
  };
}
