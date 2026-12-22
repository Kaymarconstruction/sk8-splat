// Floating score/boss callout layout: keeps simultaneously visible popups from
// overlapping each other (rapid boss callouts used to stack at the same Y).
import { textWidth } from './font.js';

const LINE_H = 11;
const ROUND = 466, H = 320, W = 480;
const ROUND_SCALE = ROUND / H;
const ROUND_DW = Math.round(W * ROUND_SCALE);
const ROUND_OX = Math.round((ROUND - ROUND_DW) / 2);
const ROUND_R = ROUND / 2;

// Game-canvas X span that stays inside the circular Round present() clip at a given Y.
export function roundSafeXRange(y, pad = 5) {
  const sy = (y + 3) * ROUND_SCALE;
  const dy = sy - ROUND_R;
  const half = Math.sqrt(Math.max(0, ROUND_R * ROUND_R - dy * dy));
  const inset = pad * ROUND_SCALE;
  return {
    min: (ROUND_R - half + inset - ROUND_OX) / ROUND_SCALE,
    max: (ROUND_R + half - inset - ROUND_OX) / ROUND_SCALE,
  };
}

// Shift a centre-anchored popup so its full text stays inside the Round safe zone.
export function clampRoundPopupX(cx, text, y) {
  if (!globalThis.__SK8_ROUND) return cx;
  // Coaster/halfpipe draw left-aligned at cx - text.length*3 (≈ textWidth/2).
  const tw = Math.max(textWidth(text, 1), String(text).length * 6);
  const { min, max } = roundSafeXRange(y);
  if (tw >= max - min) return (min + max) / 2;
  let left = cx - tw / 2;
  if (left < min) left = min;
  if (left + tw > max) left = max - tw;
  return left + tw / 2;
}

export function layoutPopups(popups, { minY = 30, maxY = 236 } = {}) {
  const items = popups.map((p, i) => ({
    p, i,
    cx: p.x,
    hw: textWidth(p.text, 1) / 2,
    y: p.y,
  }));
  // Oldest first keeps its spot; newer overlapping callouts move to the next free row.
  const placed = [];
  for (const it of items) {
    let guard = 0;
    let moved = true;
    while (moved && guard++ < 24) {
      moved = false;
      for (const q of placed) {
        const overlapX = Math.abs(it.cx - q.cx) < it.hw + q.hw + 3;
        if (overlapX && Math.abs(it.y - q.y) < LINE_H) {
          // push away from the other one in the direction it was already offset, else downward
          it.y = it.y < q.y ? q.y - LINE_H : q.y + LINE_H;
          moved = true;
        }
      }
    }
    if (it.y > maxY) it.y = maxY;
    if (it.y < minY) it.y = minY;
    placed.push(it);
  }
  return items.sort((a, b) => a.i - b.i).map((it) => ({ pop: it.p, y: it.y }));
}
