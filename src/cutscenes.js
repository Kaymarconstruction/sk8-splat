// SK8 SPL@ In-Engine Animated Comic Cutscenes (Levels 1, 2 & 3)
// Zero auto-advance! Old-school typewriter text reveal (~36 chars/sec) with two-tap continue:
//   - Tap/Click/Space/Enter while typing -> completes full line immediately
//   - Tap/Click/Space/Enter once complete -> advances to next beat (or gameplay)
//   - ESC or top-right SKIP button -> skips entire cutscene
import { PAL } from './sprites.js';
import { drawTextShadow } from './font.js';
import { sfx } from './audio.js';

const W = 480, H = 320;
const CHARS_PER_FRAME = 0.62; // ~37 chars/sec at 60Hz

const BEATS = {
  intro: [
    {
      speakerIdx: 0, speaker: 'LEVEL 1 - PROLOGUE', accent: PAL.cyan, sfxOnEnter: 'spotlight',
      line1: 'THE PRISM CORE KEEPS ALL 8 WORLDS',
      line2: 'GLOWING WITH NEON COLOUR + FLOW.',
      visual: 'prism_orbit',
    },
    {
      speakerIdx: 0, speaker: 'CHIPEE - MIDNIGHT SPLAT FESTIVAL', accent: PAL.lime,
      line1: 'TONIGHT THE CREW HITS THE FESTIVAL!',
      line2: "LET'S SHRED THE MAIN HALFPIPE!",
      visual: 'scene_01',
    },
  ],
  shatter: [
    {
      speakerIdx: 3, speaker: 'DR. VOID', accent: PAL.magenta, sfxOnEnter: 'voidRift',
      line1: '"ENOUGH NOISE."',
      line2: 'DR. VOID STRIKES THE PRISM CORE!',
      visual: 'dr_void_rift',
    },
    {
      speakerIdx: 3, speaker: 'SHATTERED!', accent: PAL.magenta, sfxOnEnter: 'prismShatter', hasBakedBox: true,
      line1: 'ALL 8 PRISM FRAGMENTS SCATTER ACROSS THE WORLDS!',
      line2: 'MIDNIGHT CITY DRAINS TO MONOCHROME...',
      visual: 'scene_02',
    },
    {
      speakerIdx: 1, speaker: 'DEAD SHIFT', accent: PAL.cyan, sfxOnEnter: 'sludgeSpawn', hasTopBanner: true,
      line1: 'VOID SKATERS ARE RISING FROM THE SLUDGE!',
      line2: 'SPLAT THROUGH THEM TO THE ROOFTOP RAIL!',
      visual: 'scene_03',
    },
  ],
  vow: [
    {
      speakerIdx: 0, speaker: 'CHIPEE - CHIPEE OVERLOOK', accent: PAL.lime, sfxOnEnter: 'win', hasBakedBox: true,
      line1: "\"LET'S BRING THE COLOUR BACK.\"",
      line2: 'A MAGENTA FRAGMENT GLOWS IN MIDNIGHT CITY!',
      visual: 'scene_04',
    },
    {
      speakerIdx: 1, speaker: 'LEVEL 1 COMPLETE! - 0 / 8 FRAGMENTS', accent: PAL.magenta, hasBakedBox: true,
      line1: 'NEXT LEVEL: MIDNIGHT CITY - THE GRIND REAPER',
      line2: 'CONTINUE TO LEVEL CLEAR & HIGH SCORES!',
      visual: 'scene_04',
    },
  ],
  i2_intro: [
    {
      speakerIdx: 1, speaker: 'DEAD SHIFT - MIDNIGHT CITY', accent: PAL.magenta, sfxOnEnter: 'spotlight',
      line1: '"THE COLOUR IS FADING. NOT EVERYWHERE."',
      line2: 'FOLLOW THE MAGENTA BEACON!',
      visual: 'city_beacon',
    },
  ],
  i2_boss_intro: [
    {
      speakerIdx: 3, speaker: 'THE GRIND REAPER', accent: PAL.magenta, sfxOnEnter: 'reaperRoar', hasBakedBox: true, hasTopBanner: true,
      line1: '"NO... COLOUR... IN... MY... PARK..."',
      line2: 'GROUND-SLAM THE 3 CRACKED RAILS!',
      visual: 'scene_l2_02',
    },
  ],
  i2_restored: [
    {
      speakerIdx: 1, speaker: 'DEAD SHIFT - FRAGMENTS 1 / 8', accent: PAL.magenta, sfxOnEnter: 'worldRestoreChime', hasBakedBox: true, hasTopBanner: true,
      line1: 'MIDNIGHT CITY NEON RESTORED!',
      line2: 'DR. VOID: "ONE DOWN. HOW ADORABLE."',
      visual: 'scene_l2_03',
    },
    {
      speakerIdx: 2, speaker: 'SQUATCH - CAMP WEIRD PORTAL', accent: PAL.orange, sfxOnEnter: 'spotlight', hasBakedBox: true, hasTopBanner: true,
      line1: '"HOME SWEET HOME! SEVEN TO GO."',
      line2: 'NEXT LEVEL: CAMP WEIRD - TIMBER TERROR',
      visual: 'scene_l2_03',
    },
  ],
  i3_intro: [
    {
      speakerIdx: 2, speaker: 'SQUATCH - CAMP WEIRD', accent: PAL.orange, sfxOnEnter: 'spotlight',
      line1: "\"SMELL THAT PINE! I'M HOME!\"",
      line2: 'SOMETHING DARK IS DRIPPING FROM THE CABINS...',
      visual: 'camp_portal',
    },
  ],
  i3_stump: [
    {
      speakerIdx: 2, speaker: 'SHROOM KID - HOLLOW STUMP CAVE', accent: PAL.cyan, sfxOnEnter: 'spotlight',
      line1: '"OLD TIMBER WENT DARK WHEN THE ORANGE SHARD HIT!"',
      line2: 'THE VOID LOGGERS ARE CHOPPING DOWN CAMP WEIRD!',
      visual: 'hollow_stump_flashback',
    },
    {
      speakerIdx: 2, speaker: 'SQUATCH - FLASHBACK', accent: PAL.orange, sfxOnEnter: 'threeKnocks',
      line1: '"KNOCK. KNOCK. KNOCK. THREE KNOCKS, CUB."',
      line2: "\"THAT MEANS YOU'RE HOME.\"",
      visual: 'hollow_stump_flashback',
    },
  ],
  i3_boss_intro: [
    {
      speakerIdx: 3, speaker: 'TIMBER TERROR', accent: PAL.orange, sfxOnEnter: 'axeThwock', hasBakedBox: true, hasTopBanner: true,
      line1: '"TIIIIMBER! THE LIGHT CALLS THE DARK!"',
      line2: 'BAIT HIS AXE INTO THE STUMP, THEN HIT HIS CHEST CORE!',
      visual: 'scene_l3_02',
    },
  ],
  i3_restored: [
    {
      speakerIdx: 2, speaker: 'OLD TIMBER & SQUATCH - FRAGMENTS 2/8', accent: PAL.orange, sfxOnEnter: 'forestRestoreChime', hasBakedBox: true, hasTopBanner: true,
      line1: '"WELCOME HOME, CUB." - "NEVER LEFT."',
      line2: 'TANGERINE PRISM FRAGMENT RECOVERED!',
      visual: 'scene_l3_03',
    },
    {
      speakerIdx: 0, speaker: 'CHIPEE - COSMIC ORBIT PORTAL', accent: PAL.lime, sfxOnEnter: 'spotlight', hasBakedBox: true, hasTopBanner: true,
      line1: "\"THAT'S... MY NEIGHBOURHOOD. SIX TO GO.\"",
      line2: 'NEXT LEVEL: LEVEL 4 - DEEP COSMIC ORBIT!',
      visual: 'scene_l3_03',
    },
  ],
  i4_intro: [
    {
      speakerIdx: 0, speaker: 'CHIPEE - DEEP COSMIC ORBIT', accent: PAL.lime, sfxOnEnter: 'spotlight',
      line1: '"HOME SWEET ORBIT! LOOK - THE ORBIT RUSH BILLBOARD!"',
      line2: 'WAIT... WHY IS THE CLOCK STUCK AT 11:59?!',
      visual: 'orbit_portal',
    },
  ],
  i4_stardust: [
    {
      speakerIdx: 4, speaker: 'STARDUST - COSMIC REBEL', accent: PAL.cyan, sfxOnEnter: 'starZip', hasBakedBox: true, hasTopBanner: true,
      line1: '"RESET FORTY-TWO. I NEVER DO THE SAME TRICK TWICE."',
      line2: "\"THE LOOP CAN'T PIN ME DOWN. FOLLOW ME TO THE SKY-RAILS!\"",
      visual: 'scene_l4_01',
    },
    {
      speakerIdx: 0, speaker: 'CHIPEE - ORBIT RUSH COASTER', accent: PAL.lime, sfxOnEnter: 'spotlight', hasBakedBox: true, hasTopBanner: true,
      line1: 'ONE LAP TO CLOCKTOWER STADIUM - ABOUT TWO MINUTES!',
      line2: 'SHRED THE SKY-RAILS & BREAK THE 11:59 LOOP!',
      visual: 'scene_l4_01',
    },
  ],
  i4_boss_intro: [
    {
      speakerIdx: 3, speaker: 'CAPTAIN GLITCH - ORBIT RUSH', accent: PAL.magenta, sfxOnEnter: 'crtBuzz',
      line1: '"WELCOME BACK... TO ORBIT RUSH!"',
      line2: '"IF THE CLOCK NEVER REACHES MIDNIGHT, NOTHING CAN BREAK!"',
      visual: 'clocktower_boss',
    },
    {
      speakerIdx: 4, speaker: 'STARDUST - PATTERN BREAKER', accent: PAL.cyan, sfxOnEnter: 'starZip',
      line1: "\"HE'S LOOPING TOO! MIX 3 UNIQUE MOVES TO DESYNC HIM!\"",
      line2: 'THEN SLAM HIS RED JOYSTICK & GRIND THE MINUTE HAND TO 12:00!',
      visual: 'clocktower_boss',
    },
  ],
  i4_restored: [
    {
      speakerIdx: 0, speaker: '12:00! DING! - FRAGMENTS 3/8', accent: PAL.lime, sfxOnEnter: 'clockDing', hasBakedBox: true, hasTopBanner: true,
      line1: "\"IT'S OKAY, CAPTAIN. YOU CAN LET GO.\"",
      line2: 'CAPTAIN GLITCH: "CHIPEE? ...NUMBER ONE FAN?" - "ALWAYS."',
      visual: 'scene_l4_03',
    },
    {
      speakerIdx: 4, speaker: 'STARDUST UNLOCKED! (SKATER #4)', accent: PAL.cyan, sfxOnEnter: 'orbitRestoreChime', hasBakedBox: true, hasTopBanner: true,
      line1: 'ACID-LIME PRISM FRAGMENT RECOVERED! (3 / 8)',
      line2: "STARDUST: \"I'M IN. DON'T ASK ME TO REPEAT MYSELF.\"",
      visual: 'scene_l4_03',
    },
    {
      speakerIdx: 2, speaker: 'COMING SOON - LEVEL 5 TEASER', accent: PAL.magenta, sfxOnEnter: 'spotlight', hasBakedBox: true, hasTopBanner: true,
      line1: 'A GIANT PURPLE MUSHROOM PORTAL OPENS! "FIVE TO GO."',
      line2: 'NEXT LEVEL: MUSHROOM MAYHEM - KING SPORE (COMING SOON)',
      visual: 'scene_l4_03',
    },
  ],
};

