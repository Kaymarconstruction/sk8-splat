// SK8 SPL@ Arcade High Score Leaderboards + Safe CrazyGames SDK Wrapper
import { PAL } from './sprites.js';
import { drawTextShadow, textWidth } from './font.js';
import { sfx } from './audio.js';

// Round leaderboard tabs: 5 tabs kept inside the circular safe zone
const RT_X0 = 132, RT_STEP = 44, RT_W = 40;

const STORAGE_KEY = 'sk8_splat_leaderboards_v1';
const INITIALS_KEY = 'sk8_splat_last_initials_v1';
const W = 480, H = 320;

export const LB_TABS = [
  { key: 'overall', label: 'OVERALL', short: 'ALL', max: 8, color: PAL.yellow },
  { key: 'lvl1', label: 'LVL 1', short: 'L1', max: 6, color: PAL.lime },
  { key: 'lvl2', label: 'LVL 2', short: 'L2', max: 6, color: PAL.magenta },
  { key: 'lvl3', label: 'LVL 3', short: 'L3', max: 6, color: PAL.orange },
  { key: 'lvl4', label: 'LVL 4', short: 'L4', max: 6, color: PAL.cyan },
];

const SEED_DATA = {
  overall: [
    { initials: 'CHI', score: 18400, skater: 'CHIPEE', level: 3, isPlayer: false },
    { initials: 'SQT', score: 15200, skater: 'SQUATCH', level: 3, isPlayer: false },
    { initials: 'DSH', score: 12900, skater: 'DEAD SHIFT', level: 2, isPlayer: false },
    { initials: 'OTH', score: 10400, skater: 'SQUATCH', level: 3, isPlayer: false },
    { initials: 'V0D', score: 8600, skater: 'DEAD SHIFT', level: 2, isPlayer: false },
    { initials: 'SHR', score: 6900, skater: 'CHIPEE', level: 1, isPlayer: false },
    { initials: 'SK8', score: 5100, skater: 'CHIPEE', level: 1, isPlayer: false },
    { initials: 'RAD', score: 3400, skater: 'SQUATCH', level: 1, isPlayer: false },
  ],
  lvl1: [
    { initials: 'CHI', score: 7800, skater: 'CHIPEE', level: 1, isPlayer: false },
    { initials: 'DSH', score: 6400, skater: 'DEAD SHIFT', level: 1, isPlayer: false },
    { initials: 'SQT', score: 5200, skater: 'SQUATCH', level: 1, isPlayer: false },
    { initials: 'SHR', score: 4100, skater: 'CHIPEE', level: 1, isPlayer: false },
    { initials: 'SK8', score: 2900, skater: 'DEAD SHIFT', level: 1, isPlayer: false },
  ],
  lvl2: [
    { initials: 'DSH', score: 11600, skater: 'DEAD SHIFT', level: 2, isPlayer: false },
    { initials: 'CHI', score: 9800, skater: 'CHIPEE', level: 2, isPlayer: false },
    { initials: 'V0D', score: 8200, skater: 'DEAD SHIFT', level: 2, isPlayer: false },
    { initials: 'SQT', score: 6500, skater: 'SQUATCH', level: 2, isPlayer: false },
    { initials: 'RAD', score: 4700, skater: 'CHIPEE', level: 2, isPlayer: false },
  ],
  lvl3: [
    { initials: 'SQT', score: 13800, skater: 'SQUATCH', level: 3, isPlayer: false },
    { initials: 'OTH', score: 11400, skater: 'SQUATCH', level: 3, isPlayer: false },
    { initials: 'CHI', score: 9600, skater: 'CHIPEE', level: 3, isPlayer: false },
    { initials: 'DSH', score: 7800, skater: 'DEAD SHIFT', level: 3, isPlayer: false },
    { initials: 'SHR', score: 5900, skater: 'SQUATCH', level: 3, isPlayer: false },
  ],
  lvl4: [
    { initials: 'CHI', score: 9000, skater: 'CHIPEE', level: 4, isPlayer: false },
    { initials: 'DSH', score: 7200, skater: 'DEAD SHIFT', level: 4, isPlayer: false },
    { initials: 'SQT', score: 5800, skater: 'SQUATCH', level: 4, isPlayer: false },
  ],
};

/* --------------------------------------------------- CRAZYGAMES SDK HOOKS */
function cgSDK() {
  try { return (typeof window !== 'undefined' && window.CrazyGames && window.CrazyGames.SDK) || null; }
  catch { return null; }
}

export function cgGameplayStart() {
  try { cgSDK()?.game?.gameplayStart?.(); } catch {}
}

