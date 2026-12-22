// SK8 SPL@ Issue 002 Asset Loader — loads all 11 audited PNGs from /art_issue2/
const FILES = [
  'boss_grind_reaper.png',
  'enemy_void_sludge_monster.png',
  'tileset_world01_midnight_city.png',
  'parallax_world01_sky.png',
  'parallax_world01_mid.png',
  'parallax_world01_near.png',
  'scene_l2_01_tunnel_chase.png',
  'scene_l2_02_reaper_boss.png',
  'scene_l2_03_midnight_restored.png',
  'issue2_level2_story_scenes_2x.png',
  'issue2_level2_sheets_2x.png',
];

function loadImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ img, ok: true });
    img.onerror = () => resolve({ img: null, ok: false });
    img.src = url;
  });
}

// boss_grind_reaper.png: 384x256 = 6 cols x 4 rows of 64x64
export const REAPER_ANIMS = {
  idle: { row: 0, frames: [0, 1, 2, 3, 4, 5] },
  rail_dash: { row: 1, frames: [0, 1, 2, 3, 4, 5] },
  scythe_sweep: { row: 2, frames: [0, 1, 2, 3, 4, 5] },
  sludge_surge: { row: 3, frames: [0, 1, 2] },
  stunned: { row: 3, frames: [3, 4] },
  defeated: { row: 3, frames: [4, 5] },
};

// enemy_void_sludge_monster.png: 128x32 = 4 frames of 32x32
export const SLUDGE_ANIMS = {
  patrol: [0, 1],
  lunge: [2],
  splat_dissolve: [3],
};

// tileset_world01_midnight_city.png: 256x128 = 16x8 of 16x16
export const CITY_TILES = {
  drained_top: [0, 0],
  drained_top_alt: [1, 0],
  drained_fill: [4, 0],
  restored_top: [7, 0],
  restored_fill: [10, 0],
  rusty_rail_left: [12, 0],
  rusty_rail_mid: [13, 0],
  rusty_rail_anchor: [14, 0],
  rusty_rail_right: [15, 0],
  sewer_brick: [0, 1],
  sewer_brick_slime: [1, 1],
  sewer_arch: [2, 1],
  sewer_moss: [3, 1],
  barricade_a: [4, 1],
  barricade_b: [5, 1],
  bowl_coping_a: [8, 1],
  bowl_coping_b: [9, 1],
  launch_rail_left: [12, 1],
  launch_rail_mid: [13, 1],
  launch_rail_angle: [14, 1],
  launch_rail_right: [15, 1],
};

export async function loadIssue2Assets(base = './art_issue2/') {
  const images = {};
  const failed = [];
  await Promise.all(FILES.map(async (f) => {
    const r = await loadImg(base + f);
    if (r.ok) images[f] = r.img;
    else failed.push(f);
  }));

  const cityBg = [
    { img: images['parallax_world01_sky.png'], factor: 0.10 },
    { img: images['parallax_world01_mid.png'], factor: 0.28 },
    { img: images['parallax_world01_near.png'], factor: 0.55 },
  ];

  return {
    images,
    failed,
    loadedCount: FILES.length - failed.length,
    totalCount: FILES.length,
    cityBg,
    drawReaper(ctx, anim, tick, x, y, flip = false, scale = 1) {
      const img = images['boss_grind_reaper.png'];
      if (!img) return;
      const spec = REAPER_ANIMS[anim] || REAPER_ANIMS.idle;
      const f = spec.frames[Math.floor(tick) % spec.frames.length];
      const dw = 64 * scale, dh = 64 * scale;
      const dx = Math.round(x - dw / 2), dy = Math.round(y - dh);
      if (flip) {
        ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
        ctx.drawImage(img, f * 64, spec.row * 64, 64, 64, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(img, f * 64, spec.row * 64, 64, 64, dx, dy, dw, dh);
      }
    },
    drawSludgeMonster(ctx, anim, tick, x, y, flip = false) {
      const img = images['enemy_void_sludge_monster.png'];
      if (!img) return;
      const frames = SLUDGE_ANIMS[anim] || SLUDGE_ANIMS.patrol;
      const f = frames[Math.floor(tick) % frames.length];
      const dx = Math.round(x - 16), dy = Math.round(y - 31);
      if (flip) {
        ctx.save(); ctx.translate(dx + 32, dy); ctx.scale(-1, 1);
        ctx.drawImage(img, f * 32, 0, 32, 32, 0, 0, 32, 32);
        ctx.restore();
      } else {
        ctx.drawImage(img, f * 32, 0, 32, 32, dx, dy, 32, 32);
      }
    },
    drawCityTile(ctx, col, row, x, y) {
      const img = images['tileset_world01_midnight_city.png'];
      if (!img) return;
      ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), 16, 16);
    },
    drawCityProp(ctx, col, row, wTiles, hTiles, x, y, scale = 1) {
      const img = images['tileset_world01_midnight_city.png'];
      if (!img) return;
      const sw = wTiles * 16, sh = hTiles * 16;
      ctx.drawImage(img, col * 16, row * 16, sw, sh, Math.round(x), Math.round(y), Math.round(sw * scale), Math.round(sh * scale));
    },
  };
}