export function createCutscene(kind, onDone) {
  const beats = BEATS[kind] || BEATS.intro;
  let beatIdx = 0;
  let t = 0;
  let beatT = 0;
  let charProgress = 0;
  let prevIntChars = 0;
  let done = false;

  const frags = Array.from({ length: 8 }, (_, i) => ({
    idx: i,
    angle: (i / 8) * Math.PI * 2,
    x: W / 2, y: 120,
    vx: Math.cos((i / 8) * Math.PI * 2) * (2.2 + (i % 3) * 0.5),
    vy: Math.sin((i / 8) * Math.PI * 2) * (1.8 + (i % 2) * 0.6) - 0.4,
  }));

  function currentBeat() { return beats[beatIdx] || beats[beats.length - 1]; }
  function totalChars(b) { return (b.line1 ? b.line1.length : 0) + (b.line2 ? b.line2.length : 0); }
  function isTypingComplete() { return charProgress >= totalChars(currentBeat()); }

  function enterBeat(idx) {
    beatIdx = idx;
    beatT = 0;
    charProgress = 0;
    prevIntChars = 0;
    const b = currentBeat();
    if (b.sfxOnEnter && sfx[b.sfxOnEnter]) sfx[b.sfxOnEnter]();
  }

  // Trigger beat 0 SFX on first update
  let enteredFirst = false;

  function advanceOrComplete() {
    if (done) return;
    const b = currentBeat();
    const tot = totalChars(b);
    if (charProgress < tot) {
      // First tap: instantly reveal full text!
      charProgress = tot;
      prevIntChars = tot;
      sfx.ui();
    } else if (beatIdx < beats.length - 1) {
      // Second tap: move to next beat!
      sfx.ui();
      enterBeat(beatIdx + 1);
    } else {
      // Final beat complete -> exit cutscene into gameplay!
      done = true;
      sfx.ui();
      onDone();
    }
  }

  function skipAll() {
    if (done) return;
    done = true;
    sfx.ui();
    onDone();
  }

  function update(inp, clicks = []) {
    if (done) return;
    if (!enteredFirst) { enteredFirst = true; enterBeat(0); }
    t++;
    beatT++;

    const b = currentBeat();
    const tot = totalChars(b);

    // Typewriter reveal (never auto-advances!)
    if (charProgress < tot) {
      charProgress = Math.min(tot, charProgress + CHARS_PER_FRAME);
      const curInt = Math.floor(charProgress);
      if (curInt > prevIntChars) {
        const full = (b.line1 || '') + (b.line2 || '');
        const ch = full[curInt - 1];
        if (ch && ch !== ' ' && curInt % 3 === 0) {
          sfx.typeBlip(b.speakerIdx === 3 ? 440 : 720);
        }
        prevIntChars = curInt;
      }
    }

    if (b.visual === 'scene_02') {
      for (const f of frags) {
        if (beatT < 110) { f.x += f.vx; f.y += f.vy; }
      }
    }

    // ESC skips entire cutscene
    if (inp.hit('pause')) {
      skipAll();
      return;
    }

    // Check clicks (SKIP button vs anywhere else to advance/complete)
    let clickedAdvance = false;
    for (const c of clicks) {
      const round = !!globalThis.__SK8_ROUND;
      if (round && c.y >= 44 && c.y <= 76 && c.x >= 186 && c.x <= 294) {
        skipAll();
        return;
      }
      if (!round && c.y <= 28 && c.x >= W - 82) {
        skipAll();
        return;
      }
      clickedAdvance = true;
    }

    // Space / Enter / A / B / Click -> two-tap classic UX
    if (beatT > 6 && (clickedAdvance || inp.hit('start') || inp.hit('ollie') || inp.hit('splat'))) {
      advanceOrComplete();
    }
  }

  // Greedy word-wrap that remembers each character's index in the source line, so the
  // typewriter reveal can be applied per wrapped row without reflowing as it types.
  function wrapIndexed(str, maxChars) {
    str = str || '';
    const rows = [];
    let row = [];
    let i = 0;
    while (i < str.length) {
      let j = i;
      while (j < str.length && str[j] !== ' ') j++;
      const word = [];
      for (let k = i; k < j; k++) word.push({ ch: str[k], idx: k });
      if (row.length === 0) row = word;
      else if (row.length + 1 + word.length <= maxChars) { row.push({ ch: ' ', idx: i - 1 }); row = row.concat(word); }
      else { rows.push(row); row = word; }
      // very long single word: hard split
      while (row.length > maxChars) { rows.push(row.slice(0, maxChars)); row = row.slice(maxChars); }
      i = j + 1;
    }
    if (row.length) rows.push(row);
    // Avoid an orphaned 1-2 character final row (e.g. a lone "8") by balancing with previous row
    if (rows.length >= 2) {
      const last = rows[rows.length - 1];
      const prev = rows[rows.length - 2];
      if (last.length <= 2) {
        let sp = -1;
        for (let k = prev.length - 1; k >= 0; k--) { if (prev[k].ch === ' ') { sp = k; break; } }
        if (sp > 0) {
          const moved = prev.slice(sp + 1);
          if (moved.length + 1 + last.length <= maxChars) {
            rows[rows.length - 2] = prev.slice(0, sp);
            rows[rows.length - 1] = moved.concat([{ ch: ' ', idx: prev[sp].idx }], last);
          }
        }
      }
    }
    return rows;
  }
  function revealRows(rows, shownUpTo) {
    return rows.map((r) => r.filter((c) => c.idx < shownUpTo).map((c) => c.ch).join(''));
  }

  function drawCaption(ctx, i1, i4, b) {
    const tot1 = b.line1 ? b.line1.length : 0;
    const shown = Math.floor(charProgress);
    const complete = isTypingComplete();
    const pulseOn = Math.floor(t / 22) % 2 === 0;
    const accent = b.accent || PAL.lime;
    const cx = Math.round(W / 2);

    if (globalThis.__SK8_ROUND) {
      // Cover any baked bottom boxes on story scenes (full width so nothing peeks beside narrow Round box)
      if (b.hasBakedBox) {
        ctx.fillStyle = '#07060d';
        ctx.fillRect(0, 232, W, 88);
      }
      // Baked top artwork banners are clipped by the circular top arc: mask the whole top band.
      if (b.hasTopBanner) {
        ctx.fillStyle = '#07060d';
        ctx.fillRect(0, 0, W, 52);
      }
      // SKIP pill below the masked banner band, inside the circular safe zone
      ctx.fillStyle = 'rgba(7,6,13,0.9)';
      ctx.fillRect(194, 52, 92, 16);
      ctx.strokeStyle = '#5a4a8a'; ctx.lineWidth = 1;
      ctx.strokeRect(194, 52, 92, 16);
      drawTextShadow(ctx, 'ESC: SKIP', cx, 56, '#b8a8f0', '#07060d', 1, 'center');

      // Wrap text to the round dialogue box inner width (box 100..380 => ~264px usable = 44 chars)
      // Box 124..356: side borders stay inside the circular mask even at the bottom edge (y=270)
      const bx = 124, bw = 232, maxChars = 36;
      const rows1 = wrapIndexed(b.line1, maxChars);
      const rows2 = wrapIndexed(b.line2, maxChars);
      const speakerRows = wrapIndexed(b.speaker, maxChars);
      const bodyRows = rows1.length + rows2.length;
      const lh = 12;
      const bottom = 270;
      const bh = 8 + speakerRows.length * 11 + 3 + bodyRows * lh + 13;
      const by = bottom - bh;
      ctx.fillStyle = '#0a0816';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = accent; ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      let y = by + 6;
      for (const r of speakerRows) {
        drawTextShadow(ctx, r.map((c) => c.ch).join(''), cx, y, accent, '#07060d', 1, 'center');
        y += 11;
      }
      y += 3;
      for (const txt of revealRows(rows1, shown)) {
        if (txt) drawTextShadow(ctx, txt, cx, y, PAL.white, '#07060d', 1, 'center');
        y += lh;
      }
      for (const txt of revealRows(rows2, shown - tot1)) {
        if (txt) drawTextShadow(ctx, txt, cx, y, PAL.cyan, '#07060d', 1, 'center');
        y += lh;
      }
      if (complete && pulseOn) {
        drawTextShadow(ctx, 'TAP >>', cx, bottom - 11, PAL.yellow, '#07060d', 1, 'center');
      }
      return;
    }

    // Landscape 480x320: cover baked bottom box if present
    if (b.hasBakedBox) {
      ctx.fillStyle = '#07060d';
      ctx.fillRect(50, 246, 380, 74);
    }
    if (b.hasTopBanner) {
      ctx.fillStyle = '#07060d';
      ctx.fillRect(44, 4, 392, 52);
    }

    // Small SKIP pill top-right
    ctx.fillStyle = 'rgba(7,6,13,0.9)';
    ctx.fillRect(W - 78, 8, 68, 16);
    ctx.strokeStyle = '#5a4a8a'; ctx.lineWidth = 1;
    ctx.strokeRect(W - 78, 8, 68, 16);
    drawTextShadow(ctx, 'ESC: SKIP', W - 44, 12, '#b8a8f0', '#07060d', 1, 'center');

    // Beat counter top-left
    ctx.fillStyle = 'rgba(7,6,13,0.85)';
    ctx.fillRect(10, 8, 72, 16);
    drawTextShadow(ctx, 'PANEL ' + (beatIdx + 1) + '/' + beats.length, 16, 12, '#8f7fd0', 1);

    // Opaque RPG-style dialogue panel (grows upward if a line needs wrapping)
    const bx = 14, bw = W - 28;
    const tx = b.speakerIdx != null ? bx + 54 : bx + 12;
    const maxChars = Math.floor((bx + bw - 10 - tx + 1) / 6);
    const rows1 = wrapIndexed(b.line1, maxChars);
    const rows2 = wrapIndexed(b.line2, maxChars);
    const extra = Math.max(0, rows1.length + rows2.length - 2);
    const bh = 62 + extra * 12;
    const by = H - 10 - bh;
    ctx.fillStyle = '#0a0816';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = accent; ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    if (b.speakerIdx != null) {
      ctx.fillStyle = '#18102c';
      ctx.fillRect(bx + 8, by + 12, 36, 36);
      ctx.strokeStyle = accent; ctx.lineWidth = 1;
      ctx.strokeRect(bx + 8, by + 12, 36, 36);
      if (b.speakerIdx === 4 && i4) i4.drawStardustPortrait(ctx, bx + 14, by + 18, 1);
      else i1.drawPortrait(ctx, b.speakerIdx, bx + 14, by + 18, 1);
    }

    drawTextShadow(ctx, b.speaker, tx, by + 8, accent, 1);
    let y = by + 23;
    for (const txt of revealRows(rows1, shown)) {
      if (txt) drawTextShadow(ctx, txt, tx, y, PAL.white, 1);
      y += 13;
    }
    for (const txt of revealRows(rows2, shown - tot1)) {
      if (txt) drawTextShadow(ctx, txt, tx, y, PAL.cyan, 1);
      y += 13;
    }

    if (complete && pulseOn) {
      drawTextShadow(ctx, 'CLICK / TAP TO CONTINUE >>', bx + bw - 10, by + bh - 12, PAL.yellow, '#07060d', 1, 'right');
    } else if (!complete) {
      drawTextShadow(ctx, '...', bx + bw - 10, by + bh - 12, '#7a6aa0', '#07060d', 1, 'right');
    }
  }

  function draw(ctx, i1, i2, i3, i4) {
    ctx.fillStyle = PAL.void;
    ctx.fillRect(0, 0, W, H);
    const b = currentBeat();

    if (b.visual === 'prism_orbit') {
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 3 === 0 ? PAL.cyan : PAL.white;
        ctx.fillRect((i * 73 + t) % W, (i * 41) % (H - 80), 2, 2);
      }
      i1.drawPrismCore(ctx, t * 0.14, W / 2, 152, 2);
      for (const f of frags) {
        const a = f.angle + t * 0.03;
        i1.drawFragment(ctx, f.idx, W / 2 + Math.cos(a) * 86, 118 + Math.sin(a) * 34, 2);
      }
    } else if (b.visual === 'scene_01') {
      const sc = i1.images['scene_01_prologue_festival.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'dr_void_rift') {
      ctx.fillStyle = '#05040a';
      ctx.fillRect(0, 0, W, H);
      const rad = Math.min(84, 20 + beatT * 1.1);
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(W / 2, 112, rad, 0, Math.PI * 2); ctx.stroke();
      i1.drawPrismCore(ctx, t * 0.18, W / 2, 214, 1);
      const dvY = Math.min(162, 40 + beatT * 1.2);
      const anim = beatT > 90 ? 'tendril_cast_shatter' : 'hover_descend';
      i1.drawDrVoid(ctx, anim, t * 0.15, W / 2, dvY, false, 1);
    } else if (b.visual === 'scene_02') {
      const sc = i1.images['scene_02_dr_void_shatter.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      for (const f of frags) i1.drawFragment(ctx, f.idx, f.x, f.y, 2);
      if (beatT < 18) {
        ctx.fillStyle = 'rgba(255,255,255,' + ((18 - beatT) / 18).toFixed(2) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    } else if (b.visual === 'scene_03') {
      const sc = i1.images['scene_03_aftermath_gameplay.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      i1.drawVoidSkater(ctx, 'puddle_spawn', t * 0.14, 340, 224, true);
    } else if (b.visual === 'scene_04') {
      const sc = i1.images['scene_04_rooftop_vow.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      const pulse = 1 + Math.sin(t * 0.16) * 0.4;
      ctx.fillStyle = 'rgba(255,43,214,0.35)';
      ctx.beginPath(); ctx.arc(364, 152, 12 * pulse, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 2, 364, 152, 2);
    } else if (b.visual === 'city_beacon') {
      if (i2) {
        for (const l of i2.cityBg) {
          if (!l || !l.img) continue;
          const ox = -((t * 0.45 * l.factor) % W + W) % W;
          ctx.drawImage(l.img, Math.round(ox), 0);
          ctx.drawImage(l.img, Math.round(ox + W), 0);
        }
      }
      ctx.fillStyle = 'rgba(8,6,18,0.5)';
      ctx.fillRect(0, 0, W, H);
      const pulse = 1 + Math.sin(t * 0.16) * 0.35;
      ctx.fillStyle = 'rgba(255,43,214,0.34)';
      ctx.beginPath(); ctx.arc(W / 2, 118, 16 * pulse, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 2, W / 2, 118, 2);
    } else if (b.visual === 'scene_l2_02') {
      const sc = i2 && i2.images['scene_l2_02_reaper_boss.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'scene_l2_03') {
      const sc = i2 && i2.images['scene_l2_03_midnight_restored.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'camp_portal') {
      if (i3) {
        for (const l of i3.campBg) {
          if (!l || !l.img) continue;
          const ox = -((t * 0.4 * l.factor) % W + W) % W;
          ctx.drawImage(l.img, Math.round(ox), 0);
          ctx.drawImage(l.img, Math.round(ox + W), 0);
        }
        i3.drawCampLandmark(ctx, 'welcome_sign', W / 2 - 48, 148, 1);
      }
      const pulse = 1 + Math.sin(t * 0.16) * 0.3;
      ctx.fillStyle = 'rgba(255,122,24,0.35)';
      ctx.beginPath(); ctx.arc(W / 2, 108, 18 * pulse, 0, Math.PI * 2); ctx.fill();
      if (i3) i3.drawCampLandmark(ctx, 'tangerine_hero', W / 2 - 16, 92, 1);
    } else if (b.visual === 'hollow_stump_flashback') {
      if (i3 && i3.images['parallax_world02_sky.png']) ctx.drawImage(i3.images['parallax_world02_sky.png'], 0, 0);
      ctx.fillStyle = 'rgba(24,14,42,0.68)';
      ctx.fillRect(0, 0, W, H);
      if (i3) {
        i3.drawCampLandmark(ctx, 'hollow_stump', W / 2 - 86, 134, 1);
        i3.drawShroomKid(ctx, t * 0.12, W / 2 - 20, 182, false);
        i3.drawTimberTerror(ctx, 'restored', t * 0.1, W / 2 + 58, 198, false, 1);
      }
    } else if (b.visual === 'scene_l3_02') {
      const sc = i3 && i3.images['scene_l3_02_timber_terror_boss.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'scene_l3_03') {
      const sc = i3 && i3.images['scene_l3_03_camp_restored.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'orbit_portal') {
      if (i4) {
        for (const l of i4.orbitBg) {
          if (!l || !l.img) continue;
          const ox = -((t * 0.45 * l.factor) % W + W) % W;
          ctx.drawImage(l.img, Math.round(ox), 0);
          ctx.drawImage(l.img, Math.round(ox + W), 0);
        }
      }
      const pulse = 1 + Math.sin(t * 0.16) * 0.3;
      ctx.fillStyle = 'rgba(92,255,59,0.34)';
      ctx.beginPath(); ctx.arc(W / 2, 114, 18 * pulse, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 0, W / 2, 114, 2);
    } else if (b.visual === 'scene_l4_01') {
      const sc = i4 && i4.images['scene_l4_01_stardust_debut.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    } else if (b.visual === 'clocktower_boss') {
      if (i4) {
        for (const l of i4.orbitBg) {
          if (!l || !l.img) continue;
          const ox = -((t * 0.35 * l.factor) % W + W) % W;
          ctx.drawImage(l.img, Math.round(ox), 0);
          ctx.drawImage(l.img, Math.round(ox + W), 0);
        }
        i4.drawClocktower(ctx, W / 2, 128, 0.9);
        i4.drawCaptainGlitch(ctx, 'idle', t * 0.14, W / 2 + 54, 198, true, 1.15);
        i4.drawJoystick(ctx, 0, W / 2 - 48, 200, 1);
      }
    } else if (b.visual === 'scene_l4_03') {
      const sc = i4 && i4.images['scene_l4_03_captain_glitch_1200.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
    }

    drawCaption(ctx, i1, i4, b);
  }

  return {
    update,
    draw,
    getBeatState: () => ({
      kind,
      beatIdx,
      totalBeats: beats.length,
      charProgress: Math.floor(charProgress),
      totalChars: totalChars(currentBeat()),
      typingComplete: isTypingComplete(),
      beatT,
      done,
    }),
  };
}