export function cgGameplayStop() {
  try { cgSDK()?.game?.gameplayStop?.(); } catch {}
}

export function cgHappytime() {
  try { cgSDK()?.game?.happytime?.(); } catch {}
}

function cgMirrorSet(key, val) {
  try { cgSDK()?.data?.setItem?.(key, val); } catch {}
}

function cgMirrorGet(key) {
  try { return cgSDK()?.data?.getItem?.(key) || null; } catch { return null; }
}

/* -------------------------------------------------------- STORAGE HELPERS */
function cloneSeed() {
  const out = {};
  for (const k of Object.keys(SEED_DATA)) {
    out[k] = SEED_DATA[k].map((e) => ({ ...e }));
  }
  return out;
}

let boardCache = null;

export function getLeaderboard() {
  if (boardCache) return boardCache;
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY) || cgMirrorGet(STORAGE_KEY); } catch {}
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.overall)) {
        const merged = cloneSeed();
        for (const tab of LB_TABS) {
          if (Array.isArray(parsed[tab.key]) && parsed[tab.key].length) {
            merged[tab.key] = parsed[tab.key].slice(0, tab.max);
          }
        }
        boardCache = merged;
        return boardCache;
      }
    } catch {}
  }
  boardCache = cloneSeed();
  saveBoard(boardCache);
  return boardCache;
}

function saveBoard(data) {
  boardCache = data;
  const json = JSON.stringify(data);
  try { localStorage.setItem(STORAGE_KEY, json); } catch {}
  cgMirrorSet(STORAGE_KEY, json);
}

export function loadLastInitials() {
  try {
    const s = (localStorage.getItem(INITIALS_KEY) || 'MRK').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return (s + 'MRK').slice(0, 3);
  } catch {
    return 'MRK';
  }
}

export function saveLastInitials(initials) {
  const clean = sanitizeInitials(initials);
  try { localStorage.setItem(INITIALS_KEY, clean); } catch {}
  cgMirrorSet(INITIALS_KEY, clean);
  return clean;
}

export function sanitizeInitials(raw) {
  const s = String(raw || 'MRK').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (s + 'AAA').slice(0, 3);
}

function levelKey(levelIdx) {
  const n = Math.max(0, Math.min(3, Number(levelIdx) || 0));
  return 'lvl' + (n + 1);
}

export function getBestScore(levelIdx = null) {
  const data = getLeaderboard();
  const list = levelIdx == null ? data.overall : (data[levelKey(levelIdx)] || []);
  return list.length ? list[0].score : 0;
}

export function qualifiesForLeaderboard(levelIdx, score) {
  const pts = Math.round(Number(score) || 0);
  if (pts <= 0) return false;
  const data = getLeaderboard();
  const lk = levelKey(levelIdx);
  const lvlTab = LB_TABS.find((t) => t.key === lk);
  const ovTab = LB_TABS[0];
  const lvlList = data[lk] || [];
  const ovList = data.overall || [];
  const fitsLvl = lvlList.length < lvlTab.max || pts > lvlList[lvlList.length - 1].score;
  const fitsOv = ovList.length < ovTab.max || pts > ovList[ovList.length - 1].score;
  return fitsLvl || fitsOv;
}

export function submitScore(levelIdx, initials, score, skater = 'CHIPEE') {
  const data = getLeaderboard();
  const clean = saveLastInitials(initials);
  const pts = Math.max(0, Math.round(Number(score) || 0));
  const lvlNum = Math.max(1, Math.min(4, (Number(levelIdx) || 0) + 1));
  const skaterName = String(skater || 'CHIPEE').toUpperCase().replace('ALIEN', 'CHIPEE').replace('DEAD_SHIFT', 'DEAD SHIFT');
  const entry = { initials: clean, score: pts, skater: skaterName, level: lvlNum, isPlayer: true, at: Date.now() };

  const lk = 'lvl' + lvlNum;
  const lvlMax = (LB_TABS.find((t) => t.key === lk) || { max: 6 }).max;
  data[lk] = [...(data[lk] || []), { ...entry }].sort((a, b) => b.score - a.score).slice(0, lvlMax);

  data.overall = [...(data.overall || []), { ...entry }].sort((a, b) => b.score - a.score).slice(0, LB_TABS[0].max);

  saveBoard(data);
  return { entry, board: data };
}

