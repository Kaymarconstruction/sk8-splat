// Issue 1 In-Engine Animated Comic Cutscenes (Cutscenes 1, 2, 3)
// Uses ALL 4 story scenes (scene_01..04), prism_core, prism_fragments, dr_void, enemy_void_skater, portraits_24x24!
import { PAL } from './sprites.js';
import { drawTextShadow } from './font.js';
import { sfx } from './audio.js';

const W = 480, H = 320;

export function createCutscene(kind, onDone) {
  let t = 0;
  const frags = Array.from({ length: 8 }, (_, i) => ({
    idx: i,
    angle: (i / 8) * Math.PI * 2,
    r: 36,
    x: W / 2, y: 120,
    vx: Math.cos((i / 8) * Math.PI * 2) * (2.6 + (i % 3) * 0.7),
    vy: Math.sin((i / 8) * Math.PI * 2) * (2.2 + (i % 2) * 0.8) - 0.6,
  }));

  const durations = { intro: 360, shatter: 480, vow: 420 };
  const maxT = durations[kind] || 360;

  function update(inp) {
    t++;
    if (kind === 'shatter') {
      if (t === 15) sfx.powerOut();
      if (t === 75) sfx.voidRift();
      if (t === 190) sfx.prismShatter();
      if (t === 265) sfx.colourDrain();
      if (t === 350) sfx.sludgeSpawn();
      if (t >= 190) {
        for (const f of frags) { f.x += f.vx; f.y += f.vy; }
      }
    } else if (kind === 'intro' && t === 10) {
      sfx.spotlight();
    } else if (kind === 'vow' && t === 10) {
      sfx.win();
    }

    if (t > 24 && (inp.hit('start') || inp.hit('ollie') || inp.hit('splat'))) {
      onDone();
      return;
    }
    if (t >= maxT) onDone();
  }

  function drawCaption(ctx, i1, speakerIdx, speakerName, line1, line2, accent = PAL.lime) {
    // Cutscene 3 (vow) sits over the baked-in dialogue box on scene_04_rooftop_vow.png
    // (baked box spans x 77..402, y 249..296): cover it fully with an opaque panel.
    const bx = kind === 'vow' ? 72 : 14;
    const by = kind === 'vow' ? 245 : H - 64;
    const bw = kind === 'vow' ? 336 : W - 28;
    const bh = kind === 'vow' ? 56 : 52;
    ctx.fillStyle = '#0a0816';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = accent; ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    const px0 = kind === 'vow' ? 80 : 22;
    if (speakerIdx != null) {
      ctx.fillStyle = '#18102c';
      ctx.fillRect(px0, H - 56, 36, 36);
      ctx.strokeStyle = accent; ctx.lineWidth = 1;
      ctx.strokeRect(px0, H - 56, 36, 36);
      i1.drawPortrait(ctx, speakerIdx, px0 + 6, H - 50, 1);
    }
    const tx = speakerIdx != null ? px0 + 46 : 24;
    drawTextShadow(ctx, speakerName, tx, H - 56, accent, 1);
    drawTextShadow(ctx, line1, tx, H - 42, PAL.white, 1);
    if (line2) drawTextShadow(ctx, line2, tx, H - 30, PAL.cyan, 1);
    drawTextShadow(ctx, 'ENTER / SPACE: SKIP >>', W - 156, 10, PAL.yellow, 1);
  }

  function draw(ctx, i1) {
    ctx.fillStyle = PAL.void;
    ctx.fillRect(0, 0, W, H);

    if (kind === 'intro') {
      if (t < 180) {
        // Starfield + Prism Core + 8 Orbiting Fragments
        for (let i = 0; i < 42; i++) {
          ctx.fillStyle = i % 3 === 0 ? PAL.cyan : PAL.white;
          ctx.fillRect((i * 73 + t) % W, (i * 41) % (H - 70), 2, 2);
        }
        i1.drawPrismCore(ctx, t * 0.14, W / 2, 152, 2);
        for (const f of frags) {
          const a = f.angle + t * 0.03;
          i1.drawFragment(ctx, f.idx, W / 2 + Math.cos(a) * 86, 118 + Math.sin(a) * 34, 2);
        }
        drawCaption(ctx, i1, 0, 'ISSUE 001 - PROLOGUE', 'THE PRISM CORE KEEPS ALL 8 WORLDS', 'GLOWING WITH NEON COLOUR + FLOW.', PAL.cyan);
      } else {
        const sc = i1.images['scene_01_prologue_festival.png'];
        if (sc) ctx.drawImage(sc, 0, 0);
        drawCaption(ctx, i1, 0, 'CHIPEE - MIDNIGHT SPLAT FESTIVAL', 'TONIGHT THE CREW HITS THE FESTIVAL!', 'LET\'S SHRED THE MAIN HALFPIPE!', PAL.lime);
      }
    } else if (kind === 'shatter') {
      if (t < 190) {
        // Power out + Void Rift + Dr. Void descends
        ctx.fillStyle = '#05040a';
        ctx.fillRect(0, 0, W, H);
        // Rift ring
        if (t > 55) {
          const rad = Math.min(84, (t - 55) * 1.4);
          ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(W / 2, 112, rad, 0, Math.PI * 2); ctx.stroke();
        }
        i1.drawPrismCore(ctx, t * 0.18, W / 2, 224, 1);
        const dvY = Math.min(168, 40 + t * 0.9);
        const anim = t > 140 ? 'tendril_cast_shatter' : (t > 90 ? 'cape_idle' : 'hover_descend');
        i1.drawDrVoid(ctx, anim, t * 0.15, W / 2, dvY, false, 1);
        drawCaption(ctx, i1, 3, 'DR. VOID', '"ENOUGH NOISE."', 'DR. VOID STRIKES THE PRISM CORE!', PAL.magenta);
      } else if (t < 330) {
        const sc = i1.images['scene_02_dr_void_shatter.png'];
        if (sc) ctx.drawImage(sc, 0, 0);
        for (const f of frags) i1.drawFragment(ctx, f.idx, f.x, f.y, 2);
        if (t < 208) {
          ctx.fillStyle = `rgba(255,255,255,${(208 - t) / 18})`;
          ctx.fillRect(0, 0, W, H);
        }
        drawCaption(ctx, i1, 3, 'SHATTERED!', 'ALL 8 PRISM FRAGMENTS SCATTER ACROSS THE WORLDS!', 'MIDNIGHT CITY DRAINS TO MONOCHROME...', PAL.magenta);
      } else {
        const sc = i1.images['scene_03_aftermath_gameplay.png'];
        if (sc) ctx.drawImage(sc, 0, 0);
        i1.drawVoidSkater(ctx, 'puddle_spawn', t * 0.14, 340, 232, true);
        drawCaption(ctx, i1, 1, 'DEAD SHIFT', 'VOID SKATERS ARE RISING FROM THE SLUDGE!', 'SPLAT THROUGH THEM TO THE ROOFTOP RAIL!', PAL.cyan);
      }
    } else if (kind === 'vow') {
      const sc = i1.images['scene_04_rooftop_vow.png'];
      if (sc) ctx.drawImage(sc, 0, 0);
      // Pulsing distant Magenta Fragment beacon
      const pulse = 1 + Math.sin(t * 0.16) * 0.4;
      ctx.fillStyle = 'rgba(255,43,214,0.35)';
      ctx.beginPath(); ctx.arc(364, 152, 12 * pulse, 0, Math.PI * 2); ctx.fill();
      i1.drawFragment(ctx, 2, 364, 152, 2);
      // Fragment Ledger badge
      ctx.fillStyle = 'rgba(7,6,13,0.9)';
      ctx.fillRect(14, 10, 174, 24);
      ctx.strokeStyle = PAL.magenta; ctx.lineWidth = 1;
      ctx.strokeRect(14, 10, 174, 24);
      drawTextShadow(ctx, 'FRAGMENTS: 0 / 8', 24, 18, PAL.yellow, 1);

      if (t < 240) {
        drawCaption(ctx, i1, 0, 'CHIPEE - CHIPEE OVERLOOK', '"LET\'S BRING THE COLOUR BACK."', 'A MAGENTA FRAGMENT GLOWS IN MIDNIGHT CITY!', PAL.lime);
      } else {
        drawCaption(ctx, i1, 1, 'ISSUE 001 COMPLETE! - 0 / 8 FRAGMENTS', 'NEXT ISSUE: MIDNIGHT CITY - THE GRIND REAPER', 'PRESS START / ENTER FOR ISSUE SELECT', PAL.magenta);
      }
    }
  }

  return { update, draw };
}
