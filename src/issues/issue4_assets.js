// SK8 SPL@ Level 4 (Deep Cosmic Orbit — Captain Glitch) Asset Loader — loads all 13 audited PNGs from /art_issue4/
const FILES = [
  'player_stardust.png',
  'boss_captain_glitch.png',
  'prop_clocktower_face.png',
  'prop_joystick_console.png',
  'tileset_world03_cosmic_orbit.png',
  'parallax_world03_sky.png',
  'parallax_world03_mid.png',
  'parallax_world03_near.png',
  'scene_l4_01_stardust_debut.png',
  'scene_l4_02_skyrail_coaster.png',
  'scene_l4_03_captain_glitch_1200.png',
  'issue4_level4_story_scenes_2x.png',
  'issue4_level4_sheets_2x.png',
];

function loadImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ img, ok: true });
    img.onerror = () => resolve({ img: null, ok: false });
    img.src = url;
  });
}

// boss_captain_glitch.png: 288x192 = 6 cols x 4 rows of 48x48
export const GLITCH_ANIMS = {
  idle: { row: 0, frames: [0, 1, 2, 3, 4, 5] },
  lag_dash: { row: 1, frames: [0, 1, 2, 3, 4, 5] },
  clone: { row: 1, frames: [3, 4, 5] },
  undo: { row: 2, frames: [0, 1, 2, 3, 4, 5] },
  stunned: { row: 2, frames: [4, 5] },
  restored: { row: 3, frames: [0, 1, 2, 3, 4, 5] },
};

// player_stardust.png: 288x192 = 6 cols x 4 rows of 48x48
export function buildStardustSheet(img) {
  if (!img) return null;
  return {
    file: 'player_stardust.png',
    fw: 48,
    fh: 48,
    columns: 6,
    kind: 'art',
    image: img,
    procedural: false,
    anchor: { x: 24, y: 47 },
    anims: {
      idle: [0, 1, 2, 3, 4, 5],
      skate: [6, 7, 8, 9, 10, 11],
      skate_1: [6],
      skate_2: [8],
      push: [10],
      crouch: [12],
      ollie: [13],
      fall: [14],
      grind: [15, 16],
      hurt: [17],
      skid: [17],
      throw: [19],
      win: [20, 21, 22, 23],
    },
  };
}

export async function loadIssue4Assets(base = './art_issue4/') {
  const images = {};
  const failed = [];
  await Promise.all(FILES.map(async (f) => {
    const r = await loadImg(base + f);
    if (r.ok) images[f] = r.img;
    else failed.push(f);
  }));

  const orbitBg = [
    { img: images['parallax_world03_sky.png'], factor: 0.05 },
    { img: images['parallax_world03_mid.png'], factor: 0.25 },
    { img: images['parallax_world03_near.png'], factor: 0.50 },
  ];

  return {
    images,
    failed,
    loadedCount: FILES.length - failed.length,
    totalCount: FILES.length,
    orbitBg,
    stardustSheet: buildStardustSheet(images['player_stardust.png']),
    drawCaptainGlitch(ctx, anim, tick, x, y, flip = false, scale = 1, alpha = 1) {
      const img = images['boss_captain_glitch.png'];
      if (!img) return;
      const spec = GLITCH_ANIMS[anim] || GLITCH_ANIMS.idle;
      const f = spec.frames[Math.floor(tick) % spec.frames.length];
      const dw = Math.round(48 * scale), dh = Math.round(48 * scale);
      const dx = Math.round(x - dw / 2), dy = Math.round(y - dh);
      ctx.save();
      if (alpha < 1) ctx.globalAlpha = alpha;
      if (flip) {
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(img, f * 48, spec.row * 48, 48, 48, 0, 0, dw, dh);
      } else {
        ctx.drawImage(img, f * 48, spec.row * 48, 48, 48, dx, dy, dw, dh);
      }
      ctx.restore();
    },
    drawStardustPortrait(ctx, x, y, scale = 1) {
      const img = images['player_stardust.png'];
      if (!img) return;
      const s = Math.round(24 * scale);
      // Crop upper torso & head of Stardust frame 0 (48x48)
      ctx.drawImage(img, 10, 4, 28, 28, Math.round(x), Math.round(y), s, s);
    },
    drawClocktower(ctx, x, y, scale = 1) {
      const img = images['prop_clocktower_face.png'];
      if (!img) return;
      const dw = Math.round(160 * scale), dh = Math.round(160 * scale);
      ctx.drawImage(img, 0, 0, 160, 160, Math.round(x - dw / 2), Math.round(y - dh / 2), dw, dh);
    },
    drawJoystick(ctx, frame, x, y, scale = 1) {
      const img = images['prop_joystick_console.png'];
      if (!img) return;
      const f = frame ? 1 : 0;
      const dw = Math.round(32 * scale), dh = Math.round(32 * scale);
      ctx.drawImage(img, f * 32, 0, 32, 32, Math.round(x - dw / 2), Math.round(y - dh), dw, dh);
    },
    drawOrbitTile(ctx, col, row, x, y) {
      const img = images['tileset_world03_cosmic_orbit.png'];
      if (!img) return;
      ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), 16, 16);
    },
  };
}