/* ------------------------------------------- INITIALS ENTRY CONTROLLER */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function createInitialsEntry(levelIdx, score, skater, onSubmit, onCancel) {
  const start = loadLastInitials();
  const chars = [start[0], start[1], start[2]];
  let slot = 0;
  let tick = 0;

  function stepChar(idx, delta) {
    const pos = ALPHABET.indexOf(chars[idx]);
    const next = (pos + delta + ALPHABET.length) % ALPHABET.length;
    chars[idx] = ALPHABET[next];
    sfx.ui();
  }

  function handleTypedKey(e) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      slot = Math.max(0, slot - 1);
      sfx.ui();
      return true;
    }
    if (/^[a-zA-Z0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      chars[slot] = e.key.toUpperCase();
      if (slot < 2) slot++;
      sfx.typeBlip(760);
      return true;
    }
    return false;
  }

  function confirm() {
    const code = chars.join('');
    const res = submitScore(levelIdx, code, score, skater);
    sfx.win();
    onSubmit(res.entry);
  }

  function update(inp, clicks) {
    tick++;
    if (inp.hit('left')) { slot = (slot + 2) % 3; sfx.ui(); }
    if (inp.hit('right')) { slot = (slot + 1) % 3; sfx.ui(); }
    if (inp.hit('up')) stepChar(slot, 1);
    if (inp.hit('down')) stepChar(slot, -1);
    if (inp.hit('start')) { confirm(); return; }
    if (inp.hit('pause')) { sfx.ui(); onCancel(); return; }

    const round = !!globalThis.__SK8_ROUND;
    const baseX = round ? 168 : 156;
    const stepX = round ? 54 : 62;
    const slotY = round ? 148 : 144;

    for (const c of clicks) {
      for (let i = 0; i < 3; i++) {
        const sx = baseX + i * stepX;
        if (c.x >= sx - 4 && c.x <= sx + 40) {
          if (c.y >= slotY - 24 && c.y <= slotY) { slot = i; stepChar(i, 1); }
          else if (c.y >= slotY + 34 && c.y <= slotY + 58) { slot = i; stepChar(i, -1); }
          else if (c.y >= slotY && c.y <= slotY + 34) { slot = i; sfx.ui(); }
        }
      }
      const btnY = round ? 216 : 220;
      if (c.y >= btnY && c.y <= btnY + 24) {
        if (c.x >= 134 && c.x <= 248) { confirm(); return; }
        if (c.x >= 256 && c.x <= 346) { sfx.ui(); onCancel(); return; }
      }
    }
  }

  function draw(ctx) {
    const round = !!globalThis.__SK8_ROUND;
    const cx = Math.round(W / 2);
    ctx.fillStyle = 'rgba(7,6,13,0.84)';
    ctx.fillRect(0, 0, W, H);

    const bx = round ? 126 : 96;
    const by = round ? 66 : 54;
    const bw = round ? 228 : 288;
    const bh = round ? 182 : 206;
    ctx.fillStyle = '#120b26';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = PAL.yellow; ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    drawTextShadow(ctx, 'NEW HIGH SCORE!', cx, by + 10, PAL.yellow, '#07060d', 1, 'center');
    drawTextShadow(ctx, 'LEVEL ' + (levelIdx + 1) + ' - ' + String(score).padStart(6, '0') + ' PTS', cx, by + 26, PAL.lime, '#07060d', 1, 'center');
    drawTextShadow(ctx, 'ENTER 3-LETTER INITIALS', cx, by + 44, PAL.cyan, '#07060d', 1, 'center');

    const baseX = round ? 168 : 156;
    const stepX = round ? 54 : 62;
    const slotY = round ? 148 : 144;

    for (let i = 0; i < 3; i++) {
      const sx = baseX + i * stepX;
      const sel = i === slot;
      ctx.fillStyle = sel ? '#2a1a4e' : '#18102e';
      ctx.fillRect(sx, slotY - 22, 36, 18);
      ctx.strokeStyle = sel ? PAL.yellow : '#4b3b7c'; ctx.lineWidth = 1;
      ctx.strokeRect(sx, slotY - 22, 36, 18);
      drawTextShadow(ctx, 'UP', sx + 18, slotY - 17, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');

      ctx.fillStyle = sel ? '#26144a' : '#0b0818';
      ctx.fillRect(sx, slotY, 36, 32);
      ctx.strokeStyle = sel ? PAL.lime : '#4b3b7c'; ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(sx, slotY, 36, 32);
      const blink = sel && Math.floor(tick / 18) % 2 === 0;
      drawTextShadow(ctx, chars[i], sx + 18, slotY + 9, blink ? PAL.yellow : PAL.white, '#07060d', 2, 'center');

      ctx.fillStyle = sel ? '#2a1a4e' : '#18102e';
      ctx.fillRect(sx, slotY + 36, 36, 18);
      ctx.strokeStyle = sel ? PAL.yellow : '#4b3b7c'; ctx.lineWidth = 1;
      ctx.strokeRect(sx, slotY + 36, 36, 18);
      drawTextShadow(ctx, 'DN', sx + 18, slotY + 41, sel ? PAL.yellow : PAL.white, '#07060d', 1, 'center');
    }

    const btnY = round ? 216 : 220;
    ctx.fillStyle = '#142a18';
    ctx.fillRect(138, btnY, 108, 22);
    ctx.strokeStyle = PAL.lime; ctx.lineWidth = 2;
    ctx.strokeRect(138, btnY, 108, 22);
    drawTextShadow(ctx, 'SAVE (ENTER)', 192, btnY + 7, PAL.lime, '#07060d', 1, 'center');

    ctx.fillStyle = '#1a102c';
    ctx.fillRect(256, btnY, 86, 22);
    ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
    ctx.strokeRect(256, btnY, 86, 22);
    drawTextShadow(ctx, 'SKIP (ESC)', 299, btnY + 7, PAL.magenta, '#07060d', 1, 'center');
  }

  return { update, draw, handleTypedKey, getInitials: () => chars.join('') };
}

