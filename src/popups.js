// Floating score/boss callout layout: keeps simultaneously visible popups from
// overlapping each other (rapid boss callouts used to stack at the same Y).
import { textWidth } from './font.js';

const LINE_H = 11;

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
