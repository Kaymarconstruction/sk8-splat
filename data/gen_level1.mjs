// Generates data/level1.json. Run: node data/gen_level1.mjs
import { writeFileSync } from 'node:fs';
const W = 180, H = 20;
const grid = () => Array.from({ length: H }, () => Array(W).fill('.'));
const tiles = grid(), rails = grid();
const legend = {
  '.': { id: 0, name: 'empty', solid: false },
  '#': { id: 1, name: 'ground_top', solid: true },
  '=': { id: 2, name: 'ground_fill', solid: true },
  'B': { id: 3, name: 'breakable_brick', solid: true, breakable: true },
  '?': { id: 4, name: 'drip_block', solid: true, bump: true },
  'U': { id: 5, name: 'used_block', solid: true },
  'X': { id: 6, name: 'hard_block', solid: true },
  '-': { id: 7, name: 'neon_platform', solid: false, oneWay: true },
  '/': { id: 8, name: 'ramp_rise_right', solid: false, ramp: 'riseRight' },
  '\\': { id: 9, name: 'ramp_rise_left', solid: false, ramp: 'riseLeft' },
  '^': { id: 10, name: 'spikes', solid: false, hazard: true },
  '~': { id: 11, name: 'acid', solid: false, hazard: true },
};
const railLegend = { '.': { id: 0, name: 'none' }, '[': { id: 1, name: 'rail_left_end' }, '=': { id: 2, name: 'rail_mid' }, ']': { id: 3, name: 'rail_right_end' } };
const set = (g, x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
const pits = [[38, 40], [72, 74], [104, 107], [140, 143]];
const inPit = (x) => pits.some(([a, b]) => x >= a && x <= b);
const SURF = 17;
for (let x = 0; x < W; x++) {
  if (inPit(x)) { set(tiles, x, 19, '~'); continue; }
  set(tiles, x, SURF, '#');
  for (let y = SURF + 1; y < H; y++) set(tiles, x, y, '=');
}
const row = (y, x0, x1, s) => { for (let i = 0; i < s.length; i++) set(tiles, x0 + i, y, s[i]); };
// opening blocks
row(13, 12, 12, '?');
row(13, 16, 20, 'B?B?B');
// floating platform + tokens above
row(10, 24, 27, '----');
// enemy zone then pit 38-40
row(13, 33, 35, 'BXB');
// after pit: rail over ground
const rail = (x0, x1, y) => { set(rails, x0, y, '['); for (let x = x0 + 1; x < x1; x++) set(rails, x, y, '='); set(rails, x1, y, ']'); };
rail(44, 51, 14);
// stairs
for (let i = 0; i < 3; i++) for (let k = 0; k <= i; k++) set(tiles, 55 + i, 16 - k, 'X');
for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) set(tiles, 59 + i, 16 - k, 'X');
// high blocks
row(12, 63, 66, 'B?BB');
// pit 72-74 with rail above and platforms
rail(70, 76, 13);
// kick ramp (rise to the right): 3 tiles, heights 5,10,16 px
row(16, 85, 85, '/');
row(10, 90, 93, '----');
// spikes
row(16, 96, 97, '^^');
row(13, 95, 98, '?B?B');
// big pit 104-107 bridged by platforms
row(13, 103, 104, '--');
row(11, 106, 108, '--');
rail(112, 120, 14);
// checkpoint at 124 (entity)
// descending platforms
row(12, 128, 130, '---');
row(9, 132, 134, '---');
// pit 140-143 with rail
rail(138, 145, 13);
row(13, 148, 152, 'B?BXB');
// final ramp launch
row(16, 158, 158, '/');
row(10, 162, 165, '----');
row(16, 168, 168, '^');
// portal stairs
for (let i = 0; i < 2; i++) for (let k = 0; k <= i; k++) set(tiles, 170 + i, 16 - k, 'X');

const entities = [
  { type: 'cone_creep', x: 22, y: 16 },
  { type: 'cone_creep', x: 30, y: 16 },
  { type: 'slime_hop', x: 42, y: 16 },
  { type: 'cone_creep', x: 48, y: 16 },
  { type: 'patrol_drone', x: 63, y: 9 },
  { type: 'slime_hop', x: 68, y: 16 },
  { type: 'cone_creep', x: 79, y: 16 },
  { type: 'patrol_drone', x: 91, y: 8 },
  { type: 'slime_hop', x: 100, y: 16 },
  { type: 'cone_creep', x: 110, y: 16 },
  { type: 'patrol_drone', x: 116, y: 10 },
  { type: 'slime_hop', x: 126, y: 16 },
  { type: 'cone_creep', x: 136, y: 16 },
  { type: 'patrol_drone', x: 150, y: 9 },
  { type: 'slime_hop', x: 154, y: 16 },
  { type: 'cone_creep', x: 164, y: 16 },
  { type: 'checkpoint', x: 124, y: 16 },
];
const pickups = [];
const tok = (x, y) => pickups.push({ type: 'drip_token', x, y });
[[6,15],[7,15],[8,15],[25,9],[26,9],[45,12],[47,12],[49,12],[71,11],[73,11],[75,11],[86,11],[88,9],[90,8],[91,9],[103,11],[107,9],[113,12],[116,12],[119,12],[129,11],[133,8],[139,11],[141,11],[143,11],[163,9],[164,9]].forEach(([x, y]) => tok(x, y));
const blocks = [
  { x: 12, y: 13, contains: 'drip_token' },
  { x: 17, y: 13, contains: 'drip_token' },
  { x: 19, y: 13, contains: 'mega_drip' },
  { x: 34, y: 13, contains: 'drip_token' },
  { x: 64, y: 12, contains: 'mega_drip' },
  { x: 95, y: 13, contains: 'drip_token' },
  { x: 97, y: 13, contains: 'drip_token' },
  { x: 149, y: 13, contains: 'mega_drip' },
];
const level = {
  name: 'Level 1 - Neon Drip Alley',
  format: 'sk8splat-tilemap-v1',
  tileSize: 16, width: W, height: H,
  screen: { width: 480, height: 320 },
  timeLimit: 300,
  spawn: { x: 3, y: 16 },
  tileLegend: legend,
  railLegend,
  layers: {
    tiles: tiles.map(r => r.join('')),
    rails: rails.map(r => r.join('')),
    entities,
    pickups,
    blocks,
    portal: { x: 174, y: 16 },
  },
  notes: 'Rows are strings, one char per 16x16 tile, top row first. Entity/pickup x,y are tile coordinates; y is the tile the object stands in (feet rest on the bottom edge of that tile). Blocks lists contents of ? drip blocks.',
};
writeFileSync(new URL('./level1.json', import.meta.url), JSON.stringify(level, null, 1).replace(/\n\s+(\d)/g, ' $1'));
console.log(level.layers.tiles.join('\n'));
console.log(level.layers.rails.filter(r => r.trim()).join('\n'));