/* ------------------------------------------- LEADERBOARD SCREEN VIEWER */
export function updateLeaderboardScreen(lbState, inp, clicks, onBack) {
  if (inp.hit('left')) { lbState.tabIdx = (lbState.tabIdx + LB_TABS.length - 1) % LB_TABS.length; sfx.ui(); }
  if (inp.hit('right')) { lbState.tabIdx = (lbState.tabIdx + 1) % LB_TABS.length; sfx.ui(); }
  if (inp.hit('pause') || inp.hit('select') || inp.hit('start')) { sfx.ui(); onBack(); return; }

  const round = !!globalThis.__SK8_ROUND;
  for (const c of clicks) {
    if (round) {
      if (c.y >= 58 && c.y <= 80) {
        const idx = Math.floor((c.x - RT_X0) / RT_STEP);
        if (idx >= 0 && idx < LB_TABS.length) { lbState.tabIdx = idx; sfx.ui(); }
      } else if (c.y >= 244 && c.y <= 274 && c.x >= 165 && c.x <= 315) {
        sfx.ui(); onBack(); return;
      }
    } else {
      if (c.y >= 38 && c.y <= 64) {
        const idx = Math.floor((c.x - 20) / 88);
        if (idx >= 0 && idx < LB_TABS.length) { lbState.tabIdx = idx; sfx.ui(); }
      } else if (c.y >= 282) {
        sfx.ui(); onBack(); return;
      }
    }
  }
}

