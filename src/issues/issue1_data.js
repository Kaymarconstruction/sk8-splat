// Issue 1 - "The Shattering of the Prism Core"
// Clean, playtested level data for Stages 1-1, 1-2, 1-3, and 1-4.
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

export function buildStage1_1() {
  // Stage 1-1: Festival Warm-Up (Sec 1), Squatch's Ramp Alley + Mush Snacks (Sec 2), Dead Shift's Rail Jam (Sec 3)
  const w = 178, h = 20;
  const g = mkGrid(w, h);
  // Continuous festival ground with a couple of fun jumpable gaps
  addGround(g, 0, 44, 17);
  addGround(g, 47, 88, 17);
  addGround(g, 91, 130, 17);
  addGround(g, 133, 177, 17);

  // --- Section 1 (x 0..54): Festival Entrance + Warm-Up ---
  // Neon hoop platform + ? blocks
  g[13][14] = 4; g[13][15] = 3; g[13][16] = 4;
  // Gentle kick ramp + elevated platform
  g[16][24] = 8;
  fillRect(g, 28, 13, 35, 13, 7);
  g[10][31] = 4; g[10][32] = 4;
  // Low practice rail
  addRail(g, 37, 43, 14);

  // --- Section 2 (x 55..112): Squatch's Ramp Alley + Mush Snacks ---
  g[16][54] = 8;
  fillRect(g, 58, 13, 64, 13, 7);
  g[16][68] = 8;
  g[13][72] = 3; g[13][73] = 4; g[13][74] = 3;
  // Brick stairs before Mush Snacks
  fillRect(g, 80, 16, 82, 16, 6);
  fillRect(g, 81, 15, 82, 15, 6);
  // Mush Snacks Checkpoint 1 plaza (x=94..108) - nice flat breather!
  g[13][102] = 4; g[13][104] = 4;

  // --- Section 3 (x 113..177): Dead Shift's Rail Jam ---
  g[16][115] = 8;
  addRail(g, 118, 128, 13);
  fillRect(g, 124, 10, 130, 10, 7);
  addRail(g, 134, 146, 12);
  addRail(g, 148, 159, 10);
  fillRect(g, 140, 15, 146, 15, 7);
  g[7][152] = 4; g[7][154] = 4;
  // Final launch ramp to Halfpipe Bowl entrance
  g[16][165] = 8;

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([12, 13, 17, 18], 15);
  addArc([29, 30, 31, 32, 33, 34], 11);
  addArc([38, 39, 40, 41, 42], 12);
  addArc([45, 46], 13);
  addArc([59, 60, 61, 62, 63], 11);
  addArc([71, 72, 73, 74, 75], 11);
  addArc([95, 96, 97], 15);
  addArc([119, 120, 121, 122, 123, 124, 125, 126], 11);
  addArc([135, 136, 137, 138, 139, 140, 141, 142, 143, 144], 10);
  addArc([149, 150, 151, 153, 155, 156, 157], 8);
  addArc([167, 168, 169], 13);

  const enemies = [
    { type: 'cone_creep', x: 52 * 16, y: 17 * 16, vx: -0.7, minX: 48 * 16, maxX: 60 * 16, alive: true, splatT: 0 },
    { type: 'cone_creep', x: 64 * 16, y: 17 * 16, vx: -0.8, minX: 59 * 16, maxX: 72 * 16, alive: true, splatT: 0 },
    { type: 'cone_creep', x: 76 * 16, y: 17 * 16, vx: -0.8, minX: 70 * 16, maxX: 84 * 16, alive: true, splatT: 0 },
    { type: 'cone_creep', x: 112 * 16, y: 17 * 16, vx: -0.9, minX: 106 * 16, maxX: 120 * 16, alive: true, splatT: 0 },
    { type: 'cone_creep', x: 138 * 16, y: 17 * 16, vx: -0.9, minX: 134 * 16, maxX: 150 * 16, alive: true, splatT: 0 },
    { type: 'cone_creep', x: 158 * 16, y: 17 * 16, vx: -0.95, minX: 150 * 16, maxX: 164 * 16, alive: true, splatT: 0 },
  ];

  const landmarks = [
    { key: 'archway', x: 8 * 16, y: 17 * 16 },
    { key: 'crowd', x: 18 * 16, y: 17 * 16 },
    { key: 'crowd', x: 62 * 16, y: 17 * 16 },
    { key: 'mush_snacks', x: 98 * 16, y: 17 * 16 },
    { key: 'crowd', x: 126 * 16, y: 17 * 16 },
    { key: 'crowd', x: 168 * 16, y: 17 * 16 },
  ];

  const checkpoints = [
    { x: 98 * 16, y: 17 * 16, reached: false, quote: 'SNACKS?  ALWAYS!', speaker: 2 },
  ];

  return {
    id: '1-1',
    title: '1-1 MIDNIGHT SPLAT FESTIVAL',
    subtitle: 'SECTIONS 1-3 - WARM-UP, RAMPS + RAIL JAM',
    w, h, grid: g,
    drained: false,
    spawn: { x: 48, y: 15 * 16 },
    goalX: 172 * 16,
    goalLabel: 'HALFPIPE BOWL',
    tokens,
    enemies,
    landmarks,
    checkpoints,
    prismCorePos: { x: 172 * 16, y: 17 * 16 - 4 },
    tips: [
      { x: 4 * 16, text: 'ARROWS/WASD MOVE - SPACE/A OLLIE' },
      { x: 48 * 16, text: 'HIT RAMPS - STOMP OR B-SPLAT CONES!' },
      { x: 114 * 16, text: 'LAND ON RAILS TO GRIND FOR COMBO!' },
    ],
  };
}

