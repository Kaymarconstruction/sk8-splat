// SK8 SPL@ Level 3 (Camp Weird — Timber Terror) Asset Loader — loads all 12 audited PNGs from /art_issue3/
const FILES = [
  'boss_timber_terror.png',
  'enemy_void_logger.png',
  'props_camp_weird.png',
  'tileset_world02_camp_weird.png',
  'parallax_world02_sky.png',
  'parallax_world02_mid.png',
  'parallax_world02_near.png',
  'scene_l3_01_log_run_downhill.png',
  'scene_l3_02_timber_terror_boss.png',
  'scene_l3_03_camp_restored.png',
  'issue3_level3_story_scenes_2x.png',
  'issue3_level3_sheets_2x.png',
];

function loadImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ img, ok: true });
    img.onerror = () => resolve({ img: null, ok: false });
    img.src = url;
  });
}

// boss_timber_terror.png: 384x384 = 4 cols x 4 rows of 96x96
export const TIMBER_ANIMS = {
  idle: { row: 0, frames: [0, 1, 2, 3] },
  axe_chop: { row: 1, frames: [0, 1, 2] },
  axe_pinned: { row: 1, frames: [2] },
  stunned: { row: 1, frames: [3] },
  root_slam: { row: 2, frames: [0, 1] },
  log_toss: { row: 2, frames: [2, 3] },
  restored: { row: 3, frames: [0, 1, 2, 3] },
};

// enemy_void_logger.png: 128x32 = 4 frames of 32x32
export const LOGGER_ANIMS = {
  patrol: [0, 1],
  swing: [2],
  splat_hit: [3],
};

// props_camp_weird.png: 128x64
export const CAMP_PROPS = {
  shroom_f0: { x: 0, y: 0, w: 24, h: 24 },
  shroom_f1: { x: 24, y: 0, w: 24, h: 24 },
  mushroom_rest: { x: 48, y: 0, w: 32, h: 24 },
  mushroom_boing: { x: 80, y: 0, w: 32, h: 24 },
  log_f0: { x: 0, y: 32, w: 32, h: 32 },
  log_f1: { x: 32, y: 32, w: 32, h: 32 },
  log_f2: { x: 64, y: 32, w: 32, h: 32 },
  log_f3: { x: 96, y: 32, w: 32, h: 32 },
};

// tileset_world02_camp_weird.png: 256x128 = 16x8 of 16x16
export const CAMP_LANDMARKS = {
  welcome_sign: { x: 0, y: 48, w: 96, h: 48 },
  hollow_stump: { x: 96, y: 48, w: 64, h: 48 },
  tangerine_frag_f0: { x: 160, y: 48, w: 16, h: 16 },
  tangerine_frag_f1: { x: 176, y: 48, w: 16, h: 16 },
  tangerine_hero: { x: 192, y: 48, w: 32, h: 32 },
  pine_ramp: { x: 160, y: 80, w: 48, h: 32 },
  totem: { x: 208, y: 80, w: 16, h: 32 },
  camp_tent: { x: 224, y: 80, w: 32, h: 32 },
};

export async function loadIssue3Assets(base = './art_issue3/') {
  const images = {};
  const failed = [];
  await Promise.all(FILES.map(async (f) => {
    const r = await loadImg(base + f);
    if (r.ok) images[f] = r.img;
    else failed.push(f);
  }));

  const campBg = [
    { img: images['parallax_world02_sky.png'], factor: 0.10 },
    { img: images['parallax_world02_mid.png'], factor: 0.35 },
    { img: images['parallax_world02_near.png'], factor: 0.65 },
  ];

  return {
    images,
    failed,
    loadedCount: FILES.length - failed.length,
    totalCount: FILES.length,
    campBg,
    drawTimberTerror(ctx, anim, tick, x, y, flip = false, scale = 1) {
      const img = images['boss_timber_terror.png'];
      if (!img) return;
      const spec = TIMBER_ANIMS[anim] || TIMBER_ANIMS.idle;
      const f = spec.frames[Math.floor(tick) % spec.frames.length];
      const dw = Math.round(96 * scale), dh = Math.round(96 * scale);
      const dx = Math.round(x - dw / 2), dy = Math.round(y - dh);
      if (flip) {
        ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
        ctx.drawImage(img, f * 96, spec.row * 96, 96, 96, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(img, f * 96, spec.row * 96, 96, 96, dx, dy, dw, dh);
      }
    },
    drawVoidLogger(ctx, anim, tick, x, y, flip = false) {
      const img = images['enemy_void_logger.png'];
      if (!img) return;
      const frames = LOGGER_ANIMS[anim] || LOGGER_ANIMS.patrol;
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
    drawShroomKid(ctx, tick, x, y, flip = false) {
      const img = images['props_camp_weird.png'];
      if (!img) return;
      const r = (Math.floor(tick) % 2 === 0) ? CAMP_PROPS.shroom_f0 : CAMP_PROPS.shroom_f1;
      const dx = Math.round(x - 12), dy = Math.round(y - 24);
      if (flip) {
        ctx.save(); ctx.translate(dx + 24, dy); ctx.scale(-1, 1);
        ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, 24, 24);
        ctx.restore();
      } else {
        ctx.drawImage(img, r.x, r.y, r.w, r.h, dx, dy, 24, 24);
      }
    },
    drawBouncyMushroom(ctx, boing, x, y) {
      const img = images['props_camp_weird.png'];
      if (!img) return;
      const r = boing ? CAMP_PROPS.mushroom_boing : CAMP_PROPS.mushroom_rest;
      ctx.drawImage(img, r.x, r.y, r.w, r.h, Math.round(x - 16), Math.round(y - 24), 32, 24);
    },
    drawRollingLog(ctx, tick, x, y, scale = 1) {
      const img = images['props_camp_weird.png'];
      if (!img) return;
      const f = Math.floor(tick) % 4;
      const r = CAMP_PROPS['log_f' + f];
      const dw = Math.round(32 * scale), dh = Math.round(32 * scale);
      ctx.drawImage(img, r.x, r.y, r.w, r.h, Math.round(x - dw / 2), Math.round(y - dh / 2), dw, dh);
    },
    drawCampTile(ctx, col, row, x, y) {
      const img = images['tileset_world02_camp_weird.png'];
      if (!img) return;
      ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), 16, 16);
    },
    drawCampLandmark(ctx, name, x, y, scale = 1) {
      const img = images['tileset_world02_camp_weird.png'];
      const r = CAMP_LANDMARKS[name];
      if (!img || !r) return;
      ctx.drawImage(img, r.x, r.y, r.w, r.h, Math.round(x), Math.round(y), Math.round(r.w * scale), Math.round(r.h * scale));
    },
  };
}
