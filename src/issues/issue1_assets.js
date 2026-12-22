// Issue 1 Audited Asset Loader — loads ALL 16 audited PNGs from ./art_issue1/
// with crisp pixel rendering (imageSmoothingEnabled = false).

const ISSUE1_PNGS = [
  'bg_void_layer0_sky.png',
  'bg_void_layer1_skyline.png',
  'bg_void_layer2_festival.png',
  'dr_void.png',
  'enemy_void_skater.png',
  'festival_landmarks.png',
  'portraits_24x24.png',
  'prism_core.png',
  'prism_fragments.png',
  'tileset_void_drained.png',
  'scene_01_prologue_festival.png',
  'scene_02_dr_void_shatter.png',
  'scene_03_aftermath_gameplay.png',
  'scene_04_rooftop_vow.png',
  'issue1_level1_sheets_2x.png',
  'issue1_level1_story_scenes_2x.png',
];

export const LANDMARK_RECTS = {
  archway: { x: 0, y: 0, w: 128, h: 96, ax: 64, ay: 95 },
  mush_snacks: { x: 128, y: 0, w: 96, h: 64, ax: 48, ay: 63 },
  crowd_0: { x: 128, y: 64, w: 64, h: 32, ax: 32, ay: 31 },
  crowd_1: { x: 192, y: 64, w: 64, h: 32, ax: 32, ay: 31 },
  chipee_ledge: { x: 224, y: 0, w: 96, h: 32, ax: 48, ay: 0 },
};

export const DR_VOID_ANIMS = {
  hover_descend: [0, 1],
  cape_idle: [2, 3],
  tendril_cast_shatter: [4, 5, 6],
  vortex_retreat: [7, 8],
};

export const VOID_SKATER_ANIMS = {
  puddle_spawn: [0, 1],
  skate_charge: [2, 3],
  splat_dissolve: [4],
};

export const VOID_EXT_TILES = {
  sludgeSurface: [[8, 0], [9, 0], [10, 0], [11, 0]],
  sludgeDeep: [[12, 0], [13, 0]],
  railStart: [8, 1],
  railMid: [9, 1],
  railEnd: [10, 1],
  railPost: [11, 1],
  railStrut: [12, 1],
  splatLime: [8, 3],
  splatCyan: [9, 3],
  splatMagenta: [10, 3],
  splatOrange: [11, 3],
};

function loadImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ ok: true, img });
    img.onerror = () => resolve({ ok: false, img: null });
    img.src = url;
  });
}

export async function loadIssue1Assets(base = './art_issue1/') {
  const images = {};
  const failed = [];
  const results = await Promise.all(ISSUE1_PNGS.map(async (f) => ({ f, ...(await loadImg(base + f)) })));
  for (const r of results) {
    if (r.ok) images[r.f] = r.img;
    else failed.push(r.f);
  }
  const voidBg = [
    { img: images['bg_void_layer0_sky.png'], factor: 0.0 },
    { img: images['bg_void_layer1_skyline.png'], factor: 0.25 },
    { img: images['bg_void_layer2_festival.png'], factor: 0.5 },
  ];
  return {
    images,
    failed,
    loadedCount: Object.keys(images).length,
    totalCount: ISSUE1_PNGS.length,
    voidBg,
    drawLandmark(ctx, key, x, y) {
      const img = images['festival_landmarks.png'];
      const r = LANDMARK_RECTS[key];
      if (!img || !r) return;
      ctx.drawImage(img, r.x, r.y, r.w, r.h, Math.round(x - r.ax), Math.round(y - r.ay), r.w, r.h);
    },
    drawPortrait(ctx, idx, x, y, scale = 1) {
      const img = images['portraits_24x24.png'];
      if (!img) return;
      ctx.drawImage(img, idx * 24, 0, 24, 24, Math.round(x), Math.round(y), 24 * scale, 24 * scale);
    },
    drawDrVoid(ctx, anim, tick, x, y, flip = false, scale = 1) {
      const img = images['dr_void.png'];
      if (!img) return;
      const frames = DR_VOID_ANIMS[anim] || [0];
      const f = frames[Math.floor(tick) % frames.length];
      const dw = 48 * scale, dh = 64 * scale;
      const dx = Math.round(x - dw / 2), dy = Math.round(y - dh);
      if (flip) {
        ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
        ctx.drawImage(img, f * 48, 0, 48, 64, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(img, f * 48, 0, 48, 64, dx, dy, dw, dh);
      }
    },
    drawVoidSkater(ctx, anim, tick, x, y, flip = false) {
      const img = images['enemy_void_skater.png'];
      if (!img) return;
      const frames = VOID_SKATER_ANIMS[anim] || [2];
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
    drawPrismCore(ctx, tick, x, y, scale = 1) {
      const img = images['prism_core.png'];
      if (!img) return;
      const f = Math.floor(tick) % 4;
      const dw = 32 * scale, dh = 48 * scale;
      ctx.drawImage(img, f * 32, 0, 32, 48, Math.round(x - dw / 2), Math.round(y - dh), dw, dh);
    },
    drawFragment(ctx, idx, x, y, scale = 1) {
      const img = images['prism_fragments.png'];
      if (!img) return;
      const f = ((idx % 8) + 8) % 8;
      ctx.drawImage(img, f * 8, 0, 8, 8, Math.round(x - 4 * scale), Math.round(y - 4 * scale), 8 * scale, 8 * scale);
    },
    drawVoidTile(ctx, col, row, x, y) {
      const img = images['tileset_void_drained.png'];
      if (!img) return;
      ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), 16, 16);
    },
  };
}