export function buildStage1_3() {
  // Stage 1-3: Void-Drained Festival Plaza (Section 5, worldDrained = true)
  const w = 148, h = 20;
  const g = mkGrid(w, h);
  addGround(g, 0, 28, 17);
  // Void sludge pit 1
  fillRect(g, 29, 17, 33, 19, 10);
  addGround(g, 34, 58, 17);
  // Void sludge pit 2
  fillRect(g, 59, 17, 64, 19, 10);
  addGround(g, 65, 92, 17);
  // Void sludge pit 3 with rail bridge
  fillRect(g, 93, 17, 101, 19, 10);
  addRail(g, 93, 101, 13, true);
  addGround(g, 102, 147, 17);

  // Elevated platforms, bricks, ramps + rails in drained plaza
  fillRect(g, 16, 13, 22, 13, 7);
  g[13][25] = 4; g[13][26] = 3;
  fillRect(g, 30, 14, 32, 14, 7); // safe mid-pit step
  g[16][42] = 8;
  addRail(g, 45, 55, 12, true);
  fillRect(g, 60, 13, 63, 13, 7);
  g[13][74] = 3; g[13][75] = 4; g[13][76] = 3;
  g[16][88] = 8;
  addRail(g, 110, 122, 12, true);
  fillRect(g, 126, 14, 132, 14, 7);
  // Final ramp to Magenta Escape Rail
  g[16][138] = 8;

  const tokens = [];
  const addArc = (xs, y) => xs.forEach((x) => tokens.push({ x: x * 16 + 8, y: y * 16 + 8, taken: false }));
  addArc([17, 18, 19, 20, 21], 11);
  addArc([30, 31, 32], 12);
  addArc([46, 47, 48, 49, 50, 51, 52, 53], 10);
  addArc([60, 61, 62, 63], 11);
  addArc([94, 95, 96, 97, 98, 99, 100], 11);
  addArc([111, 112, 113, 114, 115, 116, 117, 118, 119, 120], 10);
  addArc([127, 128, 129, 130, 131], 12);

  const enemies = [
    { type: 'void_skater', x: 22 * 16, y: 17 * 16, vx: -1.15, minX: 12 * 16, maxX: 27 * 16, alive: true, splatT: 0, spawnT: 24 },
    { type: 'void_skater', x: 48 * 16, y: 17 * 16, vx: -1.25, minX: 36 * 16, maxX: 57 * 16, alive: true, splatT: 0, spawnT: 24 },
    { type: 'void_skater', x: 78 * 16, y: 17 * 16, vx: -1.3, minX: 67 * 16, maxX: 88 * 16, alive: true, splatT: 0, spawnT: 24 },
    { type: 'void_skater', x: 112 * 16, y: 17 * 16, vx: -1.35, minX: 103 * 16, maxX: 124 * 16, alive: true, splatT: 0, spawnT: 24 },
    { type: 'void_skater', x: 132 * 16, y: 17 * 16, vx: -1.35, minX: 120 * 16, maxX: 137 * 16, alive: true, splatT: 0, spawnT: 24 },
  ];

  const landmarks = [
    { key: 'mush_snacks', x: 10 * 16, y: 17 * 16 },
  ];

  const checkpoints = [
    { x: 104 * 16, y: 17 * 16, reached: false, quote: 'HIT THE MAGENTA RAIL!', speaker: 1 },
  ];

  return {
    id: '1-3',
    title: '1-3 VOID-DRAINED PLAZA',
    subtitle: 'SECTION 5 - SPLAT VOID SKATERS TO RESTORE COLOUR!',
    w, h, grid: g,
    drained: true,
    spawn: { x: 48, y: 15 * 16 },
    goalX: 142 * 16,
    goalLabel: 'MAGENTA ESCAPE RAIL',
    tokens,
    enemies,
    landmarks,
    checkpoints,
    prismCorePos: null,
    tips: [
      { x: 4 * 16, text: 'VOID SKATERS! STOMP OR PRESS B TO SPLAT!' },
      { x: 86 * 16, text: 'GRIND THE MAGENTA RAIL OVER THE SLUDGE!' },
    ],
  };
}