export function drawLeaderboardScreen(ctx, lbState, tick) {
  const round = !!globalThis.__SK8_ROUND;
  const cx = Math.round(W / 2);
  const data = getLeaderboard();
  const tab = LB_TABS[lbState.tabIdx % LB_TABS.length];
  const rows = data[tab.key] || [];

  ctx.fillStyle = PAL.void;
  ctx.fillRect(0, 0, W, H);

  if (round) {
    drawTextShadow(ctx, 'HIGH SCORES', cx, 34, PAL.yellow, '#07060d', 1, 'center');

    LB_TABS.forEach((t, i) => {
      const tx = RT_X0 + i * RT_STEP;
      const sel = i === lbState.tabIdx;
      ctx.fillStyle = sel ? '#2a1a4e' : '#0e0a1a';
      ctx.fillRect(tx, 60, RT_W, 18);
      ctx.strokeStyle = sel ? t.color : '#3a2a66';
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(tx, 60, RT_W, 18);
      drawTextShadow(ctx, t.short, tx + RT_W / 2, 65, sel ? t.color : '#8f7fd0', '#07060d', 1, 'center');
    });

    ctx.fillStyle = '#120b24';
    ctx.fillRect(108, 84, 264, 158);
    ctx.strokeStyle = tab.color; ctx.lineWidth = 2;
    ctx.strokeRect(108, 84, 264, 158);

    // Columns sized so the full skater name (e.g. DEAD SHIFT, 10 chars) always fits
    drawTextShadow(ctx, 'RK', 116, 90, PAL.cyan, 1);
    drawTextShadow(ctx, 'TAG', 136, 90, PAL.cyan, 1);
    drawTextShadow(ctx, 'SKATER', 166, 90, PAL.cyan, 1);
    drawTextShadow(ctx, 'LV', 236, 90, PAL.cyan, 1);
    const hdrScore = 'SCORE';
    drawTextShadow(ctx, hdrScore, 364 - textWidth(hdrScore), 90, PAL.cyan, 1);
    const maxShow = Math.min(7, rows.length);
    for (let i = 0; i < maxShow; i++) {
      const r = rows[i];
      const ry = 106 + i * 19;
      if (r.isPlayer) {
        ctx.fillStyle = 'rgba(92,255,59,0.16)';
        ctx.fillRect(112, ry - 3, 256, 16);
      }
      const col = r.isPlayer ? PAL.lime : (i === 0 ? PAL.yellow : PAL.white);
      drawTextShadow(ctx, (i + 1) + '.', 116, ry, i === 0 ? PAL.yellow : '#9e8fd8', 1);
      drawTextShadow(ctx, r.initials, 136, ry, col, 1);
      drawTextShadow(ctx, String(r.skater || ''), 166, ry, r.isPlayer ? PAL.yellow : '#c5b8f0', 1);
      drawTextShadow(ctx, 'L' + (r.level || 1), 236, ry, PAL.orange, 1);
      const scStr = String(r.score).padStart(6, '0');
      drawTextShadow(ctx, scStr, 364 - textWidth(scStr), ry, col, 1);
    }

    ctx.fillStyle = '#18102e';
    ctx.fillRect(174, 246, 132, 20);
    ctx.strokeStyle = PAL.cyan; ctx.lineWidth = 1;
    ctx.strokeRect(174, 246, 132, 20);
    drawTextShadow(ctx, 'BACK (ESC / ENTER)', cx, 252, PAL.cyan, '#07060d', 1, 'center');
    return;
  }

  drawTextShadow(ctx, 'SK8 SPL@ - ARCADE HIGH SCORES', cx, 12, PAL.yellow, '#07060d', 1, 'center');

  LB_TABS.forEach((t, i) => {
    const tx = 20 + i * 88;
    const sel = i === lbState.tabIdx;
    ctx.fillStyle = sel ? '#241545' : '#0e0a1a';
    ctx.fillRect(tx, 38, 84, 22);
    ctx.strokeStyle = sel ? t.color : '#3a2a66';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(tx, 38, 84, 22);
    drawTextShadow(ctx, t.label, tx + 42, 45, sel ? t.color : '#9e8fd8', '#07060d', 1, 'center');
  });

  ctx.fillStyle = '#120b24';
  ctx.fillRect(20, 68, W - 40, 206);
  ctx.strokeStyle = tab.color; ctx.lineWidth = 2;
  ctx.strokeRect(20, 68, W - 40, 206);

  drawTextShadow(ctx, 'RANK', 34, 78, PAL.cyan, 1);
  drawTextShadow(ctx, 'INITIALS', 82, 78, PAL.cyan, 1);
  drawTextShadow(ctx, 'SKATER', 164, 78, PAL.cyan, 1);
  drawTextShadow(ctx, 'LVL', 284, 78, PAL.cyan, 1);
  drawTextShadow(ctx, 'SCORE', 386, 78, PAL.cyan, 1);
  ctx.fillStyle = '#3a2a66';
  ctx.fillRect(28, 92, W - 56, 1);

  rows.forEach((r, i) => {
    const ry = 100 + i * 21;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(92,255,59,0.16)';
      ctx.fillRect(26, ry - 4, W - 52, 18);
      if (Math.floor(tick / 20) % 2 === 0) {
        drawTextShadow(ctx, '>', 28, ry, PAL.lime, 1);
      }
    }
    const col = r.isPlayer ? PAL.lime : (i === 0 ? PAL.yellow : PAL.white);
    drawTextShadow(ctx, (i + 1) + '.', 38, ry, i === 0 ? PAL.yellow : '#9e8fd8', 1);
    drawTextShadow(ctx, r.initials, 88, ry, col, 1);
    drawTextShadow(ctx, r.skater, 164, ry, r.isPlayer ? PAL.yellow : '#c5b8f0', 1);
    drawTextShadow(ctx, 'L' + (r.level || 1), 288, ry, PAL.orange, 1);
    const scStr = String(r.score).padStart(6, '0');
    drawTextShadow(ctx, scStr, 444 - textWidth(scStr), ry, col, 1);
  });

  drawTextShadow(ctx, 'LEFT/RIGHT: TABS  -  ENTER / ESC / CLICK: BACK', cx, 292, PAL.cyan, '#07060d', 1, 'center');
}
